// Bloque 2: vincula los PDF de proveedores a su factura recibida por CUIT + tipo + punto de venta + número.
//   node scripts/etapa9/2-pdf-proveedores.mjs            (solo informe)
//   node scripts/etapa9/2-pdf-proveedores.mjs --aplicar
import fs from 'fs';
import path from 'path';
import { ORIGEN, APLICAR, db, listar, norm, soloDigitos, pesos } from './comun.mjs';
import { texto, extraer } from './texto.mjs';

const ITCLICK = '30714759724';
const DIR = '01. Facturas de Proveedores - 2026';
const archivos = listar(DIR).filter(r => !/(^|\/)(desktop\.ini|thumbs\.db)$/i.test(r));
await extraer(archivos.filter(r => /\.pdf$/i.test(r)));

const facturas = (await db.all(`SELECT f.id, f.proveedor_id, f.tipo_comprobante tipo, f.punto_venta pv, f.numero, f.fecha_emision, f.importe_total total, f.pdf_path, p.cuit, p.razon_social, p.nombre_en_cxp
  FROM facturas_recibidas f LEFT JOIN proveedores p ON p.id=f.proveedor_id`)).map(f => ({
  ...f, cuitD: soloDigitos(f.cuit), pvN: Number(soloDigitos(f.pv)), numN: Number(soloDigitos(f.numero)),
}));
const proveedores = await db.all(`SELECT id, cuit, razon_social, nombre_en_cxp, nombre_fantasia FROM proveedores`).catch(() => db.all(`SELECT id, cuit, razon_social, nombre_en_cxp FROM proveedores`));

const porNumero = new Map();
for (const f of facturas) { const k = `${f.pvN}|${f.numN}`; (porNumero.get(k) || porNumero.set(k, []).get(k)).push(f); }

const COD = { 1: 'Factura A', 2: 'Nota de Débito A', 3: 'Nota de Crédito A', 6: 'Factura B', 11: 'Factura C', 12: 'Nota de Débito C', 13: 'Nota de Crédito C' };
const clase = t => /cr[eé]dito/i.test(t) ? 'NC' : /d[eé]bito/i.test(t) ? 'ND' : 'F';

/** CUIT, punto de venta, número y tipo que aparecen en el nombre y en el texto del archivo. */
export function datos(rel) {
  const nombre = path.basename(rel);
  const t = /\.pdf$/i.test(rel) ? texto(rel) : '';
  const cuits = new Set();
  for (const m of `${nombre}\n${t}`.matchAll(/(?<!\d)(20|23|24|27|30|33|34)[- ]?(\d{8})[- ]?(\d)(?!\d)/g)) cuits.add(m[1] + m[2] + m[3]);
  const receptorIT = cuits.has(ITCLICK);
  cuits.delete(ITCLICK);
  const nums = new Map();
  const add = (pv, n, origen) => { if (Number(pv) > 0 && Number(pv) < 100000 && Number(n) > 0) nums.set(`${Number(pv)}|${Number(n)}`, origen); };
  let cod = null;
  const arca = nombre.match(/(\d{11})_(\d{2,3})_(\d{4,5})_(\d{8})/);
  if (arca) { cod = Number(arca[2]); add(arca[3], arca[4], 'nombre'); }
  for (const m of nombre.matchAll(/(?<!\d)(\d{4,5})[-_ ]{1,3}(\d{6,10})(?!\d)/g)) add(m[1], m[2], 'nombre');
  for (const m of nombre.matchAll(/(?<!\d)(\d{4})(\d{8})(?!\d)/g)) add(m[1], m[2], 'nombre');
  for (const m of t.matchAll(/Punto de Venta:?\s*(\d{1,5})\s+Comp\.?\s*Nro:?\s*(\d{1,8})/gi)) add(m[1], m[2], 'texto');
  for (const m of t.matchAll(/(?<!\d)(\d{4,5})\s*-\s*(\d{8})(?!\d)/g)) add(m[1], m[2], 'texto');
  for (const m of t.matchAll(/(?<!\d)(0\d{3})(\d{8})(?!\d)/g)) add(m[1], m[2], 'texto');
  for (const m of nombre.matchAll(/(?<![A-Za-z0-9])[ABC](\d{2})(\d{8})(?!\d)/g)) add(m[1], m[2], 'nombre');
  for (const m of nombre.matchAll(/(?<!\d)(\d{5})(\d{8})(?!\d)/g)) add(m[1], m[2], 'nombre');
  if (!cod) { const c = t.match(/C[OÓ]D\.?\s*:?\s*(0{0,2}(?:1|2|3|6|11|12|13))(?!\d)/i); if (c) cod = Number(c[1]); }
  return { nombre, t, cuits, receptorIT, nums, cod };
}

