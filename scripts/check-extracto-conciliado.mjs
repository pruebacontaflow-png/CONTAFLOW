import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

const sinRef = await c.execute(`SELECT COUNT(*) FROM extractos_lineas WHERE conciliado=1 AND (referencia_tipo IS NULL OR referencia_tipo='')`);
console.log('Lineas conciliadas sin referencia:', String(sinRef.rows[0][0]));

const ej = await c.execute(`SELECT descripcion, credito, debito FROM extractos_lineas WHERE conciliado=1 AND (referencia_tipo IS NULL OR referencia_tipo='') LIMIT 5`);
console.log('Ejemplos:');
ej.rows.forEach(x => console.log(' ', String(x[0]).slice(0, 60), 'cred=' + x[1], 'deb=' + x[2]));
