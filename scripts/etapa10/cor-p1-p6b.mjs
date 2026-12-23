// Ajuste de los ítems de OP de las correcciones 2, 3 y 4 (los de planilla llevan importe explícito) y estado de la NC de Durand.
import { APLICAR, db, actualizarEstadoFacturas } from "./cor-comun.mjs";
const sets = [[1381, 4000000], [1966, -100000], [1392, 1100000], [1967, 10000]];
for (const [id, imp] of sets) console.log("item", id, "→", imp);
if (APLICAR) {
  for (const [id, imp] of sets) await db.run("update ordenes_pago_items set importe=? where id=?", [imp, id]);
  await db.run("update facturas_recibidas set estado='nc_aplicada' where id=2131");
  await actualizarEstadoFacturas([1567, 2157, 1227, 2161, 2130, 1343]);
  await db.run("update facturas_recibidas set estado_pago='Pagado' where id in (1567,1227,2161,2130) and estado='pagada'");
  console.log(await db.all("select id,estado,fecha_pago,numero_op from facturas_recibidas where id in (1567,2157,1227,2161,2130,2131,1343)"));
}
