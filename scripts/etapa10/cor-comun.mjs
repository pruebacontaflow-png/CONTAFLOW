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

// ── Retenciones sufridas: columnas nuevas (idempotente; la app las crea igual en src/lib/db.ts) ──
export async function migrarRetenciones() {
  for (const c of ["certificado_path TEXT DEFAULT ''", "fuente TEXT DEFAULT ''", "observaciones TEXT DEFAULT ''", "factura_id INTEGER", "cuenta_codigo TEXT DEFAULT ''"]) {
    try { await db.run(`ALTER TABLE retenciones_sufridas ADD COLUMN ${c}`); } catch {}
  }
}
const CTA = { ganancias: "11408", iibb: "11409", sin: "11413" };
const ctaNombre = { ganancias: "Retención de Ganancias sufrida", iibb: "Retención de IIBB sufrida", sin: "Retención sin identificar (a revisar)" };
/** Próximo número de recibo RC-AAAA-NNNNNN. */
export async function numeroRecibo(anio) {
  const f = await db.all("select numero from recibos_cobro where numero like ?", [`RC-${anio}-%`]);
  return `RC-${anio}-${String(Math.max(0, ...f.map(r => parseInt(String(r.numero).slice(8), 10) || 0)) + 1).padStart(6, "0")}`;
}
/** Recalcula la diferencia del recibo (retenciones identificadas vs sin identificar) y regenera su asiento con reverso. */
export async function asentarRecibo(rid, motivo) {
  const r = await db.get("select r.*, c.razon_social cli from recibos_cobro r join clientes c on c.id=r.cliente_id where r.id=?", [rid]);
  const cxc = redondear((await db.get("select coalesce(sum(importe),0) s from recibos_cobro_items where recibo_id=?", [rid])).s);
  const rets = await db.all("select tipo, sum(importe) s from retenciones_sufridas where recibo_id=? group by tipo", [rid]);
  const por = { ganancias: 0, iibb: 0 }; for (const x of rets) por[String(x.tipo).startsWith("iibb") ? "iibb" : "ganancias"] += x.s;
  const total = redondear(cxc - r.importe); const sin = redondear(total - por.ganancias - por.iibb);
  if (sin < -0.02) throw new Error(`Recibo ${r.numero}: retenciones identificadas ${por.ganancias + por.iibb} > diferencia ${total}`);
  const dif = sin > 0.01 ? sin : 0;
  await db.run("update recibos_cobro set diferencia=?, motivo_diferencia=? where id=?", [dif, dif ? `Entró ${pesos(r.importe)} y las facturas suman ${pesos(cxc)}: ${pesos(dif)} sin certificado de retención (cuenta 11413, la reclasificación definitiva la confirma la contadora).` : "", rid]);
  const ban = await db.get("select cb.cuenta_contable_id c from cuentas_bancarias cb where cb.id=?", [r.cuenta_bancaria_id]); const cb = ban?.c ?? (await db.get("select cuenta_contable_id c from cuentas_bancarias where banco like '%Credicoop%' order by id limit 1")).c;
  const lineas = [{ cuenta_id: cb, descripcion: "Ingreso banco", debe: r.importe, haber: 0 }];
  for (const [k, v] of [["ganancias", por.ganancias], ["iibb", por.iibb], ["sin", dif]]) if (v > 0.005) lineas.push({ cuenta_id: await pc(CTA[k]), descripcion: ctaNombre[k], debe: redondear(v), haber: 0 });
  lineas.push({ cuenta_id: await pc("11301"), descripcion: "Cancelación cliente", debe: 0, haber: redondear(r.importe + por.ganancias + por.iibb + dif) });
  await reversarAsientosDe("recibo_cobro", rid, { motivo, usuario: USUARIO });
  const aid = await insertarAsiento(r.fecha, `Cobro recibo ${r.numero} – ${r.cli}`, "automatico_cobro", rid, "recibo_cobro", lineas, "borrador");
  if (aid) await db.run("update recibos_cobro set asiento_id=? where id=?", [aid, rid]); else console.log("  SIN ASIENTO recibo", r.numero);
  return { ganancias: por.ganancias, iibb: por.iibb, sin: dif };
}
/** Crea un recibo con sus ítems, vincula la línea del extracto y deja el asiento. */
export async function crearRecibo({ fecha, clienteId, importe, facturas, lineaId, concepto, motivo }) {
  const cta = await db.get("select id from cuentas_bancarias where banco like '%Credicoop%' order by id limit 1");
  const numero = await numeroRecibo(fecha.slice(0, 4));
  const res = await db.run(`INSERT INTO recibos_cobro (numero,fecha,cliente_id,importe,concepto,medio_cobro,cuenta_bancaria_id,creado_por,origen,linea_extracto_id,diferencia,motivo_diferencia) VALUES (?,?,?,?,?,'transferencia',?,?,'correcciones_ro',?,0,'')`,
    [numero, fecha, clienteId, importe, concepto, cta.id, USUARIO, lineaId ?? null]);
  const rid = Number(res.lastInsertRowid);
  for (const f of facturas) await db.run("insert into recibos_cobro_items (recibo_id,factura_id,importe) values (?,?,?)", [rid, f.id, f.importe]);
  if (lineaId) await db.run("update extractos_lineas set conciliado=1, referencia_tipo='factura_emitida', referencia_id=? where id=?", [facturas[0].id, lineaId]);
  await asentarRecibo(rid, motivo);
  return { rid, numero };
}
