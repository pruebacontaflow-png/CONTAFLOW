// Etapa 9, bloque 3: órdenes de pago históricas 2026, una por cada pago real.
// Solo se genera una OP si las facturas identificadas menos las retenciones CERTIFICADAS dan exactamente lo pagado.
// Simulación por defecto; con --aplicar escribe en la base. Informe en datos/2026/bloque3.json.
import fs from 'fs';
import path from 'path';
import { APLICAR, ORIGEN, db, lib, listar, norm, red } from './comun.mjs';
import { extraer, texto } from './texto.mjs';

const DIR = '02. Pago de Proveedores - 2026';
const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
const CUIT_IC = ['30714759724', '30714759724'];
const BANCO_ID = 13;

const dig = s => String(s || '').replace(/\D/g, '');
const cent = n => Math.round(Number(n) * 100);
const arNum = s => Number(String(s).replace(/\./g, '').replace(',', '.'));
const usNum = s => Number(String(s).replace(/,/g, ''));
const iso = s => { const m = String(s || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
function habiles(a, b) {
  if (a > b) [a, b] = [b, a];
  let n = 0;
  for (let t = Date.parse(a) + 86400000; t <= Date.parse(b); t += 86400000) if (![0, 6].includes(new Date(t).getUTCDay())) n++;
  return n;
}

// ── Nombres ──────────────────────────────────────────────────────────────
const VACIAS = new Set(['SA', 'SRL', 'SAS', 'SOCIEDAD', 'ANONIMA', 'DE', 'LA', 'EL', 'LOS', 'CIA', 'TO', 'IC', 'RESPONSABILIDAD', 'LIMITADA']);
const tokens = s => norm(s).replace(/[^A-Z0-9 ]/g, ' ').split(' ').filter(t => t.length > 1 && !VACIAS.has(t));
function casi(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))) return true;
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    const d = [...a].map((c, i) => (c !== b[i] ? i : -1)).filter(i => i >= 0);
    return d.length === 1 || (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]);
  }
  const [l, c] = a.length > b.length ? [a, b] : [b, a];
  let i = 0; while (i < c.length && l[i] === c[i]) i++;
  return l.slice(i + 1) === c.slice(i);
}
const contiene = (chicos, grandes) => chicos.length > 0 && chicos.every(t => grandes.some(g => casi(t, g)));

// ── Datos de ContaFlow ───────────────────────────────────────────────────
const proveedores = await db.all(`SELECT id, razon_social, cuit, nombre_en_cxp, nombre_comercial, cbu FROM proveedores`);
const provPorCuit = new Map(proveedores.map(p => [dig(p.cuit), p]));
const facturas = (await db.all(
  `SELECT id, proveedor_id, tipo_comprobante, punto_venta, numero, fecha_emision, importe_total, credito_interno, estado, fecha_pago, periodo
   FROM facturas_recibidas WHERE fecha_emision>='2025-01-01'`)).map(f => ({ ...f, n: Number(dig(String(f.numero).split('-').pop())), nc: /^Nota de Cr/.test(f.tipo_comprobante) }));
const facturaPorId = new Map(facturas.map(f => [f.id, f]));
const conOP = new Map((await db.all(
  `SELECT i.factura_id, o.numero, i.importe FROM ordenes_pago_items i JOIN ordenes_pago o ON o.id=i.orden_pago_id WHERE o.estado IN ('emitida','pagada')`)).map(r => [r.factura_id, r]));
// Lo que falta pagar de cada factura, en centavos (las que ya tienen OP cargada quedan en cero)
const saldo = new Map(facturas.map(f => [f.id, conOP.has(f.id) ? 0 : cent(f.importe_total)]));
const libre = f => saldo.get(f.id) > 1;
const brutoDe = fs_ => fs_.reduce((s, f) => s + saldo.get(f.id), 0) / 100;
const lineas = (await db.all(
  `SELECT id, fecha, descripcion, debito, comentario FROM extractos_lineas WHERE debito>0 AND fecha>='2026-01-01' AND conciliado=0 ORDER BY fecha, id`))
  .map(l => ({
    ...l,
    cuit: (String(l.descripcion).match(/(?:O\/Bco|Titular)\s+(\d{11})/) || [])[1] || '',
    nums: [...(String(l.comentario || '').match(/FC\s*N(?:ro|°)?\.?\s*(.*?)(?:\s+OP\s+N|$)/i)?.[1] || '').matchAll(/\d+/g)].map(m => Number(m[0])),
    opTango: (String(l.comentario || '').match(/OP\s+Nro\.?\s*(\d+)/i) || [])[1] || '',
    usada: false,
  }));
const extractoHasta = lineas.reduce((m, l) => (l.fecha > m ? l.fecha : m), '');

function provPorNombre(nombre) {
  const q = tokens(nombre);
  if (!q.length) return [];
  const junto = q.join('');
  const nombres = p => [p.razon_social, p.nombre_en_cxp, p.nombre_comercial].filter(Boolean).map(tokens);
  let c = proveedores.filter(p => nombres(p).some(t => t.join('') === junto));
  if (!c.length) c = proveedores.filter(p => nombres(p).some(t => contiene(q, t)));
  if (!c.length) c = proveedores.filter(p => nombres(p).some(t => t.length > 1 && contiene(t, q)));
  return c;
}

