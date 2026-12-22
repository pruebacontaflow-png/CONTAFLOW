/**
 * Reglas de las órdenes de pago: estado de las facturas canceladas, caja en efectivo, certificados de retención,
 * edición y anulación. Los asientos se corrigen siempre con reverso (ver asientos-reverso.ts).
 */
import db from "@/lib/db";
import { asientoPago } from "@/lib/asientos-auto";
import { puedeReversar, reversarAsientosDe, sqlVigente } from "@/lib/asientos-reverso";
import { checkPeriodoCerrado } from "@/lib/periodos";
import { audit } from "@/lib/audit";

export const PERMISO_EDITAR_OP = "editar_anular_op";

/** Admin, o un usuario con el permiso "editar/anular OP" (se lee de la base, no de la sesión). */
export async function puedeEditarOP(session: any): Promise<boolean> {
  if (!session?.user) return false;
  if (session.user.role === "admin") return true;
  const u: any = session.user.id ? await db.get(`SELECT permisos FROM usuarios WHERE id=? AND activo=1`, [session.user.id]) : null;
  try { return (JSON.parse(u?.permisos || "[]") as string[]).includes(PERMISO_EDITAR_OP); } catch { return false; }
}

export const usuarioDe = (session: any): string => session?.user?.username || session?.user?.name || session?.user?.email || "";

const redondear = (n: number) => Math.round(n * 100) / 100;

/** Importe cancelado por un ítem de OP (alias i = ítem, f = factura). En las OP históricas el ítem en 0 es la factura completa. */
const SQL_IMPORTE_ITEM = "CASE WHEN i.importe=0 THEN f.importe_total ELSE i.importe END";

/** Recalcula el estado de cada factura según lo que cancelan las OPs pagadas. */
export async function actualizarEstadoFacturas(facturaIds: number[]): Promise<void> {
  for (const id of Array.from(new Set(facturaIds.filter(Boolean)))) {
    const f: any = await db.get(`SELECT importe_total, credito_interno, estado, tipo_comprobante FROM facturas_recibidas WHERE id=?`, [id]);
    if (!f) continue;
    const esNC = String(f.tipo_comprobante).startsWith("Nota de Cr");
    const ops = await db.all(
      `SELECT op.numero, op.fecha, ${SQL_IMPORTE_ITEM} AS importe, op.comprobante_path FROM ordenes_pago_items i
       JOIN ordenes_pago op ON op.id=i.orden_pago_id JOIN facturas_recibidas f ON f.id=i.factura_id
       WHERE i.factura_id=? AND op.estado='pagada' ORDER BY op.fecha, op.id`, [id]);
    const pagado = ops.reduce((s: number, o: any) => s + Number(o.importe), 0);
    const total = Number(f.importe_total);
    const ultima: any = ops[ops.length - 1];
    if (ultima && Math.abs(pagado) >= Math.abs(total) - Number(f.credito_interno || 0) - 0.01) {
      await db.run(
        `UPDATE facturas_recibidas SET estado=?, fecha_pago=?, numero_op=?, comprobante_pago_path=COALESCE(NULLIF(?,''),comprobante_pago_path) WHERE id=?`,
        [esNC ? "nc_aplicada" : "pagada", ultima.fecha, ultima.numero, ultima.comprobante_path || "", id]);
    } else if (["pagada", "nc_aplicada"].includes(f.estado)) {
      await db.run(
        `UPDATE facturas_recibidas SET estado='pendiente_pago', estado_pago='', fecha_pago='', numero_op='', comprobante_pago_path='', pendiente_conciliar=0 WHERE id=?`,
        [id]);
    }
  }
}

/** Ingreso o egreso de una caja de fondo fijo asociado a una OP. */
export async function movimientoCaja(cajaId: number, tipo: "ingreso" | "egreso", importe: number, fecha: string, descripcion: string, opId: number) {
  const caja: any = await db.get(`SELECT saldo_actual, moneda FROM fondo_fijo_cajas WHERE id=?`, [cajaId]);
  if (!caja) throw new Error("La caja no existe");
  const saldo = redondear(Number(caja.saldo_actual) + (tipo === "ingreso" ? importe : -importe));
  await db.run(
    `INSERT INTO fondo_fijo_movimientos (fecha,tipo,importe,descripcion,caja_id,moneda,op_id,saldo_resultante) VALUES (?,?,?,?,?,?,?,?)`,
    [fecha, tipo, redondear(importe), descripcion, cajaId, caja.moneda || "ARS", opId, saldo]);
  await db.run(`UPDATE fondo_fijo_cajas SET saldo_actual=? WHERE id=?`, [saldo, cajaId]);
}

