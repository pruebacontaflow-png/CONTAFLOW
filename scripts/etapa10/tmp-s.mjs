import { db } from "./comun.mjs";
await db.run("update ordenes_pago set op_nro_tango='632', concepto='Pago FC 3018, 3019, 3020, 3083 y ND 514 (OP 632 de Tango)' where id=1581 and coalesce(op_nro_tango,'')=''");
console.log(await db.all("select id,numero,op_nro_tango,fecha,importe_neto,a_revisar,revisar_motivo from ordenes_pago where id=1581"));
console.log(await db.all("select id,fecha,descripcion,debito from extractos_lineas where debito between 3134000 and 3135000 or (fecha='2026-10-22' and debito>3000000)"));