// ── Documentos ───────────────────────────────────────────────────────────
const archivos = listar(DIR).filter(f => !/\.xlsx?$/i.test(f));
extraer(archivos.filter(f => /\.pdf$/i.test(f)), 8);
const comprobantes = [], ordenesTango = [], certificados = [], otros = [];
for (const rel of archivos) {
  const partes = rel.slice(DIR.length + 1).split('/');
  const nombre = partes[partes.length - 1];
  const mes = MESES.indexOf(norm(partes[0])) + 1;
  const carpeta = partes.length > 2 ? partes[1] : '';
  const t = /\.pdf$/i.test(nombre) ? texto(rel) : '';
  const base = { rel, nombre, mes, carpeta, usado: false };
  if (/ORDEN DE PAGO/.test(t) && /NETO A ABONAR/.test(t)) {
    ordenesTango.push({
      ...base,
      nro: (t.match(/Orden de Pago:\s*(\d+)/) || [])[1],
      fecha: iso(t.match(/Fecha\s*:\s*(\d{2}\/\d{2}\/\d{4})/)?.[1]),
      cuit: dig(t.match(/C\.U\.I\.T\.\s*:\s*([\d-]{13})/)?.[1]),
      comps: [...t.matchAll(/\b(FAC|N\/C|NCR|NC|N\/D|NDB|ND)\s+[A-Z](\d{5})(\d{8})/g)].map(m => ({ tipo: m[1], pv: Number(m[2]), n: Number(m[3]) })),
      neto: usNum(t.match(/NETO A ABONAR\s*:\s*([\d,]+\.\d{2})/)?.[1]),
      ret: [...t.matchAll(/Retenci[oó]n[^\n:]*:\s*([\d,]+\.\d{2})/g)].reduce((s, m) => s + usNum(m[1]), 0),
    });
  } else if (/Comprobante de Retenci[oó]n/i.test(t) && /Importe retenido/i.test(t)) {
    certificados.push({
      ...base, origen: 'tango',
      nro: t.match(/Nro\s*:\s*(\d{5}-\d{4}-\d{8})/)?.[1] || '',
      op: t.match(/O\/P\s*:\s*(\d+)/)?.[1] || '',
      fecha: iso(t.match(/Fecha\s*:\s*(\d{2}\/\d{2}\/\d{4})/)?.[1]),
      cuit: dig(t.match(/C\.U\.I\.T\.\s*:\s*([\d-]{13})/)?.[1]),
      concepto: t.match(/Concepto del Pago\s*:\s*(.+)/)?.[1]?.trim() || '',
      regimen: t.match(/C[oó]digo de R[eé]gimen\s*:\s*(\d+)/)?.[1] || '',
      base: Number(t.match(/sujeto a retenci[oó]n\s*:\s*([\d.]+)/i)?.[1] || 0),
      importe: Number(t.match(/Importe retenido\s*:\s*([\d.]+)/i)?.[1] || 0),
    });
  } else if (/SI\.CO\.RE/.test(t)) {
    const cuits = [...t.matchAll(/\d{2}-\d{8}-\d/g)].map(m => dig(m[0])).filter(c => c !== '30714759724');
    certificados.push({
      ...base, origen: 'sicore',
      nro: t.match(/Certificado N[°º]\s*:\s*([\d-]+)/)?.[1] || '',
      fecha: iso(t.match(/Fecha\s*:\s*(\d{2}\/\d{2}\/\d{4})/)?.[1]),
      cuit: cuits[0] || '',
      concepto: (t.match(/R[eé]gimen\s*:\s*(.+)/)?.[1] || '').trim(),
      regimen: '',
      base: arNum(t.match(/Monto del Comprobante que origina la Retenci[oó]n\s*:\s*\$\s*([\d.]+,\d{2})/)?.[1] || 0),
      importe: arNum(t.match(/Monto de la Retenci[oó]n\s*:\s*\$\s*([\d.]+,\d{2})/)?.[1] || 0),
    });
  } else {
    const impuesto = /\bVEP\b|SICORE|IIBB|\bIVA\b|GANANCIAS/i.test(nombre);
    const m = nombre.replace(/\(\d+\)/g, '').match(/^Comprobante de Pago(?:\s+(?:Total|Involuntario|Parcial))?\s*-\s*(.+?)\s*-\s*FC\s*(?:N(?:ro|°)?\.?)?\s*(.+)\.\w+$/i);
    const c = {
      ...base,
      prov: m ? m[1] : (carpeta || nombre.replace(/^Comprobante de Pago\s*-\s*/i, '').replace(/\.\w+$/, '')),
      nums: m ? [...m[2].matchAll(/\d+/g)].map(x => Number(x[0])) : [],
      fecha: iso(t.match(/Fecha (?:de )?Pago\s*:\s*(\d{2}\/\d{2}\/\d{4})/)?.[1]),
      importe: arNum(t.match(/Importe (?:de la operaci[oó]n|de la transferencia)\s*:\s*\$\s*([\d.]+,\d{1,2})/)?.[1] || 0),
      benef: t.match(/Beneficiario\s*:\s*(.+)/)?.[1]?.trim() || '',
    };
    if (impuesto) otros.push({ rel, motivo: 'pago de impuesto (bloque 5)' });
    else if (m || c.importe) comprobantes.push(c);
    else otros.push({ rel, motivo: /^Comprobante/i.test(nombre) ? 'comprobante sin número de factura en el nombre' : 'otro documento de pago (sin transferencia del banco)' });
  }
}
// Un mismo certificado puede estar guardado dos veces
const vistos = new Set();
const certs = certificados.filter(c => { const k = `${c.cuit}|${c.nro}|${cent(c.importe)}`; if (vistos.has(k)) return false; vistos.add(k); return true; });

