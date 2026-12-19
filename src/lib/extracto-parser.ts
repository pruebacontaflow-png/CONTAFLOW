import * as XLSX from "xlsx";

// Lee extractos bancarios CSV/XLSX (todas las hojas) y devuelve las líneas normalizadas.
// Encabezados sin importar mayúsculas ni acentos: "Débito", "Crédito", "Cta. Tango", etc.

export type LineaExtracto = {
  fecha: string; descripcion: string; referencia: string;
  debito: number; credito: number; saldo: number;
  codigo_banco: string; comentario: string; comentario_ro: string; linea_negocio: string; cuenta_tango: string;
  hoja: string;
};

const norm = (s: any) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function normalizeAmount(val: any): number {
  if (val === null || val === undefined || val === "") return 0;
  if (typeof val === "number") return val;
  let s = String(val).trim().replace(/\$|\s/g, "");
  // 1.234.567,89 (AR) o 1,234,567.89 (US) o 1234567.89
  if (s.includes(",") && s.includes(".")) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

export function normalizeDate(raw: any): string {
  if (raw === null || raw === undefined || raw === "") return "";
  if (typeof raw === "number" && raw > 20000 && raw < 80000) {
    const d = XLSX.SSF.parse_date_code(raw);
    if (d) return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  const s = String(raw).trim();
  const m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return "";
}

// Busca la columna por prioridad de candidatos (no por orden de columnas)
function col(headers: string[], candidatos: string[], exactos = false): number {
  const hs = headers.map(norm);
  for (const c of candidatos) {
    const i = hs.findIndex(h => exactos ? h === c : h === c || h.startsWith(c) || h.includes(c));
    if (i >= 0) return i;
  }
  return -1;
}

function parseHoja(ws: XLSX.WorkSheet, hoja: string): LineaExtracto[] {
  const matriz: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: true });
  // La fila de encabezados es la primera que tiene "fecha" y algún importe
  const iHead = matriz.findIndex(r => r.some(c => norm(c) === "fecha" || norm(c).startsWith("fecha")) &&
    r.some(c => ["debito", "credito", "importe", "monto", "debe", "haber"].some(k => norm(c).includes(k))));
  if (iHead < 0) return [];
  const headers = matriz[iHead].map(h => String(h ?? ""));
  const iFecha = col(headers, ["fecha"]);
  const iDesc  = col(headers, ["concepto", "descripcion", "movimiento", "transaccion"]);
  const iRef   = col(headers, ["nro.cpbte", "nro cpbte", "comprobante", "nro", "referencia", "numero"]);
  const iDeb   = col(headers, ["debito", "debe", "egreso"]);
  const iCred  = col(headers, ["credito", "haber", "ingreso"]);
  const iSaldo = col(headers, ["saldo"]);
  const iImp   = col(headers, ["importe", "monto"]);
  const iCod   = col(headers, ["cod.", "cod", "codigo"], true);
  const iDet   = col(headers, ["detalle", "comentario", "observacion"]);
  const iRo    = col(headers, ["comentario ro"]);
  const iEmp   = col(headers, ["empresa", "linea de negocio", "proyecto"]);
  const iCta   = col(headers, ["cta. tango", "cta tango", "cuenta tango", "cuenta contable"]);
  const v = (r: any[], i: number) => (i >= 0 ? r[i] : "");

  const out: LineaExtracto[] = [];
  for (const r of matriz.slice(iHead + 1)) {
    const fecha = normalizeDate(v(r, iFecha));
    if (!fecha) continue;
    let debito = Math.abs(normalizeAmount(v(r, iDeb)));
    let credito = Math.abs(normalizeAmount(v(r, iCred)));
    if (iDeb < 0 && iCred < 0 && iImp >= 0) {
      const x = normalizeAmount(v(r, iImp));
      if (x < 0) debito = -x; else credito = x;
    }
    if (!debito && !credito) continue;
    out.push({
      fecha, descripcion: String(v(r, iDesc) ?? "").trim(), referencia: String(v(r, iRef) ?? "").trim(),
      debito, credito, saldo: iSaldo >= 0 ? normalizeAmount(v(r, iSaldo)) : 0,
      codigo_banco: String(v(r, iCod) ?? "").trim(), comentario: String(v(r, iDet) ?? "").trim(), comentario_ro: String(v(r, iRo) ?? "").trim(),
      linea_negocio: String(v(r, iEmp) ?? "").trim(), cuenta_tango: String(v(r, iCta) ?? "").trim(),
      hoja,
    });
  }
  return out;
}

export function parseExtracto(buf: Buffer): { lineas: LineaExtracto[]; hojas: { hoja: string; lineas: number }[] } {
  // XLSX (zip "PK") y XLS (OLE) se leen como binario. Un CSV se lee como texto: en modo buffer SheetJS lo decodifica
  // como Windows-1252 y "Débito" queda "DÃ©bito", con lo que no se reconoce el encabezado.
  const esBinario = (buf[0] === 0x50 && buf[1] === 0x4b) || (buf[0] === 0xd0 && buf[1] === 0xcf);
  let wb: XLSX.WorkBook;
  if (esBinario) {
    wb = XLSX.read(buf, { type: "buffer", cellDates: false });
  } else {
    let texto: string;
    try { texto = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
    catch { texto = new TextDecoder("latin1").decode(buf); }
    // raw: sin inferir tipos. Si no, "01/07/2026" se lee como 6/1/2026 (EE.UU.) y "38879292,13" como 3.887.929.213.
    // normalizeDate y normalizeAmount ya entienden el formato argentino.
    wb = XLSX.read(texto.replace(/^﻿/, ""), { type: "string", raw: true, cellDates: false });
  }
  const lineas: LineaExtracto[] = [];
  const hojas: { hoja: string; lineas: number }[] = [];
  for (const name of wb.SheetNames) {
    const ls = parseHoja(wb.Sheets[name], name);
    if (ls.length) { lineas.push(...ls); hojas.push({ hoja: name, lineas: ls.length }); }
  }
  return { lineas, hojas };
}
