/**
 * Editar, anular o borrar una factura corrige su asiento con un reverso (nunca se borra un asiento).
 */
import db from "@/lib/db";
import { buscarCentro } from "@/lib/centros-costo";
import { asientoCompra, asientoVenta } from "@/lib/asientos-auto";
import { puedeReversar, reversarAsientosDe, sqlVigente } from "@/lib/asientos-reverso";

export type TipoFactura = "recibida" | "emitida";
type Resultado = { ok: true; aviso?: string } | { ok: false; error: string; status: number };

const CFG = {
  recibida: {
    tabla: "facturas_recibidas", ref: "factura_recibida", tercero: "proveedor_id",
    anulados: ["anulada", "rechazada"], conAsiento: ["pendiente_pago", "pagada", "anulada_nc", "nc_aplicada"],
  },
  emitida: {
    tabla: "facturas_emitidas", ref: "factura_emitida", tercero: "cliente_id",
    anulados: ["anulada", "rechazada"], conAsiento: ["cobro_pendiente", "cobrada"],
  },
} as const;

/** Pagos (OP no anulada) o cobros (recibo) que ya cancelan la factura. */
async function cancelaciones(tipo: TipoFactura, id: number): Promise<string | null> {
  if (tipo === "recibida") {
    const r: any = await db.all(
      `SELECT DISTINCT op.numero FROM ordenes_pago_items i JOIN ordenes_pago op ON op.id=i.orden_pago_id
       WHERE i.factura_id=? AND op.estado <> 'anulada'`, [id]);
    return r.length ? `Tiene pagos (${r.map((x: any) => x.numero).join(", ")}). Anulá primero la orden de pago.` : null;
  }
  const r: any = await db.all(
    `SELECT DISTINCT rc.numero FROM recibos_cobro_items i JOIN recibos_cobro rc ON rc.id=i.recibo_id WHERE i.factura_id=? AND COALESCE(rc.anulado,0)=0`, [id]);
  return r.length ? `Tiene recibos de cobro (${r.map((x: any) => x.numero).join(", ")}). Eliminá primero el recibo.` : null;
}

const CAMPOS = ["tipo_comprobante", "fecha_emision", "importe_neto", "importe_iva", "importe_total"] as const;

