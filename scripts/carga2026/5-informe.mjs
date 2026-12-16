// Punto 5: totales por mes de lo cargado (leído de la base) contra la suma directa del Excel. Imprime Markdown.
import { db, hoja, EXCEL_CXP, txt, fecha, pesos } from './comun.mjs';

const MESES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const mesTxt = m => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const sumar = (acc, m, neto, total) => { acc[m] ??= { n: 0, neto: 0, total: 0 }; acc[m].n++; acc[m].neto += Number(neto) || 0; acc[m].total += Number(total) || 0; };
const tot = acc => Object.values(acc).reduce((s, x) => ({ n: s.n + x.n, neto: s.neto + x.neto, total: s.total + x.total }), { n: 0, neto: 0, total: 0 });
const leerBase = async tabla => {
  const acc = {};
  for (const r of (await db.execute(`SELECT periodo_contable m, importe_neto, importe_total FROM ${tabla} WHERE origen='importacion_2026'`)).rows) sumar(acc, r.m, r.importe_neto, r.importe_total);
  return acc;
};

// Compras: todas las filas en pesos de la solapa, por mes de la fecha
const xc = {};
for (const r of hoja(EXCEL_CXP, 'CxP').slice(1)) if (txt(r[12]) === 'ARS') sumar(xc, fecha(r[0]).slice(0, 7), r[9], r[11]);
const bc = await leerBase('facturas_recibidas');
console.log(`### Compras (solapa CxP, por mes de la fecha de factura, en pesos)

| Mes | Excel: filas | Excel: neto | Excel: total | Cargadas | Neto cargado | Total cargado | Diferencia en total |
|-----|---:|---:|---:|---:|---:|---:|---:|`);
for (const m of Object.keys(xc).sort()) {
  const e = xc[m], b = bc[m] || { n: 0, neto: 0, total: 0 };
  console.log(`| ${mesTxt(m)} | ${e.n} | ${pesos(e.neto)} | ${pesos(e.total)} | ${b.n} | ${pesos(b.neto)} | ${pesos(b.total)} | ${pesos(e.total - b.total)} |`);
}
const te = tot(xc), tb = tot(bc);
console.log(`| **Total** | ${te.n} | ${pesos(te.neto)} | ${pesos(te.total)} | ${tb.n} | ${pesos(tb.neto)} | ${pesos(tb.total)} | ${pesos(te.total - tb.total)} |`);

// Ventas: columnas «de IC»
const xv = {}, sinFecha = {};
for (const r of hoja(EXCEL_CXP, 'CxC').slice(2)) {
  if (!Number(r[16])) continue;
  const f = fecha(r[4]);
  if (f && txt(r[6])) sumar(xv, f.slice(0, 7), r[14], r[16]); else sumar(sinFecha, 'sin', r[14], r[16]);
}
const bv = await leerBase('facturas_emitidas');
console.log(`
### Ventas (solapa CxC, columnas «de IC», por mes de la fecha de factura)

| Mes | Excel: filas | Excel: neto | Excel: total | Cargadas | Neto cargado | Total cargado | Diferencia en total |
|-----|---:|---:|---:|---:|---:|---:|---:|`);
for (const m of Object.keys(xv).sort()) {
  const e = xv[m], b = bv[m] || { n: 0, neto: 0, total: 0 };
  console.log(`| ${mesTxt(m)} | ${e.n} | ${pesos(e.neto)} | ${pesos(e.total)} | ${b.n} | ${pesos(b.neto)} | ${pesos(b.total)} | ${pesos(e.total - b.total)} |`);
}
const ve = tot(xv), vb = tot(bv), sf = tot(sinFecha);
console.log(`| **Total** | ${ve.n} | ${pesos(ve.neto)} | ${pesos(ve.total)} | ${vb.n} | ${pesos(vb.neto)} | ${pesos(vb.total)} | ${pesos(ve.total - vb.total)} |
| Sin número ni fecha (no cargadas) | ${sf.n} | ${pesos(sf.neto)} | ${pesos(sf.total)} | — | — | — | — |`);
