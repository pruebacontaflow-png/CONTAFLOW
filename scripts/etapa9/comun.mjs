// Utilidades de la etapa 9 (carga 2026). Ejecutar desde la raíz del proyecto.
// La carpeta de origen se abre SOLO para leer.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

export const require = createRequire(import.meta.url);
export const XLSX = require('xlsx');
export const ORIGEN = process.env.ORIGEN_2026 || 'C:/Users/rocio/Downloads/AÑO 2026/00. Año 2026';
export const APLICAR = process.argv.includes('--aplicar');

const jiti = require('jiti')(import.meta.url, { alias: { '@': path.resolve('src') }, interopDefault: true });
/** Carga un módulo de src/lib (la misma lógica que usa la app). */
export const lib = nombre => jiti(path.resolve(`src/lib/${nombre}.ts`));
export const db = lib('db').default ?? lib('db').db;

export const txt = v => String(v ?? '').trim();
export const soloDigitos = v => txt(v).replace(/\D/g, '');
export const norm = v => txt(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
  .replace(/\./g, '').replace(/[^A-Z0-9]+/g, ' ')
  .replace(/\b(S R L|SRL|S A S|SAS|S A|SA|SOCIEDAD ANONIMA)\b/g, '').replace(/\s+/g, ' ').trim();
export const red = n => Math.round((Number(n) || 0) * 100) / 100;
export const pesos = n => red(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const leerLibro = (archivo, opts = {}) => XLSX.read(fs.readFileSync(path.join(ORIGEN, archivo)), { type: 'buffer', cellDates: false, ...opts });

/** Todos los archivos de una carpeta del origen (rutas relativas al origen). */
export function listar(dir) {
  const out = [];
  const rec = d => {
    for (const e of fs.readdirSync(path.join(ORIGEN, d), { withFileTypes: true })) {
      const r = `${d}/${e.name}`;
      if (e.isDirectory()) rec(r); else out.push(r);
    }
  };
  rec(dir);
  return out;
}