// ── Cruce ────────────────────────────────────────────────────────────────
/** Facturas libres de los proveedores candidatos con esos números. Devuelve las combinaciones posibles (una por proveedor). */
function resolver(provs, nums, fecha) {
  const out = [];
  for (const p of provs) {
    const elegidas = [];
    let falta = null, ambiguo = false;
    for (const n of [...new Set(nums)]) {
      let c = facturas.filter(f => f.proveedor_id === p.id && f.n === n && !f.nc && libre(f) && (!fecha || dias(f.fecha_emision, fecha) >= -15));
      if (c.length > 1 && fecha) { const x = c.filter(f => f.fecha_pago && Math.abs(dias(f.fecha_pago, fecha)) <= 7); if (x.length) c = x; }
      if (c.length > 1) { const x = c.filter(f => f.fecha_emision >= '2026'); if (x.length) c = x; }
      if (!c.length) falta = n; else if (c.length > 1) ambiguo = true; else elegidas.push(c[0]);
    }
    out.push({ prov: p, facturas: elegidas, falta, ambiguo });
  }
  const completas = out.filter(o => o.falta == null && !o.ambiguo && o.facturas.length);
  return completas.length ? completas : out.slice(0, 1);
}

/** Certificados que explican exactamente la diferencia entre las facturas y lo pagado. */
function retencionesPara(cuit, bruto, pagado, fecha) {
  const dif = cent(bruto) - cent(pagado);
  if (Math.abs(dif) <= 100) return [];
  if (dif < 0) return null;
  const c = certs.filter(x => !x.usado && x.cuit === cuit && x.importe > 0 && (!fecha || !x.fecha || Math.abs(dias(x.fecha, fecha)) <= 30));
  const busca = (desde, resto, elegidos) => {
    if (Math.abs(resto) <= 100) return elegidos;
    if (resto < 0 || elegidos.length >= 4) return null;
    for (let i = desde; i < c.length; i++) { const r = busca(i + 1, resto - cent(c[i].importe), [...elegidos, c[i]]); if (r) return r; }
    return null;
  };
  return busca(0, dif, []);
}

const pagos = [], revisar = [];
const usar = p => {
  p.items ||= p.facturas.map(f => ({ f, importe: saldo.get(f.id) / 100 }));
  p.items.forEach(i => saldo.set(i.f.id, saldo.get(i.f.id) - cent(i.importe)));
  p.rets.forEach(r => { r.usado = true; });
  if (p.linea) p.linea.usada = true;
  p.comprobantes.forEach(c => { c.usado = true; });
  pagos.push(p);
};
/** Línea de extracto de un pago: importe exacto y fecha ±3 días hábiles; si hay más de una, desempata por CUIT y número. */
function buscarLinea(importe, fecha, cuit, nums) {
  let c = lineas.filter(l => !l.usada && cent(l.debito) === cent(importe) && habiles(l.fecha, fecha) <= 3 && (!l.cuit || !cuit || l.cuit === cuit));
  if (c.length > 1) { const x = c.filter(l => l.nums.some(n => nums.includes(n))); if (x.length) c = x; }
  if (c.length > 1) { const x = c.filter(l => l.fecha === fecha); if (x.length) c = x; }
  return { linea: c.length === 1 ? c[0] : null, varias: c.length > 1 };
}

// A) Órdenes de pago de Tango: traen facturas, retención y neto
const esNC = t => /^(N\/C|NCR|NC)$/.test(t);
for (const op of ordenesTango) {
  const prov = provPorCuit.get(op.cuit);
  const fail = motivo => { op.motivo = motivo; };
  if (!prov) { fail('OP de Tango de un CUIT que no está en proveedores'); continue; }
  const [r] = resolver([prov], op.comps.filter(c => !esNC(c.tipo)).map(c => c.n), op.fecha);
  if (!r || r.falta != null || r.ambiguo || !r.facturas.length || op.comps.some(c => esNC(c.tipo))) {
    fail(`OP Tango ${Number(op.nro)}: ${r?.falta != null ? `la factura ${r.falta} no está cargada o ya tiene OP` : 'facturas no identificadas o incluye notas de crédito'}`); continue;
  }
  const bruto = brutoDe(r.facturas);
  const previos = [];
  const falta = cent(bruto) - cent(op.neto) - cent(op.ret);
  if (falta > 100) { const x = certs.find(c => !c.usado && c.cuit === op.cuit && c.op !== op.nro && Math.abs(cent(c.importe) - falta) <= 100 && c.fecha && c.fecha < op.fecha); if (x) previos.push(x); }
  if (Math.abs(falta) > 100 && !previos.length) { fail(`OP Tango ${Number(op.nro)}: facturas ${red(bruto)} ≠ neto ${op.neto} + retención ${op.ret}`); continue; }
  const rets = certs.filter(c => c.origen === 'tango' && c.op === op.nro && !c.usado);
  if (Math.abs(cent(rets.reduce((s, c) => s + c.importe, 0)) - cent(op.ret)) > 1) { fail(`OP Tango ${Number(op.nro)}: falta el certificado de la retención ${op.ret}`); continue; }
  const comps = comprobantes.filter(c => !c.usado && c.carpeta === op.carpeta && c.mes === op.mes && (!c.importe || cent(c.importe) === cent(op.neto)));
  const comp = comps.length === 1 ? comps : comps.filter(c => c.nums.some(n => r.facturas.some(f => f.n === n)));
  const fecha = comp[0]?.fecha || op.fecha;
  const { linea, varias } = buscarLinea(op.neto, fecha, op.cuit, r.facturas.map(f => f.n));
  op.usado = true;
  usar({ prov, facturas: r.facturas, rets: [...rets, ...previos], neto: op.neto, fecha: linea?.fecha || fecha, linea, varias, comprobantes: comp, opTango: String(Number(op.nro)), tango: op, fuente: 'OP Tango' });
}

