import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });
const conCAE = await c.execute(`SELECT COUNT(*) FROM facturas_emitidas WHERE cae != '' AND cae IS NOT NULL AND estado != 'anulada'`);
const sinCAE = await c.execute(`SELECT COUNT(*) FROM facturas_emitidas WHERE (cae = '' OR cae IS NULL) AND estado != 'anulada'`);
const total = await c.execute(`SELECT COUNT(*) FROM facturas_emitidas WHERE estado != 'anulada'`);
console.log('FE con CAE:', String(conCAE.rows[0][0]));
console.log('FE sin CAE:', String(sinCAE.rows[0][0]));
console.log('FE total activas:', String(total.rows[0][0]));
const frConCAE = await c.execute(`SELECT COUNT(*) FROM facturas_recibidas WHERE cae != '' AND cae IS NOT NULL AND estado NOT IN ('anulada','anulada_nc','rechazada')`);
const frSinCAE = await c.execute(`SELECT COUNT(*) FROM facturas_recibidas WHERE (cae = '' OR cae IS NULL) AND estado NOT IN ('anulada','anulada_nc','rechazada')`);
console.log('FR con CAE:', String(frConCAE.rows[0][0]));
console.log('FR sin CAE:', String(frSinCAE.rows[0][0]));
// Muestra algunos con CAE para verificar
const ej = await c.execute(`SELECT tipo_comprobante, numero, cae, fecha_emision FROM facturas_emitidas WHERE cae != '' AND cae IS NOT NULL LIMIT 3`);
console.log('\nEjemplos FE con CAE:');
ej.rows.forEach(r => console.log(' ', r[0], r[1], 'CAE:', String(r[2]).slice(0,10)+'...', 'fecha:', r[3]));
