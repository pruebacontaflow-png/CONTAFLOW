// Vincula cada ítem de lote ejecutado con la OP que canceló su factura (si es una sola, inequívoco).
import { APLICAR, db } from "./comun.mjs";
const items = await db.all(`SELECT i.id, i.factura_id, i.importe FROM lotes_pago_items i JOIN lotes_pago l ON l.id=i.lote_id WHERE l.estado='ejecutado' AND i.op_id IS NULL AND i.factura_id IS NOT NULL`);
const ops = new Map(); for (const r of await db.all(`SELECT i.factura_id, o.id oid FROM ordenes_pago_items i JOIN ordenes_pago o ON o.id=i.orden_pago_id WHERE o.estado<>'anulada'`)) (ops.get(r.factura_id) ?? ops.set(r.factura_id, new Set()).get(r.factura_id)).add(r.oid);
let vinc = 0, sinOP = 0, varias = 0;
for (const i of items) { const s = ops.get(i.factura_id); if (!s) { sinOP++; continue; } if (s.size > 1) { varias++; continue; } if (APLICAR) await db.run("UPDATE lotes_pago_items SET op_id=? WHERE id=?", [[...s][0], i.id]); vinc++; }
console.log({ itemsSinOP: items.length, vinculados: vinc, facturaSinOP: sinOP, variasOP: varias });