export async function editarFactura(tipo: TipoFactura, id: number, body: any, usuario: string): Promise<Resultado> {
  const cfg = CFG[tipo];
  const actual: any = await db.get(`SELECT * FROM ${cfg.tabla} WHERE id=?`, [id]);
  if (!actual) return { ok: false, error: "No encontrado", status: 404 };
  if (actual.es_interna) return { ok: false, error: "Las notas internas no se editan: anulala y cargá otra", status: 409 };

  const nuevo: any = {};
  for (const c of [cfg.tercero, "tipo_comprobante", "numero", "fecha_emision", "fecha_vencimiento", "importe_neto", "tipo_iva", "importe_iva", "importe_total", "concepto", "estado"]) {
    nuevo[c] = body[c] === undefined ? actual[c] : body[c];
  }
  // Centro de costo: dato interno (no toca importes ni asientos). Solo se cambia si viene en el pedido.
  const centroNuevo = body.centro_costo === undefined || cfg.tabla !== "facturas_recibidas" ? undefined : String(body.centro_costo ?? "").trim();
  const cambiaImportes = [cfg.tercero, ...CAMPOS].some(c => String(nuevo[c]) !== String(actual[c]));
  const seAnula = (cfg.anulados as readonly string[]).includes(nuevo.estado) && !(cfg.anulados as readonly string[]).includes(actual.estado);

  if (cambiaImportes || seAnula) {
    const pagos = await cancelaciones(tipo, id);
    if (pagos) return { ok: false, error: pagos, status: 409 };
    const bloqueo = await puedeReversar(cfg.ref, id);
    if (bloqueo) return { ok: false, error: bloqueo, status: 409 };
  }

  await db.run(
    `UPDATE ${cfg.tabla} SET ${cfg.tercero}=?, tipo_comprobante=?, numero=?, fecha_emision=?, fecha_vencimiento=?, importe_neto=?, tipo_iva=?, importe_iva=?, importe_total=?, concepto=?, estado=? WHERE id=?`,
    [nuevo[cfg.tercero], nuevo.tipo_comprobante, nuevo.numero, nuevo.fecha_emision, nuevo.fecha_vencimiento, nuevo.importe_neto,
     nuevo.tipo_iva, nuevo.importe_iva, nuevo.importe_total, nuevo.concepto, nuevo.estado, id]
  );
  if (centroNuevo !== undefined && centroNuevo !== String(actual.centro_costo ?? "").trim()) {
    const c: any = centroNuevo ? await buscarCentro(centroNuevo) : null;
    if (centroNuevo && !c) return { ok: false, error: "Ese centro de costo no existe en el maestro", status: 400 };
    await db.run(`UPDATE facturas_recibidas SET centro_costo=?, centro_origen='', centro_nota='' WHERE id=?`, [c?.nombre ?? "", id]);
  }
  // Un vencimiento cargado a mano en una emitida es dato del documento (deja de figurar como "calculado")
  if (tipo === "emitida" && String(nuevo.fecha_vencimiento) !== String(actual.fecha_vencimiento)) {
    await db.run(`UPDATE facturas_emitidas SET vencimiento_origen='documento' WHERE id=?`, [id]);
  }
  // Mantener el período contable en el mes de emisión si cambió la fecha
  if (String(nuevo.fecha_emision) !== String(actual.fecha_emision)) {
    await db.run(`UPDATE ${cfg.tabla} SET periodo_contable=? WHERE id=?`, [String(nuevo.fecha_emision).slice(0, 7), id]);
  }

  const vigente: any = await db.get(
    `SELECT a.estado FROM asientos a WHERE a.referencia_tipo=? AND a.referencia_id=? AND a.tipo<>'cobro' AND ${sqlVigente()}`, [cfg.ref, id]);
  if (seAnula || (cambiaImportes && vigente)) {
    await reversarAsientosDe(cfg.ref, id, { motivo: seAnula ? "Comprobante anulado o rechazado" : "Comprobante modificado", usuario });
  }
  if ((cfg.conAsiento as readonly string[]).includes(nuevo.estado)) {
    await (tipo === "recibida" ? asientoCompra(id) : asientoVenta(id)); // no hace nada si ya hay uno vigente
    if (vigente?.estado === "borrador") {
      await db.run(`UPDATE asientos SET estado='borrador' WHERE referencia_tipo=? AND referencia_id=? AND tipo<>'cobro' AND reversa_de IS NULL AND reversado_por IS NULL`, [cfg.ref, id]);
    }
  }
  return { ok: true };
}

export async function eliminarFactura(tipo: TipoFactura, id: number, usuario: string): Promise<Resultado> {
  const cfg = CFG[tipo];
  const actual: any = await db.get(`SELECT * FROM ${cfg.tabla} WHERE id=?`, [id]);
  if (!actual) return { ok: false, error: "No encontrado", status: 404 };
  if (actual.es_interna && actual.estado !== "pendiente_revision") return { ok: false, error: "La nota interna ya se aprobó: anulala en lugar de borrarla", status: 409 };

  const pagos = await cancelaciones(tipo, id);
  if (pagos) return { ok: false, error: pagos, status: 409 };
  // Una factura que ya figuró en una OP (aunque anulada) o en un lote no se borra: se anula, para no perder el historial
  const enHistorial: any = tipo === "recibida"
    ? await db.get(
        `SELECT 1 AS x WHERE EXISTS (SELECT 1 FROM ordenes_pago_items WHERE factura_id=?)
            OR EXISTS (SELECT 1 FROM lotes_pago_items li JOIN lotes_pago l ON l.id=li.lote_id WHERE li.factura_id=? AND l.estado<>'cancelado')`, [id, id])
    : null;
  if (enHistorial) return { ok: false, error: "La factura figura en una orden de pago o en un lote: no se puede eliminar. Cambiá su estado a anulada.", status: 409 };

  const bloqueo = await puedeReversar(cfg.ref, id);
  if (bloqueo) return { ok: false, error: bloqueo, status: 409 };
  await reversarAsientosDe(cfg.ref, id, { motivo: `Comprobante ${actual.tipo_comprobante} ${actual.numero} eliminado`, usuario });

  // Al borrar una NC que anulaba una factura, la original vuelve a estar pendiente
  if (tipo === "recibida" && actual.nc_imputa_id) {
    await db.run(`UPDATE facturas_recibidas SET estado='pendiente_pago' WHERE id=? AND estado='anulada_nc'`, [actual.nc_imputa_id]);
  }
  await db.run(`DELETE FROM ${cfg.tabla} WHERE id=?`, [id]);
  return { ok: true };
}
