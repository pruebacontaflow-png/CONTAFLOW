// Utilidades de la etapa 10 (sincronización con el paquete 2024-2026). Ejecutar desde la raíz del proyecto.
// Por defecto SIMULA; con --aplicar escribe en la base. El paquete se abre solo para leer.
import { createRequire } from "module";
import path from "path";
export * from "./paquete.mjs";
import { PAQUETE } from "./paquete.mjs";
export const require = createRequire(import.meta.url);
export const APLICAR = process.argv.includes("--aplicar");
const jiti = require("jiti")(import.meta.url, { alias: { "@": path.resolve("src") }, interopDefault: true });
/** Carga un módulo de src/lib (la misma lógica que usa la app). */
export const lib = nombre => jiti(path.resolve(`src/lib/${nombre}.ts`));
export const db = lib("db").default ?? lib("db").db;
export const txt = v => String(v ?? "").trim();
export const norm = v => txt(v).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase()
  .replace(/\./g, "").replace(/[^A-Z0-9]+/g, " ")
  .replace(/\b(S R L|SRL|S A S|SAS|S A|SA|SOCIEDAD ANONIMA)\b/g, "").replace(/\s+/g, " ").trim();
export const cuitFmt = d => (d.length === 11 ? `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}` : d);
export const pesos = n => Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const COD_TIPO = { 1: "Factura A", 6: "Factura B", 11: "Factura C", 2: "Nota de Débito A", 3: "Nota de Crédito A", 8: "Nota de Crédito B", 13: "Nota de Crédito C", 15: "Recibo C", 63: "Liquidación A" };
/** "1 - Factura A" → "Factura A"; "Invoice" → "Invoice (exterior)". */
export function tipoPaq(t) {
  const s = txt(t); const m = s.match(/^(\d+) - /);
  if (m) return COD_TIPO[Number(m[1])] ?? s.replace(/^\d+ - /, "");
  if (/^Invoice/i.test(s)) return "Invoice (exterior)";
  return s;
}
export const esNC = t => /^Nota de Cr/.test(t);
/** "00003-00000086" / "00001A00000356" → [pv, numero] como texto (5 y 8 dígitos). */
export function pvNum(s) {
  const m = txt(s).match(/^(\d{5})-?[ABC]?(\d{8})$/);
  return m ? [m[1], m[2]] : [null, null];
}
import fs from "fs";
/** Copia un PDF del paquete a facturas-pdf/paquete/... (solo lectura del origen). Devuelve la ruta relativa de ContaFlow o "" si no existe. */
export function copiarPdf(rel) {
  const r = txt(rel); if (!r) return "";
  const origen = PAQUETE + r.replace(/^\/+/, "");
  const dest = "facturas-pdf/paquete/" + r.replace(/^PDF\//, "");
  if (!fs.existsSync(origen)) return null;
  if (APLICAR && !fs.existsSync(dest)) { fs.mkdirSync(dest.replace(/\/[^/]*$/, ""), { recursive: true }); fs.copyFileSync(origen, dest); }
  return dest;
}
export const sumarDias = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
