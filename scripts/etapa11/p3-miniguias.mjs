// Pendientes etapa 11, punto 3 (punto 11 del checklist): acuerdos «Miniguías» de Aeropuertos Argentina (vía OMD).
// Ro confirmó que NO son mensuales: son importes totales que factura Libero Contenidos (esas facturas son de Libero: NO se cargan como facturas emitidas de IT Click).
//  · Miniguías 2025 (acuerdo #16): OC 00293 del 24/07/2025, $ 12.000.000 + IVA en total por 10 miniguías, desde agosto 2025; FC A 0010-00000145 (11/08/2025, adelanto $ 6.000.000 + IVA)
//    y FC A 0010-00000152 (03/11/2025, saldo $ 6.000.000 + IVA). Fin 03/11/2025, estado cerrado (finalizado), sin cuotas futuras.
//  · Miniguías 2026 (acuerdo nuevo): orden comercial 00009/26, mayo a julio 2026, $ 2.800.000 + IVA en total, FC A 0010-00000165 (22/05/2026), cerrado.
// Las facturas de IT Click a Libero por «Recupero Gastos Aeropuertos» no forman parte de estos acuerdos: no se vinculan.
// Simula por defecto; --aplicar escribe (backup antes); --revertir restaura el acuerdo #16 y borra el de 2026.
import { APLICAR, db } from "../etapa10/comun.mjs";
const L = (...a) => console.log(...a);
const MARCA = "p3-miniguias";
const NOTA_2025 = "OC 00293 del 24/07/2025 (Aeropuertos Argentina, vía OMD). Acuerdo por importe total, no mensual: $ 12.000.000 + IVA por 10 miniguías, con inicio en agosto de 2025. " +
  "Lo facturó íntegramente Libero Contenidos (no IT Click): FC A 0010-00000145 del 11/08/2025 (adelanto de $ 6.000.000 + IVA) y FC A 0010-00000152 del 03/11/2025 (saldo de $ 6.000.000 + IVA). " +
  "Esas facturas son de Libero: no están cargadas como facturas emitidas de IT Click. Cerrado el 03/11/2025, sin cuotas futuras.";
const NOTA_2026 = "Orden comercial 00009/26 (Aeropuertos Argentina, vía OMD). Acuerdo por importe total: $ 2.800.000 + IVA, de mayo a julio de 2026. " +
  "Lo facturó Libero Contenidos (no IT Click): FC A 0010-00000165 del 22/05/2026. Esa factura es de Libero: no está cargada como factura emitida de IT Click. Cerrado.";

const prev = await db.get("SELECT * FROM acuerdos_comerciales WHERE id=16");
if (process.argv.includes("--revertir")) {
  const snap = await db.get("SELECT valor FROM parametros WHERE clave=?", [MARCA + "_antes"]);
  if (!snap) { L("No hay nada para revertir."); process.exit(0); }
  const o = JSON.parse(snap.valor);
  await db.run(`UPDATE acuerdos_comerciales SET importe_mensual=?, importe_total_acuerdo=?, fecha_inicio=?, fecha_fin=?, fecha_fin_iso=?, estado=?, nro_oc=?, notas=?, modalidad=?, facturado_por=?, moneda=? WHERE id=16`,
    [o.importe_mensual, o.importe_total_acuerdo, o.fecha_inicio, o.fecha_fin, o.fecha_fin_iso, o.estado, o.nro_oc, o.notas, o.modalidad, o.facturado_por, o.moneda]);
  const d = await db.run("DELETE FROM acuerdos_comerciales WHERE campania='Miniguías 2026' AND nro_oc='00009/26'");
  await db.run("DELETE FROM parametros WHERE clave=?", [MARCA + "_antes"]);
  L("Revertido. Acuerdos de 2026 borrados:", d.rowsAffected); process.exit(0);
}
if (!prev || !/Miniguías 2025/.test(prev.descripcion)) throw new Error("No encuentro el acuerdo #16 «Miniguías 2025»");
L("Antes (#16):", JSON.stringify({ importe_mensual: prev.importe_mensual, importe_total_acuerdo: prev.importe_total_acuerdo, fin: prev.fecha_fin_iso, estado: prev.estado, nro_oc: prev.nro_oc, facturado_por: prev.facturado_por }));
const ya2026 = await db.get("SELECT id FROM acuerdos_comerciales WHERE campania='Miniguías 2026' AND nro_oc='00009/26'");
L("Miniguías 2026:", ya2026 ? "ya existe (#" + ya2026.id + ")" : "se crea");
if (APLICAR) {
  if (!(await db.get("SELECT 1 FROM parametros WHERE clave=?", [MARCA + "_antes"])))
    await db.run("INSERT INTO parametros (clave, valor, descripcion) VALUES (?,?,?)", [MARCA + "_antes", JSON.stringify(prev), "Copia del acuerdo Miniguías 2025 antes de corregirlo (permite deshacer)"]);
  await db.run(`UPDATE acuerdos_comerciales SET importe_mensual=0, importe_total_acuerdo=12000000, moneda='ARS+IVA', fecha_inicio='2025-08-01', fecha_fin='2025-11-03', fecha_fin_iso='2025-11-03', estado='finalizado',
      nro_oc='00293', modalidad='importe_total', facturado_por='Libero Contenidos', precio_texto='$ 12.000.000 + IVA (importe total)', notas=? WHERE id=16`, [NOTA_2025]);
  if (!ya2026) {
    await db.run(`INSERT INTO acuerdos_comerciales (cliente_id, descripcion, tipo, fecha_inicio, fecha_fin, importe_mensual, importe_total_acuerdo, moneda, responsable, estado, notas, nro_oc, campania,
        precio_texto, modalidad, cliente_original, comercial_id, presupuesto_cliente, fecha_inicio_iso, fecha_fin_iso, facturado_por)
      VALUES (?,?,?,?,?,0,2800000,'ARS+IVA',?,'finalizado',?,?,?,?,?,?,?,?,?,?,?)`,
      [prev.cliente_id, "Miniguías 2026", "acuerdo", "2026-05-01", "2026-07-31", prev.responsable, NOTA_2026, "00009/26", "Miniguías 2026", "$ 2.800.000 + IVA (importe total)", "importe_total",
       prev.cliente_original, prev.comercial_id, prev.presupuesto_cliente, "2026-05-01", "2026-07-31", "Libero Contenidos"]);
  }
  L("APLICADO.");
} else L("SIMULACIÓN (usar --aplicar).");
process.exit(0);
