// Corrección de E: REC 58 y REC 61 (leyenda «FC nro 50» y «FC nro 53») duplicaban facturas ya canceladas por REC 56 y REC 59.
// Se anulan los dos recibos con reverso de su asiento (no se borra nada); pasan a la lista de cobros sin identificar.
import { APLICAR, db, lib } from "./comun.mjs";
const { reversarAsiento } = lib("asientos-reverso");
for (const tango of ["REC 58", "REC 61"]) {
  const r = await db.get("select * from recibos_cobro where numero_tango=? and origen='paquete_2024_2026' and coalesce(anulado,0)=0", [tango]);
  if (!r) { console.log(tango, "ya corregido"); continue; }
  console.log(tango, r.numero, "→ anular");
  if (!APLICAR) continue;
  const as = await db.all("select id from asientos where referencia_tipo='recibo_cobro' and referencia_id=? and reversa_de is null and reversado_por is null", [r.id]);
  for (const a of as) await reversarAsiento(a.id, { motivo: `Recibo ${r.numero} anulado: la leyenda de Tango (${tango}) nombra una factura que ya canceló otro recibo del paquete`, usuario: "paquete_2024_2026" });
  const items = await db.all("select factura_id from recibos_cobro_items where recibo_id=?", [r.id]);
  await db.run("update recibos_cobro set anulado=1, motivo_diferencia=? where id=?", [`ANULADO: la leyenda de Tango (${tango}) nombra una factura que ya canceló otro recibo; el ingreso de ${r.importe} queda sin identificar (a revisar).`, r.id]);
  // la línea del extracto vuelve a quedar sin vincular a la factura equivocada (solo si no es la de otro recibo vigente)
  if (r.linea_extracto_id) await db.run("update extractos_lineas set conciliado=0, referencia_tipo='', referencia_id=NULL where id=? and not exists (select 1 from recibos_cobro x where x.linea_extracto_id=? and coalesce(x.anulado,0)=0)", [r.linea_extracto_id, r.linea_extracto_id]);
  await db.run("delete from recibos_cobro_items where recibo_id=? and 0", [r.id]); // se conservan los ítems del recibo anulado
}
console.log(APLICAR ? "APLICADO" : "SIMULACIÓN");
