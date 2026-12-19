// Etapa 9, bloque 6: planillas de gestión (cajas chicas, guías, comisiones, budget Time Out y lotes de pago 2026).
// Sin --aplicar solo muestra qué haría. Cada parte se saltea sola si ya está cargada.
import fs from 'node:fs';
import { APLICAR, XLSX, leerLibro, db, txt, norm, red } from './comun.mjs';
import { leerLotes, vincular } from './lotes-leer.mjs';

const informe = { cajas: {}, guias: {}, comisiones: {}, budget: {}, lotes: {}, revisar: [] };
const revisar = (archivo, motivo) => informe.revisar.push([archivo, motivo]);
const hojaDe = (libro, hoja) => XLSX.utils.sheet_to_json(leerLibro(libro).Sheets[hoja], { header: 1, raw: true, defval: '' });
const fechaSerial = v => (typeof v === 'number' && v > 40000 && v < 50000 ? new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10) : '');
const es = f => f.split('-').reverse().join('/');
const num = v => (typeof v === 'number' ? v : 0);
const run = async (sql, args) => (APLICAR ? db.run(sql, args) : { lastInsertRowid: 0 });

/* ───────────────────────── Cajas chicas ───────────────────────── */
const CAJAS = 'Control de Cajas Chicas y  GUIAS - 2026.xlsx';
async function cajas() {
  const saldoInicial = (id, saldo, fecha) => run(`UPDATE fondo_fijo_cajas SET saldo_inicial=?, fecha_saldo_inicial=? WHERE id=? AND COALESCE(saldo_inicial,0)=0 AND COALESCE(fecha_saldo_inicial,'')=''`, [saldo, fecha, id]);
  await saldoInicial(1, 20560, '2024-12-19');
  await saldoInicial(2, 25, '2024-07-16');
  await saldoInicial(3, 20300, '');
  await saldoInicial(4, 500000, '2025-12-02');
  revisar(CAJAS, 'Glup! Streaming USD: la planilla 2025 trae el saldo inicial USD 20.300 sin fecha; se cargó sin fecha.');
  revisar(CAJAS, 'Control Mari: el saldo a favor de $500.000 está fechado 04/12/2025 pero el primer egreso que descuenta es del 02/12/2025; se fechó el saldo inicial el 02/12/2025.');
  revisar(CAJAS, 'Las cajas USD (Time Out y Glup!) no tienen solapa en la planilla 2026: quedan con los movimientos 2025.');

  const planes = [
    { id: 1, hoja: 'TO - PESOS 2026', desde: 3, apertura: 136250, col: { c: 1, i: 2, e: 3, s: 4, f: 5, p: 6, a: 7, n: 8 } },
    { id: 4, hoja: 'Control Mari', desde: 6, apertura: 425000, col: { c: 1, i: 2, e: 3, s: 4, f: 5 } },
  ];
  for (const plan of planes) {
    const caja = await db.get(`SELECT nombre FROM fondo_fijo_cajas WHERE id=?`, [plan.id]);
    const ya = await db.get(`SELECT COUNT(*) n FROM fondo_fijo_movimientos WHERE caja_id=? AND fecha>='2026-01-01'`, [plan.id]);
    if (Number(ya.n)) { informe.cajas[caja.nombre] = { salteada: 'ya tenía movimientos 2026' }; continue; }
    let saldo = plan.apertura, cargados = 0, fechas = 0, difs = 0, ing = 0, egr = 0, ultima = '';
    for (const [n, r] of hojaDe(CAJAS, plan.hoja).entries()) {
      if (n < plan.desde) continue;
      const k = plan.col, i = num(r[k.i]), e = num(r[k.e]), concepto = txt(r[k.c]);
      if (!i && !e) continue;
      let fecha = fechaSerial(r[k.f]), original = '';
      // Las filas vienen después del saldo de diciembre 2025: una fecha 2025 anterior a ese saldo es un error de año.
      if (fecha && fecha < '2025-12-01') { original = fecha; fecha = `2026${fecha.slice(4)}`; fechas++; }
      saldo = red(saldo + i - e);
      if (typeof r[k.s] === 'number' && Math.abs(r[k.s] - saldo) > 1) difs++;
      const nota = [original && `planilla: ${es(original)}`, k.n !== undefined && txt(r[k.n])].filter(Boolean).join('; ');
      await run(`INSERT INTO fondo_fijo_movimientos (caja_id, fecha, tipo, importe, descripcion, proyecto, area, moneda, saldo_resultante, es_retiro_prestamo) VALUES (?,?,?,?,?,?,?,'ARS',?,?)`,
        [plan.id, fecha, i ? 'ingreso' : 'egreso', i || e, nota ? `${concepto} (${nota})` : concepto, k.p !== undefined ? txt(r[k.p]) : '', k.a !== undefined ? txt(r[k.a]) : '', saldo, /retir|pr[eé]stamo/i.test(concepto) ? 1 : 0]);
      cargados++; ing = red(ing + i); egr = red(egr + e); ultima = fecha > ultima ? fecha : ultima;
    }
    await run(`UPDATE fondo_fijo_cajas SET saldo_actual=? WHERE id=?`, [saldo, plan.id]);
    informe.cajas[caja.nombre] = { movimientos: cargados, ingresos: ing, egresos: egr, saldoAnterior: plan.apertura, saldoFinal: saldo, ultima, fechasCorregidas: fechas, filasConSaldoDistinto: difs };
    if (fechas) revisar(CAJAS, `${plan.hoja}: ${fechas} movimientos de 2026 estaban fechados 2025 (error de año); se cargaron en 2026 y cada uno conserva la fecha de la planilla en la descripción.`);
    if (difs) revisar(CAJAS, `${plan.hoja}: ${difs} filas donde el saldo escrito no coincide con la suma de movimientos.`);
  }
  revisar(CAJAS, 'TO - PESOS 2026: al costado hay un arqueo "Control Caja Chica Rocio 09/12" que da $403.000, contra $2.590.669,81 de saldo de la hoja a la misma altura. No se ajustó nada: contar la caja y confirmar.');
}

