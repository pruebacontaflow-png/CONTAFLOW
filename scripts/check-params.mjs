import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

// Ver todos los parametros
const params = await c.execute("SELECT clave, valor FROM parametros ORDER BY clave");
console.log('=== PARAMETROS ===');
params.rows.forEach(r => console.log(String(r[0]).padEnd(35), String(r[1])));

// Ver las cuentas por ID que están en los parámetros
const ids = [173, 63, 212, 52, 41, 220, 221];
console.log('\n=== CUENTAS POR ID ===');
for (const id of ids) {
  const r = await c.execute('SELECT id, codigo, nombre FROM plan_cuentas WHERE id=?', [id]);
  if (r.rows.length) {
    console.log(id, String(r.rows[0][1]).padEnd(12), String(r.rows[0][2]).slice(0,50));
  }
}

// Ver lo que espera el código: getCuentaId usa estos nombres
const clavesEsperadas = [
  'cuenta_gastos_default', 'cuenta_iva_credito', 'cuenta_proveedores',
  'cuenta_creditos_clientes', 'cuenta_ventas_default', 'cuenta_iva_debito',
  'cuenta_banco_default', 'cuenta_retenciones_pagar'
];
console.log('\n=== CLAVES ESPERADAS POR getCuentaId ===');
for (const clave of clavesEsperadas) {
  const r = await c.execute('SELECT valor FROM parametros WHERE clave=?', [clave]);
  console.log(clave.padEnd(30), r.rows.length ? String(r.rows[0][0]) : '-- NO EXISTE --');
}
