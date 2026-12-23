// Utilidades de las correcciones de la etapa 10 (respuestas de Ro). Todo con reverso: ningún asiento se borra.
import { APLICAR, db, lib, redondear, pesos, txt } from "./comun.mjs";
export * from "./comun.mjs";
const { reversarAsientosDe, reversarAsiento } = lib("asientos-reverso");
const { asientoCompra, asientoVenta, asientoPago, insertarAsiento } = lib("asientos-auto");
const { actualizarEstadoFacturas } = lib("ordenes-pago");
export { reversarAsiento, reversarAsientosDe, insertarAsiento, actualizarEstadoFacturas };
export const USUARIO = "etapa10_correcciones";
export const pc = async cod => (await db.get("select id from plan_cuentas where codigo=?", [cod]))?.id;

/** Lista para confirmar con Ro / la contadora (se ve en «A revisar»). */
export async function asegurarConfirmar() {
  await db.run(`CREATE TABLE IF NOT EXISTS a_confirmar (id INTEGER PRIMARY KEY AUTOINCREMENT, area TEXT DEFAULT '', referencia TEXT DEFAULT '', detalle TEXT DEFAULT '', importe REAL DEFAULT 0, creado_por TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')), resuelto INTEGER DEFAULT 0)`);
}
export async function aConfirmar(area, referencia, detalle, importe = 0) {
  await asegurarConfirmar();
  const ya = await db.get("select id from a_confirmar where area=? and referencia=? and detalle=?", [area, referencia, detalle]);
  if (!ya) await db.run("insert into a_confirmar (area,referencia,detalle,importe,creado_por) values (?,?,?,?,?)", [area, referencia, detalle, importe, USUARIO]);
}
const vig = "reversa_de IS NULL AND reversado_por IS NULL";
/** Reversa el asiento vigente de la factura recibida (si lo hay) y genera el nuevo en borrador. */
export async function reasientarCompra(id, motivo) {
  const r = await reversarAsientosDe("factura_recibida", id, { motivo, usuario: USUARIO });
  await asientoCompra(id);
  await db.run(`UPDATE asientos SET estado='borrador' WHERE referencia_tipo='factura_recibida' AND referencia_id=? AND ${vig} AND estado<>'borrador'`, [id]);
  return r.reversos.length;
}
export async function reasientarPago(opId, motivo) {
  const r = await reversarAsientosDe("orden_pago", opId, { motivo, usuario: USUARIO });
  const a = await asientoPago(opId, "borrador");
  if (!a.id) console.log("  SIN ASIENTO DE PAGO", opId, a.motivo);
  return r.reversos.length;
}
export async function reasientarVenta(id, motivo) {
  const r = await reversarAsientosDe("factura_emitida", id, { motivo, usuario: USUARIO });
  await asientoVenta(id);
  await db.run(`UPDATE asientos SET estado='borrador' WHERE referencia_tipo='factura_emitida' AND referencia_id=? AND tipo<>'cobro' AND ${vig} AND estado<>'borrador'`, [id]);
  return r.reversos.length;
}
export const asientoVigente = (tipoRef, id) => db.all(`SELECT id,tipo,estado FROM asientos WHERE referencia_tipo=? AND referencia_id=? AND ${vig}`, [tipoRef, id]);
export const pdfPaquete = rel => rel; // se usa copiarPdf directamente desde comun