// Comprobantes de las OP de Tango que no salieron por una sola transferencia exacta
{
  const deTango = pagos.filter(p => p.tango && !p.comprobantes.length);
  const sueltos = () => comprobantes.filter(c => !c.usado && c.importe);
  const delProv = (c, p) => provPorNombre(c.prov).some(x => x.id === p.prov.id) || provPorNombre(c.carpeta).some(x => x.id === p.prov.id);
  const cerca = (c, p) => Math.abs(dias(c.fecha, p.tango.fecha)) <= 7;
  const igual = (a, b) => Math.abs(cent(a) - cent(b)) <= 100;
  const unir = (p, cs) => {
    cs.forEach(c => { c.usado = true; p.comprobantes.push(c); });
    // Si cada comprobante tiene su línea de extracto, quedan todas conciliadas con la OP
    const ls = cs.map(c => buscarLinea(c.importe, c.fecha, dig(p.prov.cuit), c.nums).linea);
    if (!p.linea && ls.every(Boolean) && new Set(ls).size === ls.length && cent(cs.reduce((s, c) => s + c.importe, 0)) === cent(p.neto)) {
      ls.forEach(l => { l.usada = true; }); p.linea = ls[0]; p.otrasLineas = ls.slice(1); p.varias = false;
    }
  };
  for (const p of deTango) {
    const c = sueltos().filter(x => delProv(x, p) && cerca(x, p));
    const uno = c.find(x => igual(x.importe, p.neto));
    if (uno) { unir(p, [uno]); continue; }
    for (let i = 0; i < c.length && !p.comprobantes.length; i++) {
      const otro = c.slice(i + 1).find(x => igual(c[i].importe + x.importe, p.neto));
      if (otro) unir(p, [c[i], otro]);
    }
  }
  // Una transferencia que paga dos o más OP
  for (const c of sueltos()) {
    const ps = deTango.filter(p => !p.comprobantes.length && delProv(c, p) && cerca(c, p));
    if (ps.length > 1 && igual(ps.reduce((s, p) => s + p.neto, 0), c.importe)) {
      c.usado = true; ps.forEach(p => { p.comprobantes.push(c); p.nota = `La transferencia de ${c.importe} paga ${ps.length} órdenes: queda sin conciliar.`; });
      const { linea } = buscarLinea(c.importe, c.fecha, dig(ps[0].prov.cuit), c.nums);
      if (linea) linea.usada = true;
    }
  }
}

// B y C) Comprobantes: con importe (PDF) o solo con el nombre (imágenes)
const pendientes = comprobantes.filter(c => !c.usado).sort((a, b) => Number(!a.importe) - Number(!b.importe) || String(a.fecha).localeCompare(String(b.fecha)));
for (const c of pendientes) {
  if (c.usado) continue;
  const fail = (motivo, extra = {}) => { c.motivo = motivo; c.extra = extra; };
  // El mismo pago guardado dos veces
  const gemelo = pagos.find(p => c.importe && cent(p.neto) === cent(c.importe) && p.fecha && habiles(p.fecha, c.fecha) <= 1 && p.facturas.some(f => c.nums.includes(f.n)) && provPorNombre(c.prov).some(x => x.id === p.prov.id));
  if (gemelo) { gemelo.comprobantes.push(c); c.usado = true; continue; }
  let linea = null, varias = false;
  if (c.importe) ({ linea, varias } = buscarLinea(c.importe, c.fecha, '', c.nums));
  let provs = provPorNombre(c.prov);
  if (c.carpeta && !provs.length) provs = provPorNombre(c.carpeta);
  if (c.benef && !provs.length) provs = provPorNombre(c.benef);
  // La transferencia puede ir a la cuenta de otra persona: se prueba el titular de la cuenta y el del nombre del archivo
  if (linea?.cuit && provPorCuit.has(linea.cuit)) provs = [...new Set([provPorCuit.get(linea.cuit), ...provs])];
  if (!provs.length) { fail('no se identifica el proveedor'); continue; }
  const nums = c.nums.length ? c.nums : (linea?.nums || []);
  if (!nums.length) { fail('el comprobante no dice qué factura paga'); continue; }
  const fecha = c.fecha || '';
  const opciones = resolver(provs, nums, fecha || `2026-${String(c.mes).padStart(2, '0')}-28`);
  let hecho = null, motivo = '';
  for (const r of opciones) {
    if (r.falta != null) { motivo = `la factura ${r.falta} de ${r.prov.razon_social} no está cargada o ya tiene OP`; continue; }
    if (r.ambiguo || !r.facturas.length) { motivo = `hay más de una factura con ese número (${r.prov.razon_social})`; continue; }
    const bruto = brutoDe(r.facturas);
    const cuit = dig(r.prov.cuit);
    if (c.importe) {
      const rets = retencionesPara(cuit, bruto, c.importe, fecha);
      if (!rets) { motivo = `diferencia de importe: facturas ${red(bruto)}, pagado ${c.importe}, diferencia ${red(bruto - c.importe)} sin certificado que la explique`; continue; }
      hecho = { prov: r.prov, facturas: r.facturas, rets, neto: c.importe, fecha, linea, varias };
    } else {
      // Imagen: el importe sale de la línea del extracto que coincida con facturas menos certificados
      const cand = lineas.filter(l => !l.usada && l.cuit === cuit && Math.abs(Number(l.fecha.slice(5, 7)) - c.mes) <= 1)
        .map(l => ({ l, rets: retencionesPara(cuit, bruto, l.debito, l.fecha) })).filter(x => x.rets);
      let x = cand.length > 1 ? cand.filter(y => y.l.nums.some(n => nums.includes(n))) : cand;
      if (x.length > 1) x = x.filter(y => Number(y.l.fecha.slice(5, 7)) === c.mes);
      if (x.length !== 1) { motivo = cand.length ? `más de una línea del extracto posible (${r.prov.razon_social})` : `comprobante en imagen: no hay línea del extracto por ${red(bruto)} menos retenciones certificadas`; continue; }
      hecho = { prov: r.prov, facturas: r.facturas, rets: x[0].rets, neto: x[0].l.debito, fecha: x[0].l.fecha, linea: x[0].l, varias: false };
    }
    break;
  }
  if (!hecho) { fail(motivo || 'no cruza', { proveedor: provs[0]?.razon_social }); continue; }
  usar({ ...hecho, comprobantes: [c], opTango: hecho.linea?.opTango || '', fuente: c.importe ? 'comprobante' : 'comprobante (imagen)' });
}