const carpetaDe = rel => rel.split('/')[1];
const info = new Map(archivos.map(r => [r, datos(r)]));
const res = new Map(); // archivo → {factura, metodo} o {motivo}
const claseOk = (f, d) => !d.cod || !COD[d.cod] || clase(COD[d.cod]) === clase(f.tipo);

// Paso 0: imágenes y escaneados sin texto, verificados a ojo (carpeta, parte del nombre, número, importe)
for (const [carpeta, parte, numero, total] of [['DALCEGGIO', 'factura.png', 1, 1691200], ['MOLLO', 'febrero 2026', 26, 919333.24], ['LIPINA', 'Ambros', 608, 210000]]) {
  const rel = archivos.find(r => carpetaDe(r).startsWith(carpeta) && r.includes(parte));
  const c = facturas.filter(f => f.numN === numero && Math.abs(Number(f.total) - total) < 0.01 && norm(f.razon_social).startsWith(carpeta));
  if (rel && c.length === 1) res.set(rel, { factura: c[0], metodo: 'verificado a ojo' });
}
// Paso 1: CUIT del emisor + punto de venta + número
const provDeCarpeta = new Map();
for (const [rel, d] of info) {
  const c = new Map();
  for (const k of d.nums.keys()) for (const f of porNumero.get(k) || []) if (d.cuits.has(f.cuitD) && claseOk(f, d)) c.set(f.id, f);
  if (c.size === 1) {
    const f = [...c.values()][0];
    res.set(rel, { factura: f, metodo: 'CUIT + número' });
    (provDeCarpeta.get(carpetaDe(rel)) || provDeCarpeta.set(carpetaDe(rel), new Set()).get(carpetaDe(rel))).add(f.proveedor_id);
  } else if (c.size > 1) res.set(rel, { motivo: `${c.size} facturas cargadas con ese CUIT y número` });
}
// Paso 1b: el punto de venta cargado difiere del comprobante; se exige CUIT, número e importe, y queda anotado
const conImporte = (t, n) => { const [e, d] = Math.abs(Number(n)).toFixed(2).split('.'); const m = e.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return [`${m},${d}`, `${e},${d}`, `${e}.${d}`, `${m.replace(/\./g, ',')}.${d}`].some(x => t.includes(x)); };
const pvDistinto = [];
for (const [rel, d] of info) {
  if (res.has(rel)) continue;
  const c = new Map();
  for (const k of d.nums.keys()) { const n = Number(k.split('|')[1]); for (const f of facturas) if (f.numN === n && d.cuits.has(f.cuitD) && claseOk(f, d) && conImporte(d.t, f.total)) c.set(f.id, { f, pv: Number(k.split('|')[0]) }); }
  if (c.size === 1) {
    const { f, pv } = [...c.values()][0];
    res.set(rel, { factura: f, metodo: 'CUIT + número + importe (punto de venta distinto)' });
    pvDistinto.push({ proveedor: f.razon_social, cargado: `${f.pv}-${f.numero}`, pvComprobante: pv });
    (provDeCarpeta.get(carpetaDe(rel)) || provDeCarpeta.set(carpetaDe(rel), new Set()).get(carpetaDe(rel))).add(f.proveedor_id);
  }
}
// Paso 1c: comprobantes sin CUIT del emisor en el texto: número e importe exactos, únicos en todo ContaFlow
for (const [rel, d] of info) {
  if (res.has(rel) || d.cuits.size || !d.t) continue;
  const c = new Map();
  for (const k of d.nums.keys()) { const n = Number(k.split('|')[1]); if (n < 1000) continue; for (const f of facturas) if (f.numN === n && claseOk(f, d) && conImporte(d.t, f.total)) c.set(f.id, f); }
  if (c.size === 1) res.set(rel, { factura: [...c.values()][0], metodo: 'número + importe' });
}
// Paso 2: carpeta del proveedor + número, solo si el resultado es único
for (const [rel, d] of info) {
  if (res.has(rel)) continue;
  const carpeta = carpetaDe(rel);
  let provs = provDeCarpeta.get(carpeta);
  if (!provs) {
    const n = norm(carpeta).split(' ').filter(w => w.length > 2);
    provs = new Set(proveedores.filter(p => [p.razon_social, p.nombre_en_cxp, p.nombre_fantasia].some(x => {
      if (norm(x).replace(/ /g, '') === norm(carpeta).replace(/ /g, '')) return true;
      const palabras = norm(x).split(' ');
      return n.length && n.every(w => palabras.some(p => p === w || p === `${w}S`));
    })).map(p => p.id));
  }
  const c = new Map();
  for (const k of d.nums.keys()) for (const f of porNumero.get(k) || []) if (provs.has(f.proveedor_id) && claseOk(f, d)) c.set(f.id, f);
  // Si el CUIT del comprobante es de otro proveedor, la carpeta no alcanza
  if (c.size === 1) {
    const f = [...c.values()][0];
    const otroCuit = d.cuits.size && f.cuitD && !d.cuits.has(f.cuitD) && proveedores.some(p => p.id !== f.proveedor_id && d.cuits.has(soloDigitos(p.cuit)));
    if (!otroCuit) { res.set(rel, { factura: f, metodo: 'carpeta + número' }); continue; }
    res.set(rel, { motivo: 'el CUIT del comprobante es de otro proveedor' }); continue;
  }
  const esComprobante = /FACTURA|NOTA DE (CR|D)|COD\.?\s*0?1|INVOICE/i.test(d.t) || d.nums.size > 0;
  res.set(rel, { motivo: !d.t && /\.pdf$/i.test(rel) ? 'PDF escaneado sin texto' : !/\.(pdf|jpe?g|png)$/i.test(rel) ? 'no es PDF ni imagen'
    : c.size > 1 ? 'más de una factura posible' : !esComprobante ? 'no parece un comprobante' : 'sin factura en ContaFlow' });
}