/** Valida el medio de pago. Las OPs son en pesos: la caja tiene que ser en pesos. */
export async function validarMedioPago(medio: string, cajaId: unknown): Promise<string | null> {
  if (medio !== "efectivo") return null;
  if (!cajaId) return "Elegí la caja de fondo fijo desde la que se paga en efectivo";
  const caja: any = await db.get(`SELECT moneda, activa FROM fondo_fijo_cajas WHERE id=?`, [Number(cajaId)]);
  if (!caja || !caja.activa) return "La caja elegida no existe o está inactiva";
  if ((caja.moneda || "ARS") !== "ARS") return "La orden de pago está en pesos: elegí una caja en pesos";
  return null;
}

export async function generarCertificados(ordenId: number) {
  const retenciones = await db.all(
    `SELECT ra.id, ra.tipo, op.fecha FROM retenciones_aplicadas ra JOIN ordenes_pago op ON op.id=ra.orden_pago_id
     WHERE ra.orden_pago_id=? AND COALESCE(ra.anulada,0)=0 AND (ra.certificado_numero IS NULL OR ra.certificado_numero='')`,
    [ordenId]);
  for (const ret of retenciones) {
    const anio = String(ret.fecha).slice(0, 4);
    // Los anulados siguen contando: un número de certificado anulado no se reutiliza
    const countRow: any = await db.get(
      `SELECT COUNT(*) as n FROM retenciones_aplicadas ra JOIN ordenes_pago op ON op.id=ra.orden_pago_id
       WHERE ra.tipo=? AND substr(op.fecha,1,4)=? AND ra.certificado_numero!='' AND ra.certificado_numero IS NOT NULL`,
      [ret.tipo, anio]);
    const seq = (Number(countRow?.n) || 0) + 1;
    const tipoCorto = String(ret.tipo).replace("ganancias_sicore", "GAN").replace("iibb_agip", "AGIP").replace("iibb_arba", "ARBA");
    await db.run(`UPDATE retenciones_aplicadas SET certificado_numero=? WHERE id=?`, [`${tipoCorto}-${anio}-${String(seq).padStart(6, "0")}`, ret.id]);
  }
}

/** Todo lo que pasa cuando una OP queda pagada: facturas, caja si fue en efectivo, certificados y asiento. */
export async function registrarPago(ordenId: number): Promise<{ asiento_id: number | null; aviso?: string }> {
  const op: any = await db.get(`SELECT * FROM ordenes_pago WHERE id=?`, [ordenId]);
  const items = await db.all(`SELECT factura_id FROM ordenes_pago_items WHERE orden_pago_id=?`, [ordenId]);
  await actualizarEstadoFacturas(items.map((i: any) => Number(i.factura_id)));
  if (op.medio_pago === "efectivo" && op.caja_id) {
    await movimientoCaja(Number(op.caja_id), "egreso", Number(op.importe_neto), op.fecha, `Pago ${op.numero}`, ordenId);
  }
  await generarCertificados(ordenId).catch(e => console.warn("generarCertificados:", e));
  try {
    const a = await asientoPago(ordenId, "borrador");
    return { asiento_id: a.id, aviso: a.id ? undefined : a.motivo };
  } catch (e) {
    console.warn("asientoPago:", e);
    return { asiento_id: null, aviso: "No se pudo generar el asiento" };
  }
}

/** Libera la línea de extracto conciliada con la OP (el dinero queda sin imputar en el banco). */
async function desvincularExtracto(ordenId: number): Promise<boolean> {
  const lineas = await db.all(
    `SELECT l.id FROM extractos_lineas l
     WHERE (l.referencia_tipo='orden_pago' AND l.referencia_id=?) OR l.id=(SELECT linea_extracto_id FROM ordenes_pago WHERE id=?)`,
    [ordenId, ordenId]);
  for (const l of lineas) {
    await db.run(`UPDATE extractos_lineas SET conciliado=0, referencia_tipo='', referencia_id=NULL WHERE id=?`, [l.id]);
  }
  await db.run(`UPDATE ordenes_pago SET linea_extracto_id=NULL WHERE id=?`, [ordenId]);
  return lineas.length > 0;
}

type Resultado = { ok: true; avisos: string[] } | { ok: false; error: string; status: number };

