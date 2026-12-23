// Lector de solo lectura del paquete de importación 2024-2026 (no modifica nada de esa carpeta).
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const XLSX = require("xlsx");
export const PAQUETE = "C:/Users/rocio/Downloads/IT CLICK - Importacion ContaFlow/IT CLICK ContaFlow 2024-2026/";
const cache = new Map();
/** Serie de Excel → "AAAA-MM-DD" (null si vacío / no numérico). */
export function iso(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "string") { const m = v.match(/^(\d{4}-\d{2}-\d{2})/); if (m) return m[1]; const d = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return d ? `${d[3]}-${d[2].padStart(2,"0")}-${d[1].padStart(2,"0")}` : null; }
  if (typeof v !== "number") return null;
  return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
}
export function hoja(archivo, nombre) {
  const k = archivo + "|" + nombre;
  if (cache.has(k)) return cache.get(k);
  const wb = XLSX.readFile(PAQUETE + archivo);
  const ws = wb.Sheets[nombre];
  if (!ws) throw new Error("No existe la hoja " + nombre + " en " + archivo);
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
  const cols = rows[0];
  const out = rows.slice(1).filter(r => r.some(x => x !== null && x !== "")).map(r => Object.fromEntries(cols.map((c, i) => [c, r[i] ?? null])));
  cache.set(k, out);
  return out;
}
export const cuitSolo = s => String(s ?? "").replace(/\D/g, "");
export const redondear = n => Math.round((Number(n) || 0) * 100) / 100;