// D) Pagos del extracto que detallan las facturas pero no tienen comprobante guardado
for (const l of lineas) {
  if (l.usada || !l.nums.length) continue;
  const provs = l.cuit && provPorCuit.has(l.cuit) ? [provPorCuit.get(l.cuit)] : [];
  if (!provs.length) continue;
  const [r] = resolver(provs, l.nums, l.fecha);
  if (!r || r.falta != null || r.ambiguo || !r.facturas.length) continue;
  const bruto = brutoDe(r.facturas);
  const rets = retencionesPara(l.cuit, bruto, l.debito, l.fecha);
  if (!rets) continue;
  usar({ prov: r.prov, facturas: r.facturas, rets, neto: l.debito, fecha: l.fecha, linea: l, varias: false, comprobantes: [], opTango: l.opTango, fuente: 'extracto' });
}

// E) Una factura pagada en varias transferencias (o varias facturas repartidas entre varias)
const transf = [];
const porLinea = new Map();
const nueva = t => { transf.push(t); return t; };
const deLinea = l => porLinea.get(l.id) || porLinea.set(l.id, nueva({ cuit: l.cuit, monto: l.debito, fecha: l.fecha, nums: new Set(l.nums), linea: l, comps: [], certs: [], opTango: l.opTango })).get(l.id);
for (const op of ordenesTango.filter(o => !o.usado && provPorCuit.has(o.cuit))) {
  const nums = op.comps.filter(c => !esNC(c.tipo)).map(c => c.n);
  const { linea } = buscarLinea(op.neto, op.fecha, op.cuit, nums);
  const t = linea ? deLinea(linea) : nueva({ cuit: op.cuit, monto: op.neto, fecha: op.fecha, nums: new Set(), comps: [] });
  nums.forEach(n => t.nums.add(n));
  Object.assign(t, { tango: op, opTango: String(Number(op.nro)), certs: certs.filter(c => c.origen === 'tango' && c.op === op.nro && !c.usado) });
  t.comps.push(...comprobantes.filter(c => !c.usado && c.carpeta === op.carpeta && c.mes === op.mes && cent(c.importe) === cent(op.neto)));
}
for (const c of comprobantes.filter(x => !x.usado && x.importe)) {
  if (transf.some(t => t.comps.includes(c))) continue;
  const { linea } = buscarLinea(c.importe, c.fecha, '', c.nums);
  const prov = linea?.cuit && provPorCuit.has(linea.cuit) ? provPorCuit.get(linea.cuit) : provPorNombre(c.prov)[0] || provPorNombre(c.carpeta)[0];
  if (!prov) continue;
  // La línea del mismo pago puede estar unos días corrida
  const igualLinea = !linea && lineas.find(l => !l.usada && l.cuit === dig(prov.cuit) && cent(l.debito) === cent(c.importe) && Math.abs(dias(l.fecha, c.fecha)) <= 10 && !porLinea.get(l.id)?.comps.length);
  const t = linea || igualLinea ? deLinea(linea || igualLinea) : nueva({ cuit: dig(prov.cuit), monto: c.importe, fecha: c.fecha, nums: new Set(), comps: [] });
  c.nums.forEach(n => t.nums.add(n));
  t.comps.push(c);
}
for (const l of lineas.filter(x => !x.usada && x.nums.length && provPorCuit.has(x.cuit))) deLinea(l);
for (const c of comprobantes.filter(x => !x.usado && !x.importe)) {
  const provs = provPorNombre(c.prov).map(p => dig(p.cuit));
  const t = transf.filter(x => provs.includes(x.cuit) && c.nums.some(n => x.nums.has(n)) && Math.abs(Number(x.fecha.slice(5, 7)) - c.mes) <= 1);
  if (t.length) t[0].comps.push(c);
}

