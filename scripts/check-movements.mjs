import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

// Facturas recibidas sin asiento
const fr = await c.execute(`
  SELECT COUNT(*) FROM facturas_recibidas fr
  WHERE fr.estado NOT IN ('anulada','anulada_nc','rechazada')
  AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fr.id AND a.referencia_tipo='factura_recibida')
`);
console.log('Facturas recibidas sin asiento:', String(fr.rows[0][0]));

// Facturas emitidas sin asiento
const fe = await c.execute(`
  SELECT COUNT(*) FROM facturas_emitidas fe
  WHERE fe.estado NOT IN ('anulada')
  AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fe.id AND a.referencia_tipo='factura_emitida')
`);
console.log('Facturas emitidas sin asiento:', String(fe.rows[0][0]));

// OPs sin asiento
const op = await c.execute(`
  SELECT COUNT(*) FROM ordenes_pago op
  WHERE op.estado IN ('emitida','pagada')
  AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=op.id AND a.referencia_tipo='orden_pago')
`);
console.log('OPs sin asiento:', String(op.rows[0][0]));

// Total asientos existentes
const a = await c.execute('SELECT COUNT(*) FROM asientos');
console.log('Asientos existentes:', String(a.rows[0][0]));

// Verificar parametros contables
const params = await c.execute("SELECT clave, valor FROM parametros WHERE clave LIKE 'cuenta_%' LIMIT 20");
console.log('\nParametros contables:');
params.rows.forEach(r => console.log(' ', String(r[0]), '=', String(r[1])));

// Facturas recibidas por periodo
const periodos = await c.execute(`
  SELECT substr(fecha_emision,1,7) as periodo, COUNT(*) as n
  FROM facturas_recibidas
  GROUP BY periodo
  ORDER BY periodo DESC LIMIT 10
`);
console.log('\nFacturas recibidas por periodo (ultimas 10):');
periodos.rows.forEach(r => console.log(' ', String(r[0]), ':', String(r[1])));
