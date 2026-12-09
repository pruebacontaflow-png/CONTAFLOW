import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

// Buscar cuentas 4.x imputables
const c4 = await c.execute(`
  SELECT codigo, nombre, imputable FROM plan_cuentas
  WHERE codigo LIKE '4%'
  AND imputable=1 AND activo=1
  ORDER BY codigo LIMIT 20
`);
console.log('Cuentas 4.x imputables:');
c4.rows.forEach(r => console.log(' ', String(r[0]).padEnd(10), String(r[1]).slice(0,50)));

// Buscar cualquier cuenta de gastos generales
const cGen = await c.execute(`
  SELECT codigo, nombre FROM plan_cuentas
  WHERE imputable=1 AND activo=1
  AND (nombre LIKE '%General%' OR nombre LIKE '%Administr%' OR nombre LIKE '%Servicio%' OR nombre LIKE '%Honorar%')
  AND codigo LIKE '4%'
  ORDER BY codigo LIMIT 10
`);
console.log('\nCuentas gastos generales (4.x):');
cGen.rows.forEach(r => console.log(' ', String(r[0]).padEnd(10), String(r[1]).slice(0,50)));

// Ahora fijar los parametros correctos
const fixes = [
  { clave: 'cuenta_ventas_default', codigo: '41100' }, // Ventas
  { clave: 'cuenta_creditos_clientes', codigo: '11301' }, // Deudores por Ventas (codigo real, no 1.1.03)
];

for (const { clave, codigo } of fixes) {
  const pc = await c.execute('SELECT id, nombre FROM plan_cuentas WHERE codigo=? AND activo=1', [codigo]);
  if (!pc.rows.length) {
    console.log('\nSKIP (no encontrado):', clave, codigo);
    continue;
  }
  await c.execute('INSERT OR REPLACE INTO parametros (clave, valor) VALUES (?, ?)', [clave, codigo]);
  console.log('\nActualizado:', clave, '=', codigo, '(', String(pc.rows[0][1]).slice(0,30), ')');
}

// Ver final de los parametros de cuentas
const all = await c.execute("SELECT clave, valor FROM parametros WHERE clave LIKE 'cuenta_%' ORDER BY clave");
console.log('\n=== PARAMETROS FINALES ===');
all.rows.forEach(r => console.log(String(r[0]).padEnd(35), String(r[1])));