const libres = transf.filter(t => t.nums.size && provPorCuit.has(t.cuit) && !t.linea?.usada);
const grupos = [];
for (const t of libres) {
  const unidos = grupos.filter(g => g[0].cuit === t.cuit && g.some(x => [...t.nums].some(n => x.nums.has(n))));
  unidos.forEach(g => grupos.splice(grupos.indexOf(g), 1));
  grupos.push([t, ...unidos.flat()]);
}
function cerrar(g) {
  const prov = provPorCuit.get(g[0].cuit);
  g.sort((a, b) => a.fecha.localeCompare(b.fecha));
  const nums = [...new Set(g.flatMap(t => [...t.nums]))];
  const [r] = resolver([prov], nums, g[g.length - 1].fecha);
  if (!r || r.falta != null || r.ambiguo || !r.facturas.length) return false;
  const bruto = brutoDe(r.facturas);
  const pagado = red(g.reduce((s, t) => s + t.monto, 0));
  g.forEach(t => { t.rets = (t.certs || []).filter(c => !c.usado); });
  const propias = g.flatMap(t => t.rets);
  const falta = red(bruto - pagado - propias.reduce((s, c) => s + c.importe, 0));
  let extra = [];
  if (Math.abs(cent(falta)) > 100) {
    const cand = certs.filter(c => !c.usado && !propias.includes(c) && c.cuit === g[0].cuit && c.importe > 0 && g.some(t => !c.fecha || Math.abs(dias(t.fecha, c.fecha)) <= 45));
    const busca = (i, resto, el) => {
      if (Math.abs(resto) <= 100) return el;
      if (resto < 0 || el.length >= 4) return null;
      for (let k = i; k < cand.length; k++) { const x = busca(k + 1, resto - cent(cand[k].importe), [...el, cand[k]]); if (x) return x; }
      return null;
    };
    extra = falta > 0 ? busca(0, cent(falta), []) : null;
  }
  // Pago parcial de una factura que sigue pendiente en ContaFlow: cada transferencia cancela lo suyo y su retención
  let parcial = false;
  if (!extra) {
    if (falta <= 0 || !r.facturas.every(f => f.estado === 'pendiente_pago')) return false;
    parcial = true;
    g.forEach(t => { if (!t.tango) t.rets = certs.filter(c => !c.usado && c.cuit === t.cuit && c.fecha === t.fecha); });
    extra = [];
  }
  const cerca = c => g.reduce((m, t) => (Math.abs(dias(t.fecha, c.fecha || t.fecha)) < Math.abs(dias(m.fecha, c.fecha || m.fecha)) ? t : m), g[g.length - 1]);
  extra.forEach(c => cerca(c).rets.push(c));
  const resta = new Map(r.facturas.map(f => [f.id, saldo.get(f.id)]));
  for (const t of g) {
    let monto = cent(t.monto) + t.rets.reduce((s, c) => s + cent(c.importe), 0);
    const orden = [...r.facturas].sort((a, b) => (resta.get(b.id) === monto) - (resta.get(a.id) === monto) || t.nums.has(b.n) - t.nums.has(a.n));
    t.items = [];
    for (const f of orden) {
      const x = Math.min(monto, resta.get(f.id));
      if (x <= 0) continue;
      t.items.push({ f, importe: x / 100 }); resta.set(f.id, resta.get(f.id) - x); monto -= x;
    }
    if (monto > 1 || !t.items.length) return false;
  }
  for (const t of g) {
    if (t.tango) t.tango.usado = true;
    usar({ prov, facturas: t.items.map(i => i.f), items: t.items, rets: t.rets, neto: t.monto, fecha: t.fecha, linea: t.linea || null, varias: false,
      comprobantes: [...new Set(t.comps)].filter(c => !c.usado), opTango: t.opTango || '', tango: t.tango, parcial: parcial || g.length > 1,
      fuente: parcial ? 'pago parcial' : 'varias transferencias' });
  }
  return true;
}
const fallidos = grupos.filter(g => !cerrar(g) && !(g.some(t => !t.comps.length) && g.some(t => t.comps.length) && cerrar(g.filter(t => t.comps.length))));
if (process.env.DIAG) for (const g of fallidos) console.log('GRUPO', provPorCuit.get(g[0].cuit).razon_social, JSON.stringify([...new Set(g.flatMap(t => [...t.nums]))]), g.map(t => `${t.fecha} ${t.monto}${t.linea ? ' L' : ''} c${t.comps.length}`).join(' | '), (() => { const [r] = resolver([provPorCuit.get(g[0].cuit)], [...new Set(g.flatMap(t => [...t.nums]))], g[g.length - 1].fecha); return r ? `falta=${r.falta} amb=${r.ambiguo} bruto=${brutoDe(r.facturas)}` : ''; })());
// Dos grupos del mismo proveedor y cercanos en fecha pueden tener los números cruzados en el nombre del archivo
for (let i = 0; i < fallidos.length; i++) {
  for (let k = i + 1; k < fallidos.length; k++) {
    const a = fallidos[i], b = fallidos[k];
    if (!a || !b || a[0].cuit !== b[0].cuit || Math.abs(dias(a[0].fecha, b[0].fecha)) > 15) continue;
    if (cerrar([...a, ...b])) { fallidos[i] = fallidos[k] = null; }
  }
}
// Comprobante de un pago que ya se armó desde el extracto o desde Tango (diferencia de hasta $1)
for (const c of comprobantes.filter(x => !x.usado && x.importe)) {
  const provs = [...provPorNombre(c.prov), ...provPorNombre(c.carpeta)].map(p => p.id);
  const p = pagos.find(x => !x.comprobantes.length && provs.includes(x.prov.id) && Math.abs(cent(x.neto) - cent(c.importe)) <= 100 && Math.abs(dias(x.fecha, c.fecha)) <= 5);
  if (p) { p.comprobantes.push(c); c.usado = true; }
}
for (const c of comprobantes.filter(x => !x.usado)) {
  const hermano = pagos.find(p => p.comprobantes.some(x => x.carpeta === c.carpeta && x.mes === c.mes && x.nums.join() === c.nums.join() && x.prov === c.prov && cent(x.importe) === cent(c.importe) && c.importe));
  if (hermano) { hermano.comprobantes.push(c); c.usado = true; continue; }
  const yaTiene = facturas.filter(f => conOP.has(f.id) && c.nums.includes(f.n) && provPorNombre(c.prov).some(p => p.id === f.proveedor_id));
  if (yaTiene.length && /no está cargada o ya tiene OP/.test(c.motivo || '')) c.motivo = `la factura ya tiene la ${conOP.get(yaTiene[0].id).numero} cargada antes`;
  revisar.push({ archivo: c.rel.slice(DIR.length + 1), motivo: c.motivo || 'no cruza', importe: c.importe || null, ...c.extra });
}
for (const o of ordenesTango.filter(x => !x.usado)) revisar.push({ archivo: o.rel.slice(DIR.length + 1), motivo: o.motivo || 'no cruza', importe: o.neto });

