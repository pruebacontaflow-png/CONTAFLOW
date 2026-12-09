import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });
const r = await c.execute('SELECT id, numero, tipo_comprobante, fecha_emision, importe_neto, importe_iva, importe_total, proveedor_id, estado FROM facturas_recibidas WHERE id=561');
r.rows.forEach(row => {
  console.log('id:', String(row[0]));
  console.log('nro:', String(row[1]));
  console.log('tipo:', String(row[2]));
  console.log('fecha:', String(row[3]));
  console.log('neto:', String(row[4]));
  console.log('iva:', String(row[5]));
  console.log('total:', String(row[6]));
  console.log('neto+iva:', (Number(row[4]) + Number(row[5])).toFixed(2));
  console.log('diff neto+iva vs total:', (Number(row[6]) - Number(row[4]) - Number(row[5])).toFixed(2));
});
