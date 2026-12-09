import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

// Buscar cuentas de gastos generales 42.x
const gastos = await c.execute(`
  SELECT codigo, nombre FROM plan_cuentas
  WHERE imputable=1 AND activo=1 AND codigo LIKE '42%'
  ORDER BY codigo LIMIT 30
`);
console.log('Cuentas 42.x (gastos):');
gastos.rows.forEach(r => console.log(' ', String(r[0]).padEnd(10), String(r[1]).slice(0,50)));

// Usar 42209 "Otros Gastos de Administración" como default más genérico
const target = '42209';
const pc = await c.execute('SELECT id, nombre FROM plan_cuentas WHERE codigo=? AND activo=1', [target]);
if (pc.rows.length) {
  await c.execute('INSERT OR REPLACE INTO parametros (clave, valor) VALUES (?, ?)', ['cuenta_gastos_default', target]);
  console.log('\ncuenta_gastos_default → ', target, String(pc.rows[0][1]));
}

// Verificar que getCuentaId funcionará con todas las claves
const claves = [
  'cuenta_gastos_default', 'cuenta_iva_credito', 'cuenta_proveedores',
  'cuenta_creditos_clientes', 'cuenta_ventas_default', 'cuenta_iva_debito',
  'cuenta_banco_default', 'cuenta_retenciones_pagar'
];

console.log('\n=== TEST getCuentaId ===');
for (const clave of claves) {
  const param = await c.execute('SELECT valor FROM parametros WHERE clave=?', [clave]);
  if (!param.rows.length) { console.log('NO PARAM:', clave); continue; }
  const codigo = String(param.rows[0][0]);
  const cuenta = await c.execute('SELECT id, nombre FROM plan_cuentas WHERE codigo=? AND activo=1', [codigo]);
  if (!cuenta.rows.length) { console.log('NO CUENTA:', clave, '→', codigo); continue; }
  console.log('✅', clave.padEnd(30), '→', codigo.padEnd(8), String(cuenta.rows[0][1]).slice(0,35));
}
