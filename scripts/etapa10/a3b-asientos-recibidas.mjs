// Asiento de compra (borrador) para toda factura recibida con proveedor con cuenta que no lo tenga. A revisar y rechazadas quedan sin asiento.
import { APLICAR, db, lib, pesos } from "./comun.mjs";
const { asientoCompra } = lib("asientos-auto");
const faltan = await db.all(`SELECT fr.id, fr.numero, fr.estado, fr.importe_total, fr.proveedor_id, p.razon_social, p.cuenta_contable_id FROM facturas_recibidas fr JOIN proveedores p ON p.id=fr.proveedor_id
  WHERE fr.estado NOT IN ('rechazada','a_revisar','pendiente_revision','requiere_revision') AND COALESCE(fr.moneda,'ARS') IN ('ARS','') AND COALESCE(fr.es_interna,0)=0
    AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fr.id AND a.referencia_tipo='factura_recibida' AND a.reversa_de IS NULL AND a.reversado_por IS NULL)`);
const conCuenta = faltan.filter(f => f.cuenta_contable_id), sinCuenta = faltan.filter(f => !f.cuenta_contable_id);
console.log({ faltan: faltan.length, conCuenta: conCuenta.length, sinCuenta: sinCuenta.length });
const porProv = {}; for (const f of sinCuenta) porProv[f.razon_social] = (porProv[f.razon_social] || 0) + 1;
console.log("proveedores sin cuenta (comprobantes):", Object.entries(porProv).sort((a, b) => b[1] - a[1]).slice(0, 15));
let gen = 0, fallo = [];
if (APLICAR) for (const f of conCuenta) {
  await asientoCompra(Number(f.id));
  const r = await db.run(`UPDATE asientos SET estado='borrador' WHERE referencia_id=? AND referencia_tipo='factura_recibida'`, [f.id]);
  if (r.rowsAffected) gen++; else fallo.push([f.id, f.razon_social, f.numero, f.importe_total]);
}
console.log({ generados: gen, sinAsiento: fallo.length }, fallo.slice(0, 10));
