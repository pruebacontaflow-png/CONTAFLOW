/**
 * Generación automática de asientos contables.
 * Las cuentas se resuelven desde `plan_cuentas` usando los códigos en `parametros`.
 * Nunca hardcodea IDs ni valores impositivos.
 */
import db from "@/lib/db";
import { sqlVigente, reversarAsiento } from "@/lib/asientos-reverso";

async function getCuentaId(clave: string): Promise<number | null> {
  const param = await db.get(`SELECT valor FROM parametros WHERE clave=?`, [clave]);
  if (!param) return null;
  const cuenta = await db.get(`SELECT id FROM plan_cuentas WHERE codigo=? AND activo=1`, [param.valor]);
  return cuenta ? Number(cuenta.id) : null;
}

// Se lee del texto AAAA-MM-DD: new Date() lo interpreta en UTC y en Argentina el día 1 caía en el mes anterior
function periodoDeDate(fecha: string) {
  return { anio: Number(fecha.slice(0, 4)), mes: Number(fecha.slice(5, 7)) };
}

export async function insertarAsiento(
  fecha: string,
  descripcion: string,
  tipo: string,
  referenciaId: number,
  referenciaTipo: string,
  lineas: { cuenta_id: number; descripcion: string; debe: number; haber: number }[],
  estado: "confirmado" | "borrador" = "confirmado"
): Promise<number | null> {
  // Verificar que el período no esté cerrado
  const { anio, mes } = periodoDeDate(fecha);
  const periodo = await db.get(
    `SELECT cerrado FROM periodos_contables WHERE anio=? AND mes=?`,
    [anio, mes]
  );
  if (periodo?.cerrado) {
    console.warn(`Asiento no generado: período ${anio}/${mes} cerrado.`);
    return null;
  }

  // Verificar partida doble (tolerancia centavos)
  const sumDebe  = lineas.reduce((s, l) => s + l.debe, 0);
  const sumHaber = lineas.reduce((s, l) => s + l.haber, 0);
  if (Math.abs(sumDebe - sumHaber) > 0.01) {
    console.warn(`Asiento no balanceado: debe=${sumDebe} haber=${sumHaber}`);
    return null;
  }

  const r = await db.run(
    `INSERT INTO asientos (fecha,descripcion,tipo,referencia_id,referencia_tipo,anio,mes,estado)
     VALUES (?,?,?,?,?,?,?,?)`,
    [fecha, descripcion, tipo, referenciaId, referenciaTipo, anio, mes, estado]
  );
  const asientoId = Number(r.lastInsertRowid);

  for (const l of lineas) {
    await db.run(
      `INSERT INTO asientos_lineas (asiento_id,cuenta_id,descripcion,debe,haber) VALUES (?,?,?,?,?)`,
      [asientoId, l.cuenta_id, l.descripcion, l.debe, l.haber]
    );
  }
  return asientoId;
}

/** Asiento cuando una factura de compra pasa a pendiente_pago.
 *  Usa la cuenta contable del proveedor; si no tiene, no genera asiento. */
