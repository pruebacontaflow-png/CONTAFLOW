// Backup consistente de contaflow.db con la app corriendo (VACUUM INTO). Uso: node scripts/backup-rapido.mjs [etiqueta]
import { createClient } from '@libsql/client';
import path from 'path';
const dbPath = path.resolve('contaflow.db').replace(/\\/g, '/');
const c = createClient({ url: `file:///${dbPath}` });
const etiqueta = (process.argv[2] || 'manual').replace(/[^a-zA-Z0-9_-]/g, '');
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const destino = path.resolve('backups', `contaflow-${etiqueta}-${stamp}.db`).replace(/\\/g, '/');
await c.execute(`VACUUM INTO '${destino}'`);
const chk = await c.execute('PRAGMA integrity_check');
console.log('backup:', destino, '| integridad:', chk.rows[0][0]);
