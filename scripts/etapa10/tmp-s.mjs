import { db, lib } from "./comun.mjs";
console.log(await db.get("select id,importe_bruto,total_retenciones,importe_neto,linea_extracto_id,a_revisar from ordenes_pago where id=1581"));
const as = await db.all("select a.id,a.estado,a.reversa_de,a.reversado_por,(select group_concat(c.codigo||' D'||l.debe||' H'||l.haber,' | ') from asientos_lineas l join plan_cuentas c on c.id=l.cuenta_id where l.asiento_id=a.id) l from asientos a where referencia_tipo='orden_pago' and referencia_id=1581 order by id");
console.log(as);
const s = await lib("liquidacion-impuestos").liquidarSICORE("2026-10");
console.log(s.resultado, s.advertencias, JSON.stringify(s.pasos).slice(0,300));
console.log(JSON.stringify(Object.values(s).find(v=>Array.isArray(v)&&v[0]?.filas)?.filter?.(x=>1)).slice(0,10));
const fila = JSON.stringify(s).match(/E\.R\.A\.[^}]*/); console.log(fila?.[0]);
