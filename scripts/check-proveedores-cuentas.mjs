import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

// Ver columnas de proveedores
const cols = await c.execute("PRAGMA table_info(proveedores)");
console.log('Columnas proveedores:', cols.rows.map(r => r[1]).join(', '));

// Distribución de proveedores por cuenta_contable_id
const dist = await c.execute(`
  SELECT pc.codigo, pc.nombre, COUNT(p.id) as provs,
         SUM((SELECT COUNT(*) FROM facturas_recibidas fr WHERE fr.proveedor_id = p.id AND fr.estado NOT IN ('anulada','anulada_nc','rechazada'))) as facturas
  FROM proveedores p
  LEFT JOIN plan_cuentas pc ON pc.id = p.cuenta_contable_id
  GROUP BY p.cuenta_contable_id
  ORDER BY facturas DESC
`);
console.log('\nProveedores por cuenta contable:');
dist.rows.forEach(r => console.log(`  ${r[0] ?? 'SIN CUENTA'} - ${(r[1] ?? 'Sin asignar').slice(0,40)}: ${r[2]} proveedores, ${r[3]} facturas`));

// Cuántos asientos de compra existen y a qué cuentas van
const asientosCuentas = await c.execute(`
  SELECT pc.codigo, pc.nombre, COUNT(DISTINCT al.asiento_id) as asientos
  FROM asientos_lineas al
  JOIN plan_cuentas pc ON pc.id = al.cuenta_id
  JOIN asientos a ON a.id = al.asiento_id
  WHERE a.referencia_tipo = 'factura_recibida' AND al.debe > 0 AND pc.codigo NOT LIKE '1%' AND pc.codigo NOT LIKE '2%'
  GROUP BY al.cuenta_id ORDER BY asientos DESC LIMIT 10
`);
console.log('\nCuentas de gasto en asientos de FR (por débito, top 10):');
asientosCuentas.rows.forEach(r => console.log(`  ${r[0]} ${(r[1]??'').slice(0,40)}: ${r[2]} asientos`));