export async function asientoCompra(facturaId: number): Promise<void> {
  const existente = await db.get(
    `SELECT a.id FROM asientos a WHERE a.referencia_id=? AND a.referencia_tipo='factura_recibida' AND ${sqlVigente()}`,
    [facturaId]
  );
  if (existente) return;

  const factura = await db.get(
    `SELECT fr.fecha_emision, fr.importe_neto, fr.importe_iva, fr.importe_total,
            fr.concepto, fr.tipo_comprobante, fr.numero, p.cuenta_contable_id
     FROM facturas_recibidas fr
     JOIN proveedores p ON p.id = fr.proveedor_id
     WHERE fr.id=?`,
    [facturaId]
  );
  if (!factura) return;

  // Sin cuenta del proveedor: no generar asiento (quedará en pendientes)
  if (!factura.cuenta_contable_id) return;

  const [cIvaCredito, cProveedores] = await Promise.all([
    getCuentaId("cuenta_iva_credito"),
    getCuentaId("cuenta_proveedores"),
  ]);
  if (!cIvaCredito || !cProveedores) return;

  const cGastos = Number(factura.cuenta_contable_id);
  const neto  = Number(factura.importe_neto)  || 0;
  let iva     = Number(factura.importe_iva)   || 0;
  const total = Number(factura.importe_total) || 0;
  // Redondeos de centavos en neto + IVA ≠ total: la diferencia va a la línea de IVA para que el asiento cierre
  const dif = total - neto - iva;
  if (Math.abs(iva) > 0.01 && Math.abs(dif) <= 0.05) iva = +(iva + dif).toFixed(2);
  const ref   = `${factura.tipo_comprobante}-${factura.numero}`;

  const lineas: { cuenta_id: number; descripcion: string; debe: number; haber: number }[] = [];
  if (Math.abs(iva) > 0.01) { // las NC llevan IVA negativo: también revierte el crédito fiscal
    lineas.push({ cuenta_id: cGastos,     descripcion: "Gasto",    debe: neto,  haber: 0 });
    lineas.push({ cuenta_id: cIvaCredito, descripcion: "IVA CF",   debe: iva,   haber: 0 });
  } else {
    lineas.push({ cuenta_id: cGastos,     descripcion: "Gasto",    debe: total, haber: 0 });
  }
  lineas.push({ cuenta_id: cProveedores, descripcion: "Proveedor", debe: 0, haber: total });

  await insertarAsiento(
    String(factura.fecha_emision),
    `Compra ${ref}`,
    "compra",
    facturaId,
    "factura_recibida",
    lineas
  );
}

/** Al asignar o cambiar la cuenta contable de un proveedor: reversa el asiento de compra que usaba otra cuenta
 *  y genera el nuevo. Los que ya usan la cuenta correcta no se tocan. */
export async function regenerarAsientosProveedor(proveedorId: number): Promise<{ generados: number; errores: number }> {
  const prov = await db.get(`SELECT cuenta_contable_id FROM proveedores WHERE id=?`, [proveedorId]);
  const cuenta = prov?.cuenta_contable_id ? Number(prov.cuenta_contable_id) : null;
  const frs = await db.all(
    `SELECT fr.id FROM facturas_recibidas fr WHERE fr.proveedor_id = ? AND fr.estado NOT IN ('anulada','anulada_nc','rechazada','pendiente_revision','requiere_revision') AND COALESCE(fr.es_interna,0)=0`,
    [proveedorId]
  );
  let generados = 0, errores = 0;
  for (const fr of frs) {
    const a = await db.get(
      `SELECT a.id, EXISTS (SELECT 1 FROM asientos_lineas al WHERE al.asiento_id=a.id AND al.cuenta_id=? AND al.debe<>0) AS misma
       FROM asientos a WHERE a.referencia_id=? AND a.referencia_tipo='factura_recibida' AND ${sqlVigente()}`,
      [cuenta ?? -1, fr.id]
    );
    if (a) {
      if (cuenta && Number(a.misma)) continue;
      const r = await reversarAsiento(Number(a.id), { motivo: "Cambio de cuenta contable del proveedor" });
      if (!r.id) { errores++; continue; }
    }
    if (!cuenta) continue;
    try {
      await asientoCompra(Number(fr.id));
      const creado = await db.get(`SELECT a.id FROM asientos a WHERE a.referencia_id=? AND a.referencia_tipo='factura_recibida' AND ${sqlVigente()}`, [fr.id]);
      if (creado) {
        // Mismo estado que el resto de los asientos de compra generados en lote: se revisan antes de confirmar
        await db.run(`UPDATE asientos SET estado='borrador' WHERE id=?`, [creado.id]);
        generados++;
      }
    } catch {
      errores++;
    }
  }
  return { generados, errores };
}

