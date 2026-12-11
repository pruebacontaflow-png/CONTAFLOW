import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

// Columnas de FE relevantes
const cols = await c.execute('PRAGMA table_info(facturas_emitidas)');
const nombres = cols.rows.map(r => r[1]);
console.log('Cols cobro/banco:', nombres.filter(n => String(n).includes('cobr') || String(n).includes('banco') || String(n).includes('pago')).join(', '));

// Estado de FE
const est = await c.execute('SELECT estado, estado_cobro, COUNT(*) FROM facturas_emitidas GROUP BY estado, estado_cobro');
console.log('\nEstados FE:');
est.rows.forEach(r => console.log(' ', r[0], '|', r[1], '->', String(r[2])));

// FE con fecha_cobro
const cc = await c.execute(`SELECT COUNT(*) FROM facturas_emitidas WHERE fecha_cobro IS NOT NULL AND fecha_cobro != ''`);
console.log('\nFE con fecha_cobro:', String(cc.rows[0][0]));

// Asientos por tipo FE
const av = await c.execute('SELECT tipo, COUNT(*) FROM asientos WHERE referencia_tipo=\'factura_emitida\' GROUP BY tipo');
console.log('Asientos FE por tipo:');
av.rows.forEach(r => console.log(' ', r[0], '->', String(r[1])));

// Extractos lineas conciliadas
const linConc = await c.execute('SELECT conciliado, referencia_tipo, COUNT(*) FROM extractos_lineas GROUP BY conciliado, referencia_tipo ORDER BY conciliado DESC');
console.log('\nLineas extracto por conciliado/ref_tipo:');
linConc.rows.forEach(r => console.log(' conciliado=' + r[0] + ' ref_tipo=' + String(r[1]) + ' n=' + String(r[2])));

// Muestra algunas FE cobradas con/sin fecha_cobro
const ej = await c.execute(`SELECT id, numero, estado, estado_cobro, fecha_cobro FROM facturas_emitidas WHERE estado IN ('cobrada','cobro_pendiente') LIMIT 5`);
console.log('\nEjemplos FE cobradas:');
ej.rows.forEach(r => console.log(' id=' + r[0], 'nro=' + r[1], 'estado=' + r[2], 'estado_cobro=' + r[3], 'fecha_cobro=' + r[4]));
