// Genera los asientos de compra que falten para proveedores con cuenta (en borrador). Sin --aplicar solo muestra.
import { db, APLICAR, libAsientos } from './comun.mjs';
const ids = process.argv.slice(2).filter(a => /^\d+$/.test(a)).map(Number);
const faltan = (await db.execute(
  `SELECT fr.id, fr.proveedor_id, fr.numero, fr.importe_neto, fr.importe_iva, fr.importe_total
   FROM facturas_recibidas fr JOIN proveedores p ON p.id=fr.proveedor_id
   WHERE p.cuenta_contable_id IS NOT NULL AND fr.estado NOT IN ('anulada','anulada_nc','rechazada') AND COALESCE(fr.moneda,'ARS') IN ('ARS','')
     AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fr.id AND a.referencia_tipo='factura_recibida')`
)).rows.filter(r => !ids.length || ids.includes(Number(r.proveedor_id)));
const { asientoCompra } = APLICAR ? libAsientos() : {};
let generados = 0; const sin = [];
for (const f of faltan) {
  if (!APLICAR) continue;
  await asientoCompra(Number(f.id));
  const r = await db.execute({ sql: `UPDATE asientos SET estado='borrador' WHERE referencia_id=? AND referencia_tipo='factura_recibida'`, args: [f.id] });
  if (r.rowsAffected) generados++; else sin.push({ id: Number(f.id), numero: f.numero, neto: f.importe_neto, iva: f.importe_iva, total: f.importe_total });
}
console.log({ faltaban: faltan.length, generados, sin_asiento: sin });