export async function anularOP(ordenId: number, motivo: string, usuario: string): Promise<Resultado> {
  const op: any = await db.get(`SELECT * FROM ordenes_pago WHERE id=?`, [ordenId]);
  if (!op) return { ok: false, error: "La orden de pago no existe", status: 404 };
  if (op.estado === "anulada") return { ok: false, error: "La orden ya está anulada", status: 400 };
  if (!motivo?.trim()) return { ok: false, error: "Indicá el motivo de la anulación", status: 400 };
  for (const ref of ["orden_pago", "rendicion"]) {
    const bloqueo = await puedeReversar(ref, ordenId);
    if (bloqueo) return { ok: false, error: bloqueo, status: 409 };
  }
  const avisos: string[] = [];
  const eraPagada = op.estado === "pagada";

  await db.run(
    `UPDATE ordenes_pago SET estado='anulada', anulada_por=?, anulada_en=datetime('now','localtime'), motivo_anulacion=? WHERE id=?`,
    [usuario, motivo.trim(), ordenId]);

  const datos = { motivo: `${op.numero} anulada: ${motivo.trim()}`, usuario };
  await reversarAsientosDe("orden_pago", ordenId, datos);
  await reversarAsientosDe("rendicion", ordenId, datos);

  const rets: any = await db.run(`UPDATE retenciones_aplicadas SET anulada=1 WHERE orden_pago_id=? AND COALESCE(anulada,0)=0`, [ordenId]);
  if (Number(rets.rowsAffected)) avisos.push("El comprobante de retención quedó anulado. Si ya fue declarado en SICORE, hay que rectificar.");

  const items = await db.all(`SELECT factura_id FROM ordenes_pago_items WHERE orden_pago_id=?`, [ordenId]);
  await actualizarEstadoFacturas(items.map((i: any) => Number(i.factura_id)));

  // Si la OP salió de un lote, el lote vuelve a quedar aprobado para los pagos que se anularon (se puede volver a ejecutar sin duplicar el resto)
  const lotes = await db.all(`SELECT DISTINCT lote_id FROM lotes_pago_items WHERE op_id=?`, [ordenId]);
  if (lotes.length) {
    await db.run(`UPDATE lotes_pago_items SET op_id=NULL WHERE op_id=?`, [ordenId]);
    for (const l of lotes) {
      const r: any = await db.run(`UPDATE lotes_pago SET estado='aprobado' WHERE id=? AND estado='ejecutado'`, [Number(l.lote_id)]);
      if (Number(r.rowsAffected)) avisos.push("El lote volvió a quedar aprobado: tiene pagos pendientes de ejecutar.");
    }
  }

  if (await desvincularExtracto(ordenId)) avisos.push("Se quitó la conciliación con el extracto bancario: esa línea quedó pendiente.");

  if (eraPagada && op.medio_pago === "efectivo" && op.caja_id) {
    await movimientoCaja(Number(op.caja_id), "ingreso", Number(op.importe_neto), op.fecha, `Anulación ${op.numero}`, ordenId);
  }
  if (op.origen === "rendicion") {
    await db.run(`UPDATE viaticos SET op_rendicion_id=NULL WHERE op_rendicion_id=?`, [ordenId]);
    avisos.push("La rendición volvió a quedar sin orden de pago.");
  }
  await audit(usuario, "anular", "orden_pago", ordenId, { estado: op.estado, numero: op.numero, neto: op.importe_neto }, { estado: "anulada", motivo });
  return { ok: true, avisos };
}

export type EdicionOP = {
  motivo: string;
  fecha: string;
  observaciones?: string;
  medio_pago?: "transferencia" | "efectivo";
  cuenta_bancaria_id?: number | null;
  caja_id?: number | null;
  importe_bruto?: number; // solo anticipos o rendiciones (sin facturas)
  items: { factura_id: number; importe: number }[];
  retenciones: { config_id?: number | null; tipo: string; descripcion: string; codigo_regimen?: string; base_calculo: number; alicuota: number; importe: number }[];
};

