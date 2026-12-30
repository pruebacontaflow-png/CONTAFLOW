// Backup consistente de contaflow.db (empresa 1) y de la base de cada empresa nueva (datos/empresas/eN/contaflow.db) con la app corriendo (VACUUM INTO).
// Uso: node scripts/backup-rapido.mjs [etiqueta]. Las empresas nuevas quedan en backups/contaflow-eN-<etiqueta>-<fecha>.db
import { createClient } from '@libsql/client';
import path from 'path';
import fs from 'fs';
const dbPath = path.resolve('contaflow.db').replace(/\\/g, '/');
const c = createClient({ url: `file:///${dbPath}` });
const etiqueta = (process.argv[2] || 'manual').replace(/[^a-zA-Z0-9_-]/g, '');
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const destino = path.resolve('backups', `contaflow-${etiqueta}-${stamp}.db`).replace(/\\/g, '/');
await c.execute(`VACUUM INTO '${destino}'`);
const chk = await c.execute('PRAGMA integrity_check');
console.log('backup:', destino, '| integridad:', chk.rows[0][0]);
// Empresas nuevas (multiempresa): una base por empresa
const dirEmp = path.resolve('datos', 'empresas');
if (fs.existsSync(dirEmp)) {
  for (const d of fs.readdirSync(dirEmp)) {
    const m = d.match(/^e(\d+)$/); const f = path.join(dirEmp, d, 'contaflow.db');
    if (!m || !fs.existsSync(f)) continue;
    const ce = createClient({ url: `file:///${path.resolve(f).replace(/\\/g, '/')}` });
    const dest = path.resolve('backups', `contaflow-e${m[1]}-${etiqueta}-${stamp}.db`).replace(/\\/g, '/');
    await ce.execute(`VACUUM INTO '${dest}'`);
    console.log('backup empresa', m[1] + ':', dest, '| integridad:', (await ce.execute('PRAGMA integrity_check')).rows[0][0]);
  }
}