// Un PDF por factura: el resto queda como duplicado
const porFactura = new Map();
for (const [rel, r] of res) if (r.factura) (porFactura.get(r.factura.id) || porFactura.set(r.factura.id, []).get(r.factura.id)).push(rel);
const limpio = s => s.replace(/[;#%?*:"<>|]+/g, ' ').replace(/\.{2,}/g, '.').replace(/\s+/g, ' ').trim();

let vinculadas = 0, ya = 0, v2025 = 0;
const porMetodo = {};
for (const [id, rels] of porFactura) {
  const f = res.get(rels[0]).factura;
  porMetodo[res.get(rels[0]).metodo] = (porMetodo[res.get(rels[0]).metodo] || 0) + 1;
  if (f.pdf_path && fs.existsSync(f.pdf_path)) { ya++; continue; }
  // Entre varios archivos de la misma factura, el que tiene el nombre de ARCA
  const rel = rels.sort((a, b) => Number(/\d{11}_\d{2,3}_/.test(b)) - Number(/\d{11}_\d{2,3}_/.test(a)))[0];
  const destino = `facturas-pdf/2026/${limpio(f.razon_social || carpetaDe(rel)).replace(/\./g, '').trim()}/${limpio(path.basename(rel))}`;
  if (APLICAR) {
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.copyFileSync(path.join(ORIGEN, rel), destino);
    await db.run(`UPDATE facturas_recibidas SET pdf_path=? WHERE id=?`, [destino, id]);
  }
  vinculadas++;
  if (String(f.fecha_emision) < '2026-01-01') v2025++;
}

const sinFactura = [...res].filter(([, r]) => r.motivo).map(([rel, r]) => {
  const d = info.get(rel);
  return { archivo: rel.slice(DIR.length + 1), motivo: r.motivo, cuit: [...d.cuits][0] || '', numero: [...d.nums.keys()][0]?.replace('|', '-') || '', itclick: d.receptorIT };
});
const sinPdf = facturas.filter(f => String(f.fecha_emision) >= '2026-01-01' && !porFactura.has(f.id) && !(f.pdf_path && fs.existsSync(f.pdf_path)));
const duplicados = [...porFactura.values()].filter(v => v.length > 1);

const motivos = {}; sinFactura.forEach(x => motivos[x.motivo] = (motivos[x.motivo] || 0) + 1);
console.log({ archivos: archivos.length, facturasVinculadas: porFactura.size, deEllas2025: v2025, nuevas: vinculadas, yaTenian: ya, porMetodo, archivosDuplicados: duplicados.reduce((s, v) => s + v.length - 1, 0), sinVincular: sinFactura.length, motivos, facturas2026SinPdf: sinPdf.length, aplicado: APLICAR });
fs.mkdirSync('datos/2026', { recursive: true });
fs.writeFileSync('datos/2026/bloque2.json', JSON.stringify({ sinFactura, sinPdf: sinPdf.map(f => ({ id: f.id, proveedor: f.razon_social, tipo: f.tipo, numero: `${f.pv}-${f.numero}`, fecha: f.fecha_emision, total: f.total })), duplicados, pvDistinto, enlaces: [...res].filter(([, r]) => r.factura).map(([rel, r]) => ({ archivo: rel.slice(DIR.length + 1), proveedor: r.factura.razon_social, numero: r.factura.numero, metodo: r.metodo })), vinculadas: porFactura.size, porMetodo }, null, 1));
