// Texto de los PDF del origen (pdftotext), con caché fuera del proyecto y fuera del origen.
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { ORIGEN, listar } from './comun.mjs';
export const CACHE = path.join(os.tmpdir(), 'contaflow-etapa9-texto');
const clave = rel => path.join(CACHE, crypto.createHash('sha1').update(rel).digest('hex') + '.txt');
export const texto = rel => { try { return fs.readFileSync(clave(rel), 'utf8'); } catch { return ''; } };
export async function extraer(rels, paralelo = 8) {
  fs.mkdirSync(CACHE, { recursive: true });
  const cola = rels.filter(r => !fs.existsSync(clave(r)));
  const uno = rel => new Promise(res => execFile('pdftotext', ['-layout', '-enc', 'UTF-8', path.join(ORIGEN, rel), clave(rel)], { timeout: 30000 }, () => res()));
  await Promise.all(Array.from({ length: paralelo }, async () => { while (cola.length) await uno(cola.pop()); }));
}
if (process.argv[1]?.endsWith('texto.mjs')) {
  const todos = listar('.').map(r => r.replace(/^\.\//, '')).filter(r => /\.pdf$/i.test(r));
  await extraer(todos);
  const vacios = todos.filter(r => texto(r).replace(/\s/g, '').length < 40);
  console.log('PDF', todos.length, 'sin texto (escaneados)', vacios.length);
  const por = {}; vacios.forEach(r => { const k = r.split('/')[0]; por[k] = (por[k] || 0) + 1; }); console.log(por);
}
