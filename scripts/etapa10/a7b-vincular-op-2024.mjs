// A.7b: las OP 2024 (libros Tango) quedan vinculadas a su línea del extracto 2024 en ambos sentidos (ordenes_pago.linea_extracto_id).
import { APLICAR, db } from "./comun.mjs";
const l = await db.all("select l.id, l.referencia_id oid from extractos_lineas l join extractos_bancarios e on e.id=l.extracto_id where e.origen='libros_tango_2024' and l.referencia_tipo='orden_pago' and l.referencia_id is not null");
let n = 0; const vistas = new Set();
for (const x of l) { if (vistas.has(x.oid)) continue; vistas.add(x.oid); if (APLICAR) await db.run("update ordenes_pago set linea_extracto_id=? where id=? and (linea_extracto_id is null or linea_extracto_id=0)", [x.id, x.oid]); n++; }
console.log({ opsVinculadas: n, lineasConVarias: l.length - vistas.size }, APLICAR ? "APLICADO" : "SIMULACIÓN");
