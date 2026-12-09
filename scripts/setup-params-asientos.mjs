/**
 * Setup: agrega los parametros de cuentas contables que usa getCuentaId()
 * en asientos-auto.ts, mapeando a partir de los IDs ya almacenados.
 * Solo inserta si no existen; no sobreescribe los existentes.
 */
import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

// IDs ya cargados → obtener sus codigos
const ids = {
  proveedores:   173,
  iva_credito:   63,
  iva_debito:    212,
  clientes:      52,
  banco:         41,
  ret_ganancias: 220,
  ret_iibb:      221,
};

const cuentas = {};
for (const [key, id] of Object.entries(ids)) {
  const r = await c.execute('SELECT codigo, nombre FROM plan_cuentas WHERE id=?', [id]);
  if (r.rows.length) {
    cuentas[key] = { codigo: String(r.rows[0][0]), nombre: String(r.rows[0][1]) };
    console.log(key, '→', cuentas[key].codigo, cuentas[key].nombre);
  }
}

// Buscar cuentas de gastos y ventas (si no hay parámetro, buscamos cuentas imputables)
const gastos = await c.execute(`
  SELECT codigo, nombre FROM plan_cuentas
  WHERE imputable=1 AND activo=1 AND (codigo LIKE '5.%' OR nombre LIKE '%Gasto%' OR nombre LIKE '%gasto%')
  ORDER BY codigo LIMIT 5
`);
console.log('\nCuentas de gastos disponibles:');
gastos.rows.forEach(r => console.log(' ', String(r[0]).padEnd(10), String(r[1]).slice(0,50)));

const ventas = await c.execute(`
  SELECT codigo, nombre FROM plan_cuentas
  WHERE imputable=1 AND activo=1 AND (codigo LIKE '4.%' OR nombre LIKE '%Venta%' OR nombre LIKE '%venta%' OR nombre LIKE '%Ingreso%')
  ORDER BY codigo LIMIT 5
`);
console.log('\nCuentas de ventas disponibles:');
ventas.rows.forEach(r => console.log(' ', String(r[0]).padEnd(10), String(r[1]).slice(0,50)));

// Parametros a insertar (clave → codigo de plan_cuentas)
const mapping = [
  { clave: 'cuenta_proveedores',       codigo: cuentas.proveedores?.codigo },
  { clave: 'cuenta_iva_credito',       codigo: cuentas.iva_credito?.codigo },
  { clave: 'cuenta_iva_debito',        codigo: cuentas.iva_debito?.codigo },
  { clave: 'cuenta_banco_default',     codigo: cuentas.banco?.codigo },
  { clave: 'cuenta_retenciones_pagar', codigo: cuentas.ret_ganancias?.codigo },
];

// Para gastos y ventas: usar la primera cuenta imputable que encontremos
const gastoDefault = gastos.rows.length ? String(gastos.rows[0][0]) : null;
const ventaDefault = ventas.rows.length ? String(ventas.rows[0][0]) : null;
if (gastoDefault) mapping.push({ clave: 'cuenta_gastos_default', codigo: gastoDefault });
if (ventaDefault) mapping.push({ clave: 'cuenta_ventas_default', codigo: ventaDefault });

// La cuenta de creditos_clientes ya existe con valor 1.1.03 — verificar que el codigo coincide
const cc = await c.execute("SELECT codigo FROM plan_cuentas WHERE id=?", [52]);
const ccCodigo = cc.rows.length ? String(cc.rows[0][0]) : null;
console.log('\ncuenta_creditos_clientes esperado vs DB:', '1.1.03', '/', ccCodigo);

console.log('\nParametros a insertar/confirmar:');
for (const { clave, codigo } of mapping) {
  if (!codigo) { console.log(' SKIP (sin codigo):', clave); continue; }

  // Verificar que el codigo existe en plan_cuentas
  const pc = await c.execute('SELECT id, nombre FROM plan_cuentas WHERE codigo=? AND activo=1', [codigo]);
  if (!pc.rows.length) {
    console.log(' SKIP (codigo no encontrado):', clave, codigo);
    continue;
  }

  const existing = await c.execute('SELECT valor FROM parametros WHERE clave=?', [clave]);
  if (existing.rows.length) {
    console.log(' YA EXISTE:', clave, '=', String(existing.rows[0][0]));
  } else {
    await c.execute('INSERT INTO parametros (clave, valor) VALUES (?, ?)', [clave, codigo]);
    console.log(' INSERTADO:', clave, '=', codigo, '(', String(pc.rows[0][1]).slice(0,30), ')');
  }
}

console.log('\nDone. Los parametros de cuentas estan configurados.');