/** Asiento cuando se emite una factura de venta */
export async function asientoVenta(facturaId: number): Promise<void> {
  const existente = await db.get(
    `SELECT a.id FROM asientos a WHERE a.referencia_id=? AND a.referencia_tipo='factura_emitida' AND a.tipo <> 'cobro' AND ${sqlVigente()}`,
    [facturaId]
  );
  if (existente) return;

  const factura = await db.get(
    `SELECT fecha_emision, importe_neto, importe_iva, importe_total, concepto, tipo_comprobante, numero
     FROM facturas_emitidas WHERE id=?`,
    [facturaId]
  );
  if (!factura) return;

  const [cClientes, cVentas, cIvaDebito] = await Promise.all([
    getCuentaId("cuenta_creditos_clientes"),
    getCuentaId("cuenta_ventas_default"),
    getCuentaId("cuenta_iva_debito"),
  ]);
  if (!cClientes || !cVentas || !cIvaDebito) return;

  const neto  = Number(factura.importe_neto)  || 0;
  const iva   = Number(factura.importe_iva)   || 0;
  const total = Number(factura.importe_total) || 0;
  const ref   = `${factura.tipo_comprobante}-${factura.numero}`;

  await insertarAsiento(
    String(factura.fecha_emision),
    `Venta ${ref} – ${factura.concepto || ""}`.trim(),
    "automatico_venta",
    facturaId,
    "factura_emitida",
    [
      { cuenta_id: cClientes,  descripcion: "Crédito cliente", debe: total, haber: 0    },
      { cuenta_id: cVentas,    descripcion: "Venta",           debe: 0,     haber: neto },
      { cuenta_id: cIvaDebito, descripcion: "IVA DF",          debe: 0,     haber: iva  },
    ]
  );
}

/** Asiento cuando se registra un recibo de cobro */
export async function asientoCobro(reciboId: number, estado: "confirmado" | "borrador" = "confirmado"): Promise<void> {
  const existente = await db.get(
    `SELECT a.id FROM asientos a WHERE a.referencia_id=? AND a.referencia_tipo='recibo_cobro' AND ${sqlVigente()}`,
    [reciboId]
  );
  if (existente) return;

  const recibo = await db.get(
    `SELECT rc.fecha, rc.numero, rc.importe, rc.concepto, rc.cuenta_bancaria_id, rc.medio_cobro,
            c.razon_social as cliente_nombre
     FROM recibos_cobro rc JOIN clientes c ON c.id = rc.cliente_id
     WHERE rc.id=?`,
    [reciboId]
  );
  if (!recibo) return;

  const [cClientes, cBanco, cValores] = await Promise.all([
    getCuentaId("cuenta_creditos_clientes"),
    getCuentaId("cuenta_banco_default"),
    getCuentaId("cuenta_valores_a_depositar"),
  ]);
  // Si el recibo indica la cuenta bancaria donde se cobró, el ingreso va a su cuenta contable
  let cBancoCobro = cBanco;
  if (recibo.cuenta_bancaria_id) {
    const cb = await db.get(`SELECT cuenta_contable_id FROM cuentas_bancarias WHERE id=?`, [Number(recibo.cuenta_bancaria_id)]);
    if (cb?.cuenta_contable_id) cBancoCobro = Number(cb.cuenta_contable_id);
  }
  // Cobro con cheque de terceros: entra a "Valores a depositar" (cartera) y pasa al banco cuando se deposita
  const conCheque = String(recibo.medio_cobro) === "cheque";
  const cIngreso = conCheque ? cValores : cBancoCobro;
  if (!cClientes || !cIngreso) return;

  const importe = Number(recibo.importe);
  // Retenciones que el cliente practicó en este cobro (certificado cargado): van al activo de retenciones sufridas, no al ingreso
  const rets: any[] = await db.all(
    `SELECT s.tipo, s.cuenta_codigo, SUM(s.importe) AS importe FROM retenciones_sufridas s WHERE s.recibo_id=? AND s.importe>0 GROUP BY s.tipo, s.cuenta_codigo`, [reciboId]);
  const lineas = [{ cuenta_id: cIngreso, descripcion: conCheque ? "Cheque en cartera (valores a depositar)" : "Ingreso banco", debe: importe, haber: 0 }];
  let totalRet = 0;
  for (const r of rets) {
    const codigo = String(r.cuenta_codigo || "") || (String(r.tipo).startsWith("iibb") ? "11409" : "11408");
    const cta = await db.get(`SELECT id FROM plan_cuentas WHERE codigo=? AND activo=1`, [codigo]);
    if (!cta) return; // sin la cuenta de retenciones no se arma un asiento incompleto
    const imp = Math.round(Number(r.importe) * 100) / 100;
    totalRet += imp;
    lineas.push({ cuenta_id: Number(cta.id), descripcion: `Retención de ${String(r.tipo).startsWith("iibb") ? "IIBB" : "Ganancias"} sufrida`, debe: imp, haber: 0 });
  }
  lineas.push({ cuenta_id: cClientes, descripcion: "Cancelación cliente", debe: 0, haber: Math.round((importe + totalRet) * 100) / 100 });

  await insertarAsiento(String(recibo.fecha), `Cobro recibo ${recibo.numero} – ${recibo.cliente_nombre}`, "automatico_cobro", reciboId, "recibo_cobro", lineas, estado);
}