if (process.env.DIAG) {
  for (const c of comprobantes.filter(x => !x.usado && /cargada/.test(x.motivo || ''))) {
    const det = c.nums.map(n => { const fs_ = facturas.filter(f => f.n === n && provPorNombre(c.prov).some(p => p.id === f.proveedor_id));
      return fs_.length ? fs_.map(f => { const p = pagos.filter(x => x.facturas.includes(f)); return `${n}[${f.estado} ${f.importe_total} ${f.fecha_emision} saldo ${saldo.get(f.id)/100} ${p.map(x => x.fecha + ' ' + x.neto + ' ' + x.fuente + ' c=' + x.comprobantes.length).join(';')}]`; }).join() : n + '[no existe]'; });
    console.log(c.rel.slice(DIR.length + 1).replace('Comprobante de Pago - ', ''), c.importe, c.fecha, det.join(' '));
  }
  for (const c of comprobantes.filter(x => !x.usado && /imagen/.test(x.motivo || '') && /pdf$/i.test(x.nombre))) console.log('TEXTO', c.nombre, JSON.stringify(texto(c.rel).replace(/\s+/g, ' ').slice(0, 300)));
  process.exit(0);
}
// ── Informe ──────────────────────────────────────────────────────────────
const cubiertas = new Set(pagos.flatMap(p => p.facturas.map(f => f.id)));
const sinOP = facturas.filter(f => f.fecha_emision >= '2026' && f.estado === 'pagada' && !conOP.has(f.id) && !cubiertas.has(f.id));
const incompletas = [...cubiertas].map(id => facturaPorId.get(id)).filter(f => libre(f));
const sinComprobante = facturas.filter(f => f.fecha_emision >= '2026' && f.estado === 'pagada' && (sinOP.includes(f) || pagos.some(p => !p.comprobantes.length && p.facturas.includes(f))));
const provNombre = id => proveedores.find(p => p.id === id)?.razon_social;
const diferencias = pagos.filter(p => !p.parcial).map(p => ({ p, d: red(p.items ? p.items.reduce((s, i) => s + i.importe, 0) - p.neto - p.rets.reduce((s, r) => s + r.importe, 0) : 0) })).filter(x => x.d).map(x => ({ proveedor: x.p.prov.razon_social, fecha: x.p.fecha, neto: x.p.neto, diferencia: x.d }));
const fila = f => ({ proveedor: provNombre(f.proveedor_id), numero: `${f.punto_venta || ''}-${String(f.n).padStart(8, '0')}`, fecha: f.fecha_emision, fecha_pago: f.fecha_pago, total: f.importe_total });
const porFuente = pagos.reduce((a, p) => ({ ...a, [p.fuente]: (a[p.fuente] || 0) + 1 }), {});
const resumen = {
  comprobantes: comprobantes.length, ordenesTango: ordenesTango.length, certificados: certs.length,
  pagos: pagos.length, porFuente, facturasCanceladas: cubiertas.size,
  importeNeto: red(pagos.reduce((s, p) => s + p.neto, 0)), retenciones: red(pagos.reduce((s, p) => s + p.rets.reduce((a, r) => a + r.importe, 0), 0)),
  conExtracto: pagos.filter(p => p.linea).length, sinExtracto: pagos.filter(p => !p.linea).length,
  posterioresAlExtracto: pagos.filter(p => !p.linea && p.fecha > extractoHasta).length,
  aRevisar: revisar.length, facturas2026PagadasSinOP: sinOP.length, certificadosSinUsar: certs.filter(c => !c.usado).length, pagosParciales: pagos.filter(p => p.parcial).length, facturasConSaldo: incompletas.length,
};
console.log(resumen);
const motivos = revisar.reduce((a, r) => { const k = r.motivo.replace(/[\d.,]+/g, 'N').replace(/\(.*?\)|de .* no está/g, ''); a[k] = (a[k] || 0) + 1; return a; }, {});
console.log(motivos);

