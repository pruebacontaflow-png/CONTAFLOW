// Etapa 9, bloque 4: PDF de facturas emitidas, adjuntos de Foto Multa, cobranzas contra el extracto
// y control del emisor de las facturas de La Matanza con punto de venta 00002.
// Simulación por defecto; con --aplicar escribe. Informe en datos/2026/bloque4.json.
import fs from 'fs';
import path from 'path';
import { APLICAR, ORIGEN, db, listar, leerLibro, norm, red } from './comun.mjs';
import { extraer, texto } from './texto.mjs';

const DIR = '03. Facturación y Ventas';
const IC = '30714759724';
const TIPO = { '001': 'Factura A', '002': 'Nota de Débito A', '003': 'Nota de Crédito A', '006': 'Factura B', '007': 'Nota de Débito B', '008': 'Nota de Crédito B', '019': 'Factura E' };
const dig = s => String(s || '').replace(/\D/g, '');
const cent = n => Math.round(Number(n) * 100);
const limpio = s => String(s).replace(/[\\/:*?"<>|]/g, '').replace(/\.{2,}/g, '.').replace(/\.+$/, '').trim();

const facturas = (await db.all(
  `SELECT f.id, f.tipo_comprobante, f.punto_venta, f.numero, f.fecha_emision, f.importe_total, f.importe_neto, f.estado, f.fecha_cobro, f.periodo, f.pdf_path, f.pdf_extra_paths, c.razon_social, c.cuit
   FROM facturas_emitidas f JOIN clientes c ON c.id=f.cliente_id WHERE f.fecha_emision>='2025-01-01'`))
  .map(f => ({ ...f, n: Number(dig(f.numero)), pv: Number(dig(f.punto_venta)) }));
const archivos = listar(DIR);
extraer(archivos.filter(f => /\.pdf$/i.test(f)), 8);

/** El total aparece impreso en el comprobante (formato argentino o anglosajón). */
function conImporte(t, total) {
  const [e, d] = Math.abs(Number(total)).toFixed(2).split('.');
  const miles = sep => e.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return [`${miles('.')},${d}`, `${e},${d}`, `${miles(',')}.${d}`, `${e}.${d}`].some(s => t.includes(s));
}
const copiar = (rel, cliente) => {
  const destino = `facturas-pdf/2026/ventas/${limpio(cliente).replace(/\./g, '')}/${limpio(rel.split('/').pop())}`;
  if (APLICAR) {
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    if (!fs.existsSync(destino)) fs.copyFileSync(path.join(ORIGEN, rel), destino);
  }
  return destino;
};
const corto = rel => rel.slice(DIR.length + 1);

// 1) PDF de las facturas emitidas
const vinculos = new Map(), sinFactura = [], otroEmisor = [], distintoImporte = [];
for (const rel of archivos.filter(f => /\.pdf$/i.test(f))) {
  const nombre = rel.split('/').pop();
  let m = nombre.match(/(\d{11})_(\d{3})_(\d{5})_(\d{8})/), cuit, tipo, pv, num;
  if (m) [, cuit, tipo, pv, num] = [m[0], m[1], TIPO[m[2]], Number(m[3]), Number(m[4])];
  else if ((m = nombre.match(/FCA(\d{4})(\d{8})/))) [cuit, tipo, pv, num] = [IC, 'Factura A', Number(m[1]), Number(m[2])];
  else if (/LIBERO CONTENIDOS/.test(texto(rel))) { otroEmisor.push({ archivo: corto(rel), cuitNombre: '', cuitPdf: '30712063552', tipo: 'Comprobante de Libero Contenidos', pv: 0, num: Number((nombre.match(/(\d{12})/) || [])[1]?.slice(-8) || 0), total: 0 }); continue; }
  else { sinFactura.push({ archivo: corto(rel), motivo: 'el nombre no identifica un comprobante de venta' }); continue; }
  const t = texto(rel);
  if (cuit !== IC) {
    const emisor = (t.match(/CUIT:\s*(\d{11})/) || [])[1];
    otroEmisor.push({ archivo: corto(rel), cuitNombre: cuit, cuitPdf: emisor || '', tipo, pv, num, total: Number(((t.match(/Importe Total:\s*\$\s*([\d.,]+)/) || [])[1] || '0').replace(/\./g, '').replace(',', '.')) });
    continue;
  }
  const c = facturas.filter(f => f.tipo_comprobante === tipo && f.pv === pv && f.n === num);
  if (c.length !== 1) { sinFactura.push({ archivo: corto(rel), motivo: `${tipo || 'tipo desconocido'} ${String(pv).padStart(5, '0')}-${String(num).padStart(8, '0')} no está cargada` }); continue; }
  if (t.trim() && !conImporte(t, c[0].importe_total)) { distintoImporte.push({ archivo: corto(rel), cliente: c[0].razon_social, numero: c[0].numero, total: c[0].importe_total }); continue; }
  if (!vinculos.has(c[0].id)) vinculos.set(c[0].id, { f: c[0], rel });
}
for (const v of vinculos.values()) {
  const ruta = copiar(v.rel, v.f.razon_social);
  if (APLICAR && !v.f.pdf_path) await db.run(`UPDATE facturas_emitidas SET pdf_path=? WHERE id=?`, [ruta, v.f.id]);
}

// 2) Excel de Foto Multa: detalle del servicio; va adjunto a la factura cuyo total figura en la planilla
const adjuntos = [], adjuntosSin = [];
for (const rel of archivos.filter(f => /\.xlsx?$/i.test(f))) {
  const libro = leerLibro(rel);
  const numeros = new Set();
  for (const hoja of Object.values(libro.Sheets || {})) for (const [k, celda] of Object.entries(hoja)) if (k[0] !== '!' && typeof celda.v === 'number') numeros.add(cent(celda.v));
  const c = facturas.filter(f => f.fecha_emision >= '2026' && [...numeros].some(n => Math.abs(n - cent(f.importe_total)) <= 1) && [...numeros].some(n => Math.abs(n - cent(f.importe_neto)) <= 1));
  if (c.length !== 1) { adjuntosSin.push({ archivo: corto(rel), motivo: c.length ? 'coincide con más de una factura' : 'ningún total y neto de la planilla coinciden con una factura' }); continue; }
  adjuntos.push({ archivo: corto(rel), cliente: c[0].razon_social, numero: c[0].numero, periodo: c[0].periodo, total: c[0].importe_total });
  const ruta = copiar(rel, c[0].razon_social);
  const previos = String(c[0].pdf_extra_paths || '').split(';').filter(Boolean);
  if (APLICAR && !previos.includes(ruta)) await db.run(`UPDATE facturas_emitidas SET pdf_extra_paths=? WHERE id=?`, [[...previos, ruta].join(';'), c[0].id]);
}

// 3) Cobranzas: créditos del extracto contra facturas, por CUIT del cliente y número del comentario
const lineas = await db.all(`SELECT id, fecha, credito, descripcion, comentario, observaciones FROM extractos_lineas WHERE credito>0 AND fecha>='2026-01-01' AND conciliado=0 ORDER BY fecha, id`);
const yaConciliadas = new Set((await db.all(`SELECT referencia_id FROM extractos_lineas WHERE referencia_tipo='factura_emitida'`)).map(r => r.referencia_id));
const cobros = [], cobrosRevisar = [], tomadas = new Set();
// Varios créditos para la misma factura se suman
const grupos = new Map();
for (const l of lineas) {
  if (!/cobranza/i.test(l.comentario || '') || /mutuo|pr[eé]stamo/i.test(l.comentario)) continue;
  const cuit = (String(l.descripcion).match(/(?:Cuit\/l:|Titular |Ord\.:)\s*(\d{11})/) || [])[1] || '';
  const nums = [...(String(l.comentario).match(/FC\s*N(?:ro|°)?\.?\s*(.*)$/i)?.[1] || '').matchAll(/\d+/g)].map(m => Number(m[0]));
  const k = nums.length ? `${cuit}|${nums.join()}` : `sin|${l.id}`;
  const g = grupos.get(k) || grupos.set(k, { cuit, nums, ls: [] }).get(k);
  g.ls.push(l);
}
for (const g of grupos.values()) {
  const { cuit, nums, ls } = g;
  const l = { ...ls[0], credito: red(ls.reduce((s, x) => s + Number(x.credito), 0)) };
  const fail = motivo => cobrosRevisar.push({ fecha: l.fecha, importe: l.credito, comentario: l.comentario, motivo });
  if (!nums.length) { fail('el comentario no dice qué factura se cobra'); continue; }
  const elegidas = [];
  let motivo = '';
  for (const n of nums) {
    let c = facturas.filter(f => f.n === n && !/Crédito/.test(f.tipo_comprobante) && !tomadas.has(f.id) && !yaConciliadas.has(f.id) && f.fecha_emision <= l.fecha);
    const delCuit = c.filter(f => dig(f.cuit) === cuit);
    if (delCuit.length) c = delCuit;
    // Sin CUIT que coincida, el número solo vale si el importe también
    else c = c.filter(f => Math.abs(cent(f.importe_total) - cent(l.credito)) <= 100);
    if (c.length > 1) { const x = c.filter(f => f.fecha_emision >= '2026'); if (x.length) c = x; }
    if (c.length > 1) { const x = c.filter(f => Math.abs(cent(f.importe_total) - cent(l.credito)) <= 100); if (x.length === 1) c = x; }
    if (c.length !== 1) { motivo = c.length ? `hay más de una factura ${n}` : `la factura ${n} de ese cliente no está cargada o ya está conciliada`; break; }
    elegidas.push(c[0]);
  }
  if (motivo) { fail(motivo); continue; }
  const total = red(elegidas.reduce((s, f) => s + Number(f.importe_total), 0));
  // Con el CUIT del cliente y el número coincidentes, hasta un 6% menos es la retención que descuenta el cliente
  const dif = red(total - l.credito);
  const delCliente = elegidas.every(f => dig(f.cuit) === cuit);
  if (Math.abs(cent(dif)) > 100 && !(delCliente && dif > 0 && dif <= total * 0.06)) { fail(`facturas ${elegidas.map(f => f.n).join(', ')} de ${elegidas[0].razon_social} suman ${total}; se cobró ${l.credito} (diferencia ${dif})`); continue; }
  elegidas.forEach(f => tomadas.add(f.id));
  cobros.push({ linea: l, facturas: elegidas, total, dif: Math.abs(cent(dif)) > 100 ? dif : 0 });
  if (APLICAR) {
    const nota = [elegidas.length > 1 ? `Cobranza de las facturas ${elegidas.map(f => f.numero).join(', ')}.` : '', Math.abs(cent(dif)) > 100 ? `Diferencia con la factura: ${dif} (retención sufrida sin certificado).` : ''].join(' ').trim();
    for (const x of ls) await db.run(`UPDATE extractos_lineas SET conciliado=1, referencia_tipo='factura_emitida', referencia_id=?, observaciones=TRIM(COALESCE(observaciones,'') || ' ' || ?) WHERE id=?`, [elegidas[0].id, nota, x.id]);
  }
}

const cobradas2026 = facturas.filter(f => f.fecha_emision >= '2026' && f.estado === 'cobrada');
const sinLinea = cobradas2026.filter(f => !tomadas.has(f.id) && !yaConciliadas.has(f.id));
const sinPdf = facturas.filter(f => f.fecha_emision >= '2026' && !f.pdf_path && !vinculos.has(f.id));
const fechaDistinta = cobros.flatMap(c => c.facturas.filter(f => f.fecha_cobro && f.fecha_cobro !== c.linea.fecha).map(f => ({ cliente: f.razon_social, numero: f.numero, planilla: f.fecha_cobro, extracto: c.linea.fecha })));
const fila = f => ({ cliente: f.razon_social, tipo: f.tipo_comprobante, numero: f.numero, fecha: f.fecha_emision, total: f.importe_total, cobro: f.fecha_cobro });
const resumen = {
  pdfVinculados: vinculos.size, deEllos2026: [...vinculos.values()].filter(v => v.f.fecha_emision >= '2026').length, sinPdf2026: sinPdf.length,
  adjuntosFotoMulta: adjuntos.length, cobrosConciliados: cobros.length, importeConciliado: red(cobros.reduce((s, c) => s + c.linea.credito, 0)),
  conRetencion: cobros.filter(c => c.dif).length, retenciones: red(cobros.reduce((s, c) => s + c.dif, 0)),
  cobrosARevisar: cobrosRevisar.length, cobradas2026SinLinea: sinLinea.length, otroEmisor: otroEmisor.length,
};
console.log(resumen);
console.log('sin factura', sinFactura, 'importe distinto', distintoImporte, 'adjuntos sin', adjuntosSin);
console.log('otro emisor', otroEmisor.map(o => `${o.cuitPdf}|${o.tipo}|${o.num}|${o.total}`), red(otroEmisor.filter(o => o.tipo === 'Factura B').reduce((s, o) => s + o.total, 0)));
console.log(cobrosRevisar.map(c => `${c.fecha} ${c.importe} | ${c.comentario} | ${c.motivo}`));
fs.writeFileSync('datos/2026/bloque4.json', JSON.stringify({ resumen, aplicado: APLICAR, conDiferencia: cobros.filter(c => c.dif).map(c => ({ cliente: c.facturas[0].razon_social, numeros: c.facturas.map(f => f.n).join(', '), fecha: c.linea.fecha, facturado: c.total, cobrado: c.linea.credito, diferencia: c.dif })), sinFactura, distintoImporte, adjuntos, adjuntosSin, otroEmisor, cobrosRevisar, fechaDistinta, sinLinea: sinLinea.map(fila), sinPdf: sinPdf.map(fila) }, null, 1));
process.exit(0);