/* ───────────────────────── Guías ───────────────────────── */
async function guias() {
  const lump = await db.get(`SELECT id, cantidad FROM stock_movimientos WHERE producto_id=1 AND cantidad=709 AND destino LIKE 'Se tiraron%'`);
  if (!lump) { informe.guias = { salteada: 'ya estaba detallado' }; return; }
  const filas = hojaDe(CAJAS, 'REGISTRO GUIAS TO').slice(2).filter(r => num(r[1]) || num(r[2]));
  const total = filas.reduce((a, r) => a + num(r[2]) - num(r[1]), 0);
  if (total !== 709) { revisar(CAJAS, `REGISTRO GUIAS TO: los egresos 2026 suman ${total} y no 709; no se tocó el stock.`); return; }
  await run(`INSERT INTO stock_movimientos (producto_id, fecha, tipo, cantidad, destino, observaciones) VALUES (1,'2024-12-09','ingreso',461,'Ingresaron','Stock de arranque de la planilla 2025; no trae fecha, se usa la del primer egreso')`, []);
  for (const [n, r] of filas.entries()) {
    const datos = [fechaSerial(r[4]), num(r[2]), txt(r[0])];
    if (n === filas.length - 1) await run(`UPDATE stock_movimientos SET fecha=?, cantidad=?, destino=?, observaciones='Planilla de guías 2026' WHERE id=${Number(lump.id)}`, datos);
    else await run(`INSERT INTO stock_movimientos (producto_id, fecha, cantidad, destino, tipo, observaciones) VALUES (1,?,?,?,'egreso','Planilla de guías 2026')`, datos);
  }
  if (APLICAR) {
    // El stock después de cada movimiento se recalcula en el orden de la planilla (arranque, 2025, 2026).
    const movs = await db.all(`SELECT id, fecha, tipo, cantidad, observaciones FROM stock_movimientos WHERE producto_id=1`);
    const orden = m => (m.observaciones?.startsWith('Stock de arranque') ? 0 : m.observaciones === 'Planilla de guías 2026' ? 2 : 1);
    movs.sort((a, b) => orden(a) - orden(b) || (orden(a) === 2 ? a.fecha.localeCompare(b.fecha) || a.id - b.id : a.id - b.id));
    let s = 0;
    for (const m of movs) { s += m.tipo === 'ingreso' ? m.cantidad : -m.cantidad; await db.run(`UPDATE stock_movimientos SET stock_resultante=? WHERE id=?`, [s, m.id]); }
    await db.run(`UPDATE productos SET stock_actual=? WHERE id=1`, [s]);
    informe.guias = { movimientos2026: filas.length, ingresoInicial: 461, stockFinal: s };
  } else informe.guias = { movimientos2026: filas.length, ingresoInicial: 461 };
  revisar('Control de Cajas Chicas y  GUIAS - 2025.xlsx', 'Guías: varios movimientos 2025 no traen fecha y figuran como 01/01/2025 (carga anterior).');
}

