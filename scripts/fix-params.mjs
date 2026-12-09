import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

// Ver cuentas de gastos reales (plan Tango: 6.x = gastos, 5.x = costos)
const gastos = await c.execute(`
  SELECT codigo, nombre FROM plan_cuentas
  WHERE imputable=1 AND activo=1 AND (codigo LIKE '6.%' OR codigo LIKE '5.%')
  ORDER BY codigo LIMIT 15
`);
console.log('Cuentas Gastos (5.x/6.x):');
gastos.rows.forEach(r => console.log(' ', String(r[0]).padEnd(10), String(r[1]).slice(0,50)));

// Ver cuentas de ventas (4.x = resultados ingresos)
const ventas = await c.execute(`
  SELECT codigo, nombre FROM plan_cuentas
  WHERE imputable=1 AND activo=1 AND codigo LIKE '4.1%'
  ORDER BY codigo LIMIT 15
`);
console.log('\nCuentas Ingresos (4.1.x):');
ventas.rows.forEach(r => console.log(' ', String(r[0]).padEnd(10), String(r[1]).slice(0,50)));

// Ver cuentas 4.x que tengan ventas o ingresos en el nombre
const ventas2 = await c.execute(`
  SELECT codigo, nombre FROM plan_cuentas
  WHERE imputable=1 AND activo=1 AND (nombre LIKE '%Venta%' OR nombre LIKE '%venta%' OR nombre LIKE '%Ingreso%' OR nombre LIKE '%ingreso%' OR nombre LIKE '%Cobro%')
  ORDER BY codigo LIMIT 15
`);
console.log('\nCuentas con nombre Ventas/Ingresos:');
ventas2.rows.forEach(r => console.log(' ', String(r[0]).padEnd(10), String(r[1]).slice(0,50)));

// Parametro cuenta_creditos_clientes tiene valor 1.1.03 pero el codigo real es 11301
// Necesito chequearlo
const cc = await c.execute("SELECT id, codigo, nombre FROM plan_cuentas WHERE codigo='1.1.03' OR codigo='11301'");
console.log('\nBusqueda 1.1.03 / 11301:');
cc.rows.forEach(r => console.log(' id=', String(r[0]), 'codigo=', String(r[1]), String(r[2]).slice(0,30)));