/** Cuenta contable del Fondo fijo según la moneda. */
export async function cuentaFondoFijo(moneda = "ARS"): Promise<number | null> {
  return getCuentaId(moneda === "ARS" ? "cuenta_fondo_fijo_ars" : "cuenta_fondo_fijo_usd");
}

/** Asiento de una orden de pago pagada, como en Tango:
 *  Debe 21101 Proveedores (total de las facturas canceladas; 11412 si es un anticipo)
 *  Haber banco de la OP (o Fondo fijo si fue en efectivo) por el neto pagado
 *  Haber 21410 Ret. Ganancias y 21411 IIBB por las retenciones.
 *  Devuelve el id del asiento o el motivo por el que no se generó (nunca lanza por eso). */
export async function asientoPago(
  ordenId: number,
  estado: "confirmado" | "borrador" = "confirmado"
): Promise<{ id: number | null; motivo?: string }> {
  const existente = await db.get(
    `SELECT a.id FROM asientos a WHERE a.referencia_id=? AND a.referencia_tipo='orden_pago' AND ${sqlVigente()}`,
    [ordenId]
  );
  if (existente) return { id: Number(existente.id) };

  const orden = await db.get(
    `SELECT op.fecha, op.numero, op.importe_bruto, op.total_retenciones, op.importe_neto, op.es_anticipo,
            op.medio_pago, op.caja_id, cj.moneda AS caja_moneda, cb.cuenta_contable_id AS cuenta_banco_op
     FROM ordenes_pago op
     LEFT JOIN fondo_fijo_cajas cj ON cj.id = op.caja_id
     LEFT JOIN cuentas_bancarias cb ON cb.id = op.cuenta_bancaria_id
     WHERE op.id=?`,
    [ordenId]
  );
  if (!orden) return { id: null, motivo: "La orden de pago no existe" };

  const efectivo = orden.medio_pago === "efectivo";
  const [cDebe, cHaberPago, cRetGan, cRetIibb] = await Promise.all([
    getCuentaId(Number(orden.es_anticipo) ? "cuenta_anticipo_proveedores" : "cuenta_proveedores"),
    efectivo
      ? cuentaFondoFijo(String(orden.caja_moneda || "ARS"))
      : orden.cuenta_banco_op ? Promise.resolve(Number(orden.cuenta_banco_op)) : getCuentaId("cuenta_banco_default"),
    getCuentaId("cuenta_retenciones_pagar"),
    getCuentaId("cuenta_ret_iibb"),
  ]);
  if (!cDebe || !cHaberPago) {
    return { id: null, motivo: `Falta la cuenta contable en parámetros (${!cDebe ? "proveedores/anticipos" : efectivo ? "fondo fijo" : "banco"})` };
  }

  const bruto = +Number(orden.importe_bruto).toFixed(2);
  const ret   = +Number(orden.total_retenciones).toFixed(2);
  const neto  = +Number(orden.importe_neto).toFixed(2);

  const lineas: { cuenta_id: number; descripcion: string; debe: number; haber: number }[] = [
    { cuenta_id: cDebe, descripcion: Number(orden.es_anticipo) ? "Anticipo a proveedor" : "Cancelación proveedor", debe: bruto, haber: 0 },
    { cuenta_id: cHaberPago, descripcion: efectivo ? "Pago en efectivo (fondo fijo)" : "Egreso banco", debe: 0, haber: neto },
  ];
  if (Math.abs(ret) > 0.005) {
    const porTipo = await db.get(
      `SELECT COALESCE(SUM(CASE WHEN tipo LIKE 'iibb%' THEN importe ELSE 0 END),0) AS iibb
       FROM retenciones_aplicadas WHERE orden_pago_id=? AND COALESCE(anulada,0)=0`,
      [ordenId]
    );
    const iibb = +Math.min(Number(porTipo?.iibb) || 0, ret).toFixed(2);
    const ganancias = +(ret - iibb).toFixed(2);
    if ((ganancias && !cRetGan) || (iibb && !cRetIibb)) return { id: null, motivo: "Falta la cuenta de retenciones en parámetros" };
    if (ganancias) lineas.push({ cuenta_id: cRetGan!, descripcion: "Retención Ganancias a depositar", debe: 0, haber: ganancias });
    if (iibb) lineas.push({ cuenta_id: cRetIibb!, descripcion: "Retención IIBB a pagar", debe: 0, haber: iibb });
  }

  const id = await insertarAsiento(
    String(orden.fecha),
    `Pago ${orden.numero}`,
    "automatico_pago",
    ordenId,
    "orden_pago",
    lineas,
    estado
  );
  return id
    ? { id }
    : { id: null, motivo: "No se generó: período cerrado o asiento no balanceado (bruto ≠ neto + retenciones)" };
}