/* ───────────────────────── Comisiones ───────────────────────── */
const COMIS = 'Comisiones - Time Out ARG.xlsx';
async function comisiones() {
  const ya = await db.get(`SELECT COUNT(*) n FROM comisiones WHERE periodo LIKE '2026%'`);
  if (Number(ya.n)) { informe.comisiones = { salteada: 'ya había comisiones 2026' }; return; }
  const h = hojaDe(COMIS, 'Comisiones Comercial - 2026');
  const fila = n => h[n - 1];
  if (!/Total Gastos/i.test(fila(181)[1]) || !/Total Facturado/i.test(fila(184)[2]) || !/comisi/i.test(fila(190)[3])) throw new Error('La hoja de comisiones cambió de forma');
  const DAHLMAN = 'Leandro Dahlman', WACIARZ = 'Diego Waciarz', prov = { [DAHLMAN]: 53, [WACIARZ]: 135 };
  const FACTURAS = { [DAHLMAN]: { 2: [265], 3: [268], 4: [274], 6: [283, 287], 8: [294], 10: [295] }, [WACIARZ]: { 2: [385], 3: [410], 4: [428] } };
  const factura = async (quien, numero) => db.get(`SELECT f.id, f.importe_total, (SELECT MAX(o.fecha) FROM ordenes_pago_items i JOIN ordenes_pago o ON o.id=i.orden_pago_id WHERE i.factura_id=f.id AND o.estado='pagada') pagado
    FROM facturas_recibidas f WHERE f.proveedor_id=? AND CAST(f.numero AS INTEGER)=? AND f.fecha_emision>='2026-01-01'`, [prov[quien], numero]);
  const insertar = c => run(`INSERT INTO comisiones (empleado, periodo, base_calculo, porcentaje, importe, estado, fecha_pago, notas, factura_id, coincide_factura, pct_cumplimiento, pct_comision) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [c.quien, c.periodo, c.base, c.pct, c.importe, c.estado, c.fechaPago || null, c.notas, c.facturaId || null, c.coincide ?? null, c.cumplimiento, c.pctComision]);
  let filas = 0, importe = 0, facturado = 0, pendiente = 0;
  for (let m = 1; m <= 11; m++) {
    const k = m + 1;
    const total = red(num(fila(192)[k]));
    const comun = {
      periodo: `2026-${String(m).padStart(2, '0')}`, base: red(num(fila(185)[k]) - num(fila(181)[k])), pct: m < 11 ? 10 : 4,
      cumplimiento: red(num(fila(189)[k]) * 100), pctComision: m < 11 ? parseInt(String(fila(190)[k]), 10) || 0 : null,
    };
    // Hasta mayo la planilla reparte en partes iguales; desde junio el número de la planilla es lo que factura Dahlman solo.
    const quienes = m <= 5 ? [DAHLMAN, WACIARZ] : [DAHLMAN];
    for (const quien of quienes) {
      const suya = m <= 5 ? red(total / 2) : total;
      if (!suya) { await insertar({ ...comun, quien, importe: 0, estado: 'sin comisión', notas: 'Planilla de comisiones 2026: no llegó al mínimo del mes' }); filas++; continue; }
      const nums = FACTURAS[quien][m] || [];
      const fcs = [];
      for (const n of nums) { const f = await factura(quien, n); if (f) fcs.push(f); else revisar(COMIS, `${comun.periodo} ${quien}: no se encontró la factura ${n}.`); }
      const enFc = red(fcs.reduce((a, f) => a + Number(f.importe_total), 0));
      const parcial = m === 8 || m === 10;
      const importeFila = parcial ? enFc : suya;
      const difiere = !parcial && fcs.length && Math.abs(enFc - suya) > 1;
      const pagado = fcs.length && fcs.every(f => f.pagado);
      if (fcs.length) {
        await insertar({ ...comun, quien, importe: importeFila, estado: pagado ? 'pagada' : 'pendiente', fechaPago: fcs.map(f => f.pagado).filter(Boolean).sort().pop(), facturaId: fcs[0].id, coincide: difiere ? 0 : 1,
          notas: `FC ${nums.join(' y ')}${parcial ? ` (parte cobrada de ${suya.toLocaleString('es-AR')})` : ''}${difiere ? `. La planilla calcula ${suya.toLocaleString('es-AR')} y se facturó ${enFc.toLocaleString('es-AR')}` : ''}` });
        filas++; importe = red(importe + importeFila); facturado = red(facturado + enFc);
        if (difiere) revisar(COMIS, `${comun.periodo} ${quien}: la planilla calcula $${suya.toLocaleString('es-AR')} y la FC ${nums.join(', ')} es por $${enFc.toLocaleString('es-AR')}.`);
      }
      const resto = parcial ? red(suya - enFc) : fcs.length ? 0 : suya;
      if (resto > 1) {
        await insertar({ ...comun, quien, importe: resto, estado: 'pendiente', notas: parcial ? 'Parte pendiente de cobro según la planilla: todavía sin factura' : 'Sin factura todavía (la planilla indica calcular desde noviembre por fecha de cobranza, sin costos)' });
        filas++; importe = red(importe + resto); pendiente = red(pendiente + resto);
      }
    }
  }
  // Las comisiones de diciembre 2025 se facturaron en 2026: se enganchan con su factura.
  for (const [quien, n] of [[DAHLMAN, 259], [WACIARZ, 371]]) {
    const f = await factura(quien, n);
    if (f) await run(`UPDATE comisiones SET factura_id=?, coincide_factura=1, estado=?, fecha_pago=? WHERE empleado=? AND periodo='2025-12' AND factura_id IS NULL`, [f.id, f.pagado ? 'pagada' : 'pendiente', f.pagado || null, quien]);
  }
  informe.comisiones = { filas, importe, facturado, pendiente };
  revisar(COMIS, 'Desde junio 2026 solo factura comisiones Dahlman (Waciarz no tiene facturas posteriores a la 428): confirmar que no se le debe nada a Waciarz por junio en adelante.');
}

/* ───────────────────────── Budget Time Out ───────────────────────── */
const BUDGET = 'Budget Time Out 2026 - Comercial & Editorial.xlsx';
async function budget() {
  if (APLICAR) await db.run(`CREATE TABLE IF NOT EXISTS presupuesto_linea (id INTEGER PRIMARY KEY AUTOINCREMENT, linea_negocio TEXT NOT NULL, anio INTEGER NOT NULL, mes INTEGER NOT NULL,
    tipo TEXT NOT NULL, grupo TEXT NOT NULL, rubro TEXT NOT NULL, presupuesto REAL NOT NULL DEFAULT 0, real_planilla REAL NOT NULL DEFAULT 0, orden INTEGER NOT NULL DEFAULT 0,
    UNIQUE(linea_negocio, anio, mes, tipo, grupo, rubro))`);
  const existe = await db.get(`SELECT COUNT(*) n FROM sqlite_master WHERE name='presupuesto_linea'`);
  if (Number(existe.n) && Number((await db.get(`SELECT COUNT(*) n FROM presupuesto_linea WHERE anio=2026`)).n)) { informe.budget = { salteada: 'ya cargado' }; return; }
  const h = hojaDe(BUDGET, 'BUDGET').map((r, n) => ({ n: n + 1, rubro: txt(r[2]), p: Array.from({ length: 12 }, (_, m) => red(num(r[3 + 2 * m]))), r: Array.from({ length: 12 }, (_, m) => red(num(r[4 + 2 * m]))) }));
  const buscar = (re, desde = 0) => h.findIndex((f, i) => i >= desde && re.test(f.rubro));
  const iIng = buscar(/^INGRESOS COMERCIALES/i), iTotIng = buscar(/^TOTAL$/i, iIng), iCos = buscar(/^COSTOS COMERCIALES/i), iTotCos = buscar(/^TOTAL$/i, iCos), iEd = buscar(/^COSTOS EDITORIAL/i), iTotEd = buscar(/^TOTAL$/i, iEd);
  if ([iIng, iTotIng, iCos, iTotCos, iEd, iTotEd].some(i => i < 0)) throw new Error('La hoja BUDGET cambió de forma');
  const rubros = [];
  for (const f of h.slice(iIng + 1, iTotIng)) if (f.rubro) rubros.push({ tipo: 'ingreso', grupo: 'Comercial', ...f });
  const bloque = h.slice(iCos + 1, iTotCos);
  for (const [i, f] of bloque.entries()) {
    if (!/^Proyecto/i.test(f.rubro)) continue;
    const hijos = [];
    for (const g of bloque.slice(i + 1)) { if (/^Proyecto/i.test(g.rubro)) break; hijos.push(g); }
    for (const campo of ['p', 'r']) for (let m = 0; m < 12; m++) {
      const suma = red(hijos.reduce((a, g) => a + g[campo][m], 0));
      if (Math.abs(suma - f[campo][m]) > 1) revisar(BUDGET, `Fila ${f.n} (${f.rubro}), mes ${m + 1}: el renglón del proyecto dice ${f[campo][m].toLocaleString('es-AR')} y sus conceptos suman ${suma.toLocaleString('es-AR')}; se cargó el del proyecto.`);
    }
    rubros.push({ tipo: 'egreso', grupo: 'Comercial', ...f, rubro: f.rubro.replace(/^Proyecto\/(Cliente )?/i, '') });
  }
  for (const f of h.slice(iEd + 1, iTotEd)) if (f.rubro) rubros.push({ tipo: 'egreso', grupo: 'Editorial', ...f, rubro: f.rubro.replace(/^-\s*/, '') });
  for (const [nombre, i, filtro] of [['ingresos', iTotIng, x => x.tipo === 'ingreso'], ['costos comerciales', iTotCos, x => x.tipo === 'egreso' && x.grupo === 'Comercial'], ['costos editoriales', iTotEd, x => x.grupo === 'Editorial']]) {
    for (const campo of ['p', 'r']) for (let m = 0; m < 12; m++) {
      const suma = red(rubros.filter(filtro).reduce((a, x) => a + x[campo][m], 0));
      if (Math.abs(suma - h[i][campo][m]) > 1) revisar(BUDGET, `TOTAL de ${nombre} (${campo === 'p' ? 'proyectado' : 'real'}) mes ${m + 1}: la planilla dice ${h[i][campo][m].toLocaleString('es-AR')} y los renglones suman ${suma.toLocaleString('es-AR')}; se cargaron los renglones.`);
    }
  }
  // Un mismo rubro puede aparecer en dos renglones: se suman.
  const unicos = new Map();
  for (const x of rubros) {
    const k = `${x.tipo}|${x.grupo}|${norm(x.rubro).toUpperCase()}`;
    const u = unicos.get(k);
    if (!u) unicos.set(k, { ...x, p: [...x.p], r: [...x.r] });
    else { u.p = u.p.map((v, m) => red(v + x.p[m])); u.r = u.r.map((v, m) => red(v + x.r[m])); }
  }
  let orden = 0, celdas = 0;
  const tot = { ingreso: [0, 0], egreso: [0, 0] };
  for (const x of unicos.values()) {
    orden++;
    for (let m = 0; m < 12; m++) {
      if (!x.p[m] && !x.r[m]) continue;
      await run(`INSERT INTO presupuesto_linea (linea_negocio, anio, mes, tipo, grupo, rubro, presupuesto, real_planilla, orden) VALUES ('TIME OUT',2026,?,?,?,?,?,?,?)`, [m + 1, x.tipo, x.grupo, x.rubro, x.p[m], x.r[m], orden]);
      celdas++; tot[x.tipo][0] = red(tot[x.tipo][0] + x.p[m]); tot[x.tipo][1] = red(tot[x.tipo][1] + x.r[m]);
    }
  }
  informe.budget = { rubros: unicos.size, celdas, ingresosPresupuesto: tot.ingreso[0], ingresosRealPlanilla: tot.ingreso[1], egresosPresupuesto: tot.egreso[0], egresosRealPlanilla: tot.egreso[1] };
  revisar(BUDGET, 'Los ingresos proyectados de este budget no son los mismos que los de "Comisiones - Time Out ARG" (ya cargados en Comercial), p. ej. febrero 17.820.000 contra 15.320.000: confirmar cuál manda.');
}

/* ───────────────────────── Lotes de pago ───────────────────────── */
const LOTES = 'Lote de Pagos - 2026.xlsx';
const HOY = new Date().toISOString().slice(0, 10);
async function lotes() {
  const L = leerLotes();
  for (const l of L) {
    if (!l.fecha) { revisar(LOTES, `Solapa "${l.hoja}": no es un lote fechado; no se cargó.`); continue; }
    l.items = l.items.filter(x => x.proveedor && !/^PAGOS /i.test(x.proveedor) && x.importe);
  }
  const lista = L.filter(l => l.fecha && l.items.length);
  await vincular(db, lista);
  const r = { lotes: 0, renglones: 0, total: 0, conFactura: 0, conOp: 0, sinProveedor: 0, sinOp: [] };
  for (const l of lista.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hoja.localeCompare(b.hoja))) {
    if (l.fecha > HOY) { revisar(LOTES, `Solapa "${l.hoja}": fecha futura (${l.items.length} renglones); no es un lote ejecutado y no se cargó. Armarlo desde la app cuando corresponda.`); continue; }
    const nombre = l.provisorio ? `Lote Prov ${es(l.fecha)}`.replace(/\//g, '.') : `Lote ${es(l.fecha)}`.replace(/\//g, '.');
    const repetido = await db.get(`SELECT id, estado FROM lotes_pago WHERE nombre IN (?,?) AND (creado_por='Planilla Lote de Pagos' OR nombre=?)`, [nombre, `${nombre} (planilla)`, `${nombre} (planilla)`]);
    if (repetido) continue;
    const manual = await db.get(`SELECT id FROM lotes_pago WHERE nombre=?`, [nombre]);
    const total = red(l.items.reduce((a, x) => a + x.importe, 0));
    const res = await run(`INSERT INTO lotes_pago (nombre, fecha, estado, creado_por, total, fecha_pago) VALUES (?,?,'ejecutado','Planilla Lote de Pagos',?,?)`, [manual ? `${nombre} (planilla)` : nombre, l.fecha, total, l.fecha]);
    for (const x of l.items) {
      await run(`INSERT INTO lotes_pago_items (lote_id, factura_id, importe, descripcion, proyecto, proveedor, comprobante, cbu, cuit, fecha_factura, op_id, proveedor_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [Number(res.lastInsertRowid), x.facturas[0]?.id ?? null, red(x.importe), [x.concepto, x.nota].filter(Boolean).join(' · '), x.empresa, x.quien || x.proveedor, x.numero, x.cbu, x.cuit, x.fechaFactura || null, x.op?.id ?? null, x.proveedor_id]);
      r.renglones++; if (x.facturas.length) r.conFactura++; if (x.op) r.conOp++; else r.sinOp.push([l.hoja, x.proveedor, x.numero, x.importe]); if (!x.proveedor_id) r.sinProveedor++;
    }
    r.lotes++; r.total = red(r.total + total);
    if (l.total != null && Math.abs(l.total - total) > 2) revisar(LOTES, `Solapa "${l.hoja}": el TOTAL PAGOS dice $${red(l.total).toLocaleString('es-AR')} y los renglones suman $${total.toLocaleString('es-AR')}; se cargaron todos los renglones.`);
    if (manual) revisar(LOTES, `Ya existía un lote "${nombre}" armado a mano (queda como estaba); el de la planilla entró como "${nombre} (planilla)".`);
    if (l.despues.length) revisar(LOTES, `Solapa "${l.hoja}": ${l.despues.length} renglones debajo de TOTAL PAGOS (compensaciones / cuentas auxiliares) no se cargaron.`);
  }
  informe.lotes = r;
  // Lote borrador del usuario: facturas que ya figuran pagadas por una OP.
  const b = await db.get(`SELECT COUNT(*) n, SUM(CASE WHEN f.estado='pagada' THEN 1 ELSE 0 END) pagadas FROM lotes_pago_items i JOIN facturas_recibidas f ON f.id=i.factura_id WHERE i.lote_id=81`);
  if (Number(b.pagadas)) revisar('Lote 81 "Lote 04.12.2026" (borrador armado en la app)', `${b.pagadas} de sus ${b.n} facturas ya figuran pagadas: revisarlo antes de enviarlo a aprobar.`);
}

await cajas();
await guias();
await comisiones();
await budget();
await lotes();

fs.mkdirSync('datos/2026', { recursive: true });
fs.writeFileSync(`datos/2026/bloque6${APLICAR ? '' : '-prueba'}.json`, JSON.stringify(informe, null, 1));
console.log(JSON.stringify({ ...informe, lotes: { ...informe.lotes, sinOp: informe.lotes.sinOp?.length }, revisar: undefined }, null, 1));
for (const [a, m] of informe.revisar) console.log('-', a, '::', m);
console.log(APLICAR ? 'APLICADO' : 'PRUEBA (sin cambios)');
process.exit(0);