// ── Aplicar ──────────────────────────────────────────────────────────────
if (APLICAR) {
  const { registrarPago } = lib('ordenes-pago');
  const limpio = s => String(s).replace(/[\\/:*?"<>|]/g, '').replace(/\.{2,}/g, '.').replace(/\.+$/, '').trim();
  const copiar = (rel, prov) => {
    const destino = `facturas-pdf/2026/pagos/${limpio(prov).replace(/\./g, '')}/${limpio(rel.split('/').pop())}`;
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    if (!fs.existsSync(destino)) fs.copyFileSync(path.join(ORIGEN, rel), destino);
    return destino;
  };
  const ult = await db.all(`SELECT numero FROM ordenes_pago WHERE numero LIKE 'OP 2026-%'`);
  let n = Math.max(0, ...ult.map(r => Number(r.numero.split('-')[1]) || 0));
  const avisos = [];
  for (const p of pagos.sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const numero = `OP 2026-${String(++n).padStart(4, '0')}`;
    const suma = red(p.items.reduce((s, i) => s + i.importe, 0));
    const retTotal = red(p.rets.reduce((s, r) => s + r.importe, 0));
    const bruto = red(p.neto + retTotal);
    const rutas = p.comprobantes.map(c => copiar(c.rel, p.prov.razon_social));
    const rutaTango = p.tango ? copiar(p.tango.rel, p.prov.razon_social) : '';
    const rutasRet = p.rets.map(r => copiar(r.rel, p.prov.razon_social));
    const obs = `Carga 2026 (${p.fuente}).${p.nota ? ' ' + p.nota : ''}${p.varias ? ' Más de una línea del extracto posible: sin conciliar.' : ''}`;
    const res = await db.run(
      `INSERT INTO ordenes_pago (proveedor_id, fecha, numero, importe_bruto, total_retenciones, importe_neto, cuenta_bancaria_id, estado, observaciones,
         comprobante_path, comprobante_paths, concepto, origen, medio_pago, cuit_proveedor, nombre_en_banco, op_nro_tango, tango_pdf_path, tango_ret_paths, linea_extracto_id)
       VALUES (?,?,?,?,?,?,?,'pagada',?,?,?,?,'planilla_2026','transferencia',?,?,?,?,?,?)`,
      [p.prov.id, p.fecha, numero, bruto, retTotal, p.neto, BANCO_ID, obs, rutas[0] || '', rutas.join(';'),
        `Pago FC ${p.facturas.map(f => f.n).join(', ')}`, p.prov.cuit, p.prov.razon_social, p.opTango, rutaTango, p.tango ? rutasRet.join(';') : '', p.linea?.id ?? null]);
    const id = Number(res.lastInsertRowid);
    for (const i of p.items) await db.run(`INSERT INTO ordenes_pago_items (orden_pago_id,factura_id,importe) VALUES (?,?,?)`, [id, i.f.id, i.importe]);
    for (let i = 0; i < p.rets.length; i++) {
      const r = p.rets[i];
      await db.run(
        `INSERT INTO retenciones_aplicadas (orden_pago_id,tipo,descripcion,codigo_regimen,base_calculo,alicuota,importe,certificado_numero,fecha,cuit_retenido,retenido,certificado_path,nro_certificado)
         VALUES (?,'ganancias',?,?,?,0,?,?,?,?,?,?,?)`,
        [id, r.concepto, r.regimen, r.base, r.importe, r.nro, r.fecha || p.fecha, p.prov.cuit, p.prov.razon_social, rutasRet[i], r.nro]);
    }
    if (p.linea) await db.run(`UPDATE extractos_lineas SET conciliado=1, referencia_tipo='orden_pago', referencia_id=? WHERE id=?`, [id, p.linea.id]);
    for (const l of p.otrasLineas || []) await db.run(`UPDATE extractos_lineas SET conciliado=1, referencia_tipo='orden_pago', referencia_id=? WHERE id=?`, [id, l.id]);
    const a = await registrarPago(id);
    if (!a.asiento_id) avisos.push(`${numero}: ${a.aviso}`);
  }
  console.log('asientos sin generar:', avisos);
}

fs.writeFileSync('datos/2026/bloque3.json', JSON.stringify({
  resumen, aplicado: APLICAR, revisar, diferencias, conSaldo: incompletas.map(f => ({ ...fila(f), saldo: saldo.get(f.id) / 100, estado: f.estado })),
  sinComprobante: sinComprobante.map(fila), sinOP: sinOP.map(fila),
  certificadosSinUsar: certs.filter(c => !c.usado).map(c => ({ archivo: c.rel.slice(DIR.length + 1), importe: c.importe, fecha: c.fecha })),
  otros: otros.map(o => ({ archivo: o.rel.slice(DIR.length + 1), motivo: o.motivo })),
  pagosSinExtracto: pagos.filter(p => !p.linea).map(p => ({ proveedor: p.prov.razon_social, fecha: p.fecha, neto: p.neto, varias: p.varias })),
  lineasSinFactura: lineas.filter(l => !l.usada && (l.nums.length || (l.cuit && provPorCuit.has(l.cuit)))).map(l => ({ fecha: l.fecha, debito: l.debito, proveedor: provPorCuit.get(l.cuit)?.razon_social || l.descripcion, comentario: l.comentario })),
}, null, 1));
process.exit(0);