/**
 * Asiento del gasto de una rendición: Debe gastos (cuenta genérica, a reclasificar por contaduría) / Haber proveedores.
 * El pago de la orden (asientoPago) cancela ese pasivo contra banco o fondo fijo.
 */
export async function asientoRendicion(opId: number): Promise<{ id: number | null; motivo?: string }> {
  const existente = await db.get(
    `SELECT a.id FROM asientos a WHERE a.referencia_id=? AND a.referencia_tipo='rendicion' AND ${sqlVigente()}`, [opId]);
  if (existente) return { id: Number(existente.id) };
  const op = await db.get(`SELECT fecha, numero, importe_bruto, nombre_en_banco FROM ordenes_pago WHERE id=?`, [opId]);
  if (!op) return { id: null, motivo: "La orden de pago no existe" };
  const [cGasto, cProv] = await Promise.all([getCuentaId("cuenta_gastos_default"), getCuentaId("cuenta_proveedores")]);
  if (!cGasto || !cProv) return { id: null, motivo: "Falta la cuenta de gastos o de proveedores en parámetros" };
  const total = +Number(op.importe_bruto).toFixed(2);
  const id = await insertarAsiento(
    String(op.fecha), `Rendición de gastos ${op.nombre_en_banco || ""} (${op.numero})`, "automatico_rendicion", opId, "rendicion",
    [
      { cuenta_id: cGasto, descripcion: "Gastos rendidos", debe: total, haber: 0 },
      { cuenta_id: cProv, descripcion: "Rendición a pagar", debe: 0, haber: total },
    ], "borrador");
  return id ? { id } : { id: null, motivo: "No se generó: período cerrado" };
}

/** Asiento de una nota interna aprobada. Débito: Debe cuenta / Haber proveedores. Crédito: Debe proveedores / Haber cuenta. */
export async function asientoNotaInterna(id: number): Promise<{ id: number | null; motivo?: string }> {
  const existente = await db.get(
    `SELECT a.id FROM asientos a WHERE a.referencia_id=? AND a.referencia_tipo='factura_recibida' AND ${sqlVigente()}`, [id]);
  if (existente) return { id: Number(existente.id) };
  const n = await db.get(`SELECT fecha_emision, numero, tipo_comprobante, importe_total, motivo_interna, nota_cuenta_id FROM facturas_recibidas WHERE id=?`, [id]);
  const cProv = await getCuentaId("cuenta_proveedores");
  if (!n || !cProv || !n.nota_cuenta_id) return { id: null, motivo: "No se generó el asiento: falta la cuenta de la nota o la de proveedores" };
  const importe = Math.abs(Number(n.importe_total));
  const credito = Number(n.importe_total) < 0;
  const cuenta = Number(n.nota_cuenta_id);
  const asiento = await insertarAsiento(
    String(n.fecha_emision), `${n.tipo_comprobante} ${n.numero}: ${n.motivo_interna}`, "nota_interna", id, "factura_recibida",
    [
      { cuenta_id: credito ? cProv : cuenta, descripcion: credito ? "Crédito a favor" : "Débito interno", debe: importe, haber: 0 },
      { cuenta_id: credito ? cuenta : cProv, descripcion: credito ? "Ajuste interno" : "Proveedor", debe: 0, haber: importe },
    ]);
  return asiento ? { id: asiento } : { id: null, motivo: "No se generó el asiento: período cerrado" };
}
