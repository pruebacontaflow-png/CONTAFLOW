// Utilidades compartidas de la carga 2026. Ejecutar siempre desde la raíz del proyecto.
import { createRequire } from 'module';
import path from 'path';
import { createClient } from '@libsql/client';

const require = createRequire(import.meta.url);
export const XLSX = require('xlsx');
export const db = createClient({ url: 'file:contaflow.db' });
export const APLICAR = process.argv.includes('--aplicar');

/** Las mismas funciones de asientos que usa la app (se cargan desde src). */
export function libAsientos() {
  const jiti = require('jiti')(import.meta.url, { alias: { '@': path.resolve('src') }, interopDefault: true });
  return jiti(path.resolve('src/lib/asientos-auto.ts'));
}

export const EXCEL_CXP = 'datos/2026/CxP_CxC_2026.xlsx';
export const EXCEL_CUENTAS = 'datos/2026/Cuentas contables proveedores sin cuenta - ContaFlow.xlsx';
export const CUENTAS_PASIVO = ['21112', '21701']; // las define la contadora

export function hoja(archivo, nombre) {
  const wb = XLSX.readFile(archivo, { cellDates: true });
  return XLSX.utils.sheet_to_json(wb.Sheets[nombre], { header: 1, defval: '', blankrows: false });
}
export const txt = v => String(v ?? '').trim();
export const soloDigitos = v => txt(v).replace(/\D/g, '');
export const cuitFmt = d => `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;
export const norm = v => txt(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
  .replace(/\./g, '').replace(/[^A-Z0-9]+/g, ' ')
  .replace(/\b(S R L|SRL|S A S|SAS|S A|SA|SOCIEDAD ANONIMA)\b/g, '').replace(/\s+/g, ' ').trim();
/** Fecha de Excel o texto dd/mm/aaaa → AAAA-MM-DD ('' si no es una fecha). */
export function fecha(v) {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const m = txt(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}
const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
/** Columna Periodo: texto tal cual; si Excel la convirtió en fecha, el nombre del mes (con año si no es 2025/2026). */
export function periodo(v) {
  if (!(v instanceof Date)) return txt(v);
  const [y, m] = v.toISOString().slice(0, 7).split('-').map(Number);
  return MESES[m - 1] + (y === 2025 || y === 2026 ? '' : ` ${y}`);
}
export const pesos = n => Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