export async function editarOP(ordenId: number, e: EdicionOP, usuario: string): Promise<Resultado> {
  const op: any = await db.get(`SELECT * FROM ordenes_pago WHERE id=?`, [ordenId]);
  if (!op) return { ok: false, error: "La orden de pago no existe", status: 404 };
  if (op.estado === "anulada") return { ok: false, error: "Una orden anulada no se puede editar", status: 400 };
  if (!e.motivo?.trim()) return { ok: false, error: "Indicá el motivo de la modificación", status: 400 };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.fecha || "")) return { ok: false, error: "Fecha inválida", status: 400 };
  const cerrado = await checkPeriodoCerrado(e.fecha);
  if (cerrado) return { ok: false, error: cerrado, status: 422 };

  const medio = e.medio_pago || op.medio_pago || "transferencia";
  const cajaId = medio === "efectivo" ? Number(e.caja_id) || null : null;
  const cuentaId = medio === "efectivo" ? null : e.cuenta_bancaria_id ? Number(e.cuenta_bancaria_id) : null;
  // Una OP en efectivo anterior a la etapa 8 puede no tener caja: solo se exige si se toca el medio de pago
  if (medio !== op.medio_pago || cajaId !== (op.caja_id ?? null)) {
    const errMedio = await validarMedioPago(medio, cajaId);
    if (errMedio) return { ok: false, error: errMedio, status: 400 };
  }

  const itemsAntes = await db.all(
    `SELECT i.factura_id, ${SQL_IMPORTE_ITEM} AS importe FROM ordenes_pago_items i JOIN facturas_recibidas f ON f.id=i.factura_id WHERE i.orden_pago_id=?`, [ordenId]);
  const items = (e.items || []).map(i => ({ factura_id: Number(i.factura_id), importe: redondear(Number(i.importe)) }));
  const sinFacturas = Number(op.es_anticipo) || op.origen === "rendicion" || itemsAntes.length === 0;
  if (!sinFacturas && items.length === 0) return { ok: false, error: "La orden tiene que cancelar al menos una factura. Para dejarla sin efecto, anulala.", status: 400 };

  for (const it of items) {
    const f: any = await db.get(`SELECT proveedor_id, importe_total, credito_interno, numero, estado FROM facturas_recibidas WHERE id=?`, [it.factura_id]);
    if (!f || Number(f.proveedor_id) !== Number(op.proveedor_id)) return { ok: false, error: "Hay una factura que no es de este proveedor", status: 400 };
    const otros: any = await db.get(
      `SELECT COALESCE(SUM(${SQL_IMPORTE_ITEM}),0) AS p FROM ordenes_pago_items i JOIN ordenes_pago o ON o.id=i.orden_pago_id JOIN facturas_recibidas f ON f.id=i.factura_id
       WHERE i.factura_id=? AND o.id<>? AND o.estado IN ('emitida','pagada')`, [it.factura_id, ordenId]);
    const antes = itemsAntes.find((x: any) => Number(x.factura_id) === it.factura_id);
    const maximo = Math.abs(Number(f.importe_total)) - Number(f.credito_interno || 0) - Math.abs(Number(otros.p));
    // Los importes históricos pueden superar el total de la factura: solo se valida lo que cambia
    if ((!antes || Math.abs(Number(antes.importe) - it.importe) > 0.01) && Math.abs(it.importe) > maximo + 0.01) {
      return { ok: false, error: `La factura ${f.numero} admite hasta ${maximo.toLocaleString("es-AR", { minimumFractionDigits: 2 })}`, status: 400 };
    }
    if (!antes && f.estado !== "pendiente_pago") return { ok: false, error: `La factura ${f.numero} no está pendiente de pago`, status: 400 };
    if (it.importe === 0) return { ok: false, error: `Indicá el importe de la factura ${f.numero}`, status: 400 };
  }

  const itemsCambian = items.length !== itemsAntes.length || items.some(i =>
    !itemsAntes.some((x: any) => Number(x.factura_id) === i.factura_id && Math.abs(Number(x.importe) - i.importe) < 0.01));
  // Sin cambios en las facturas se conserva el bruto registrado (en históricos puede diferir de la suma de ítems)
  const bruto = redondear(sinFacturas ? Number(e.importe_bruto ?? op.importe_bruto)
    : itemsCambian ? items.reduce((s, i) => s + i.importe, 0) : Number(op.importe_bruto));

  const retsAntes = await db.all(`SELECT * FROM retenciones_aplicadas WHERE orden_pago_id=? AND COALESCE(anulada,0)=0`, [ordenId]);
  const rets = (e.retenciones || []).filter(r => Number(r.importe) > 0);
  const clave = (r: any) => `${r.tipo}|${r.codigo_regimen || ""}|${redondear(Number(r.importe))}|${redondear(Number(r.base_calculo))}`;
  const retsCambian = rets.map(clave).sort().join(";") !== retsAntes.map(clave).sort().join(";");
  const totalRet = redondear(retsCambian ? rets.reduce((s, r) => s + Number(r.importe), 0) : Number(op.total_retenciones));
  // En los históricos el neto es lo que salió del banco; solo se recalcula si cambian facturas o retenciones
  const neto = redondear(itemsCambian || retsCambian || (sinFacturas && bruto !== Number(op.importe_bruto)) ? bruto - totalRet : Number(op.importe_neto));
  if (neto < 0) return { ok: false, error: "El neto a pagar no puede ser negativo", status: 400 };

  const contableCambia = e.fecha !== op.fecha || bruto !== Number(op.importe_bruto) || totalRet !== Number(op.total_retenciones)
    || neto !== Number(op.importe_neto) || medio !== (op.medio_pago || "transferencia") || cajaId !== (op.caja_id ?? null)
    || cuentaId !== (op.cuenta_bancaria_id ?? null);
  if (contableCambia) {
    const bloqueo = await puedeReversar("orden_pago", ordenId);
    if (bloqueo) return { ok: false, error: bloqueo, status: 409 };
  }
  const avisos: string[] = [];

  await db.run(
    `UPDATE ordenes_pago SET fecha=?, observaciones=?, medio_pago=?, caja_id=?, cuenta_bancaria_id=?, importe_bruto=?, total_retenciones=?, importe_neto=?,
       editada_por=?, editada_en=datetime('now','localtime'), motivo_edicion=? WHERE id=?`,
    [e.fecha, e.observaciones ?? op.observaciones, medio, cajaId, cuentaId, bruto, totalRet, neto, usuario, e.motivo.trim(), ordenId]);

  if (itemsCambian) {
    await db.run(`DELETE FROM ordenes_pago_items WHERE orden_pago_id=?`, [ordenId]);
    for (const it of items) await db.run(`INSERT INTO ordenes_pago_items (orden_pago_id,factura_id,importe) VALUES (?,?,?)`, [ordenId, it.factura_id, it.importe]);
  }
  if (retsCambian) {
    if (retsAntes.length) {
      await db.run(`UPDATE retenciones_aplicadas SET anulada=1 WHERE orden_pago_id=? AND COALESCE(anulada,0)=0`, [ordenId]);
      avisos.push("El comprobante de retención anterior quedó anulado.");
    }
    for (const r of rets) {
      await db.run(
        `INSERT INTO retenciones_aplicadas (orden_pago_id,config_id,tipo,descripcion,codigo_regimen,base_calculo,alicuota,importe) VALUES (?,?,?,?,?,?,?,?)`,
        [ordenId, r.config_id || null, r.tipo, r.descripcion, r.codigo_regimen ?? "", Number(r.base_calculo), Number(r.alicuota), redondear(Number(r.importe))]);
    }
    if (op.estado === "pagada") await generarCertificados(ordenId);
  }

  if (op.estado === "pagada") {
    if (itemsCambian || e.fecha !== op.fecha) await actualizarEstadoFacturas([...itemsAntes, ...items].map((i: any) => Number(i.factura_id)));
    // La fecha y el número de pago de las facturas siguen a la OP
    const cambiaCaja = contableCambia && (e.fecha !== op.fecha || neto !== Number(op.importe_neto) || medio !== op.medio_pago || cajaId !== (op.caja_id ?? null));
    if (cambiaCaja) {
      if (op.medio_pago === "efectivo" && op.caja_id) await movimientoCaja(Number(op.caja_id), "ingreso", Number(op.importe_neto), op.fecha, `Modificación ${op.numero}: reverso`, ordenId);
      if (cajaId) await movimientoCaja(cajaId, "egreso", neto, e.fecha, `Pago ${op.numero} (modificado)`, ordenId);
    }
    if (neto !== Number(op.importe_neto) || medio === "efectivo") {
      if (await desvincularExtracto(ordenId)) avisos.push("Cambió el importe o el medio de pago: se quitó la conciliación con el extracto.");
    }
    if (contableCambia) {
      const previo: any = await db.get(
        `SELECT a.estado FROM asientos a WHERE a.referencia_tipo='orden_pago' AND a.referencia_id=? AND ${sqlVigente()}`, [ordenId]);
      await reversarAsientosDe("orden_pago", ordenId, { motivo: `${op.numero} modificada: ${e.motivo.trim()}`, usuario });
      const a = await asientoPago(ordenId, previo?.estado === "confirmado" ? "confirmado" : "borrador");
      if (!a.id) avisos.push(`No se generó el asiento nuevo: ${a.motivo}`);
    }
  }
  await audit(usuario, "editar", "orden_pago", ordenId,
    { fecha: op.fecha, bruto: op.importe_bruto, retenciones: op.total_retenciones, neto: op.importe_neto, items: itemsAntes },
    { fecha: e.fecha, bruto, retenciones: totalRet, neto, items, motivo: e.motivo });
  return { ok: true, avisos };
}
