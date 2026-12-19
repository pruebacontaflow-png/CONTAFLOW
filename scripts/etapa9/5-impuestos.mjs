// Etapa 9, bloque 5: DDJJ 2026 (IVA, IIBB, SICORE) y calendario de vencimientos de IT Click.
// Los importes están transcriptos de los PDF (muchos son escaneos) y se validan con la aritmética de cada formulario.
// Simulación por defecto; con --aplicar escribe. Informe en datos/2026/bloque5.json.
import fs from 'fs';
import { APLICAR, XLSX, db, leerLibro, pesos, red } from './comun.mjs';

const DIR = 'datos/2026/impuestos';
const cuadra = (a, b, que) => { if (Math.abs(a - b) > 0.01) throw new Error(`No cuadra ${que}: ${red(a)} ≠ ${b}`); };
const filas = [];
const fila = o => {
  for (const p of [o.pdf, ...(o.adj || [])]) if (p && !fs.existsSync(`${DIR}/${p}`)) throw new Error('Falta ' + p);
  filas.push(o);
};

// IVA (F.2051): período, débito, crédito, saldo técnico anterior, libre disponibilidad anterior, retenciones/percepciones, presentación
const IVA = [
  ['2025-12', 12739197.45, 6932314.17, 6928489.93, 0, 1747.50, '2026-01-20', 'IC IVA 122025.pdf', ['IC Present IVA 122025.pdf']],
  ['2026-01', 9379820.25, 7232350.39, 1121606.65, 0, 4486.75, '2026-02-18', 'IC IVA 012026.pdf', ['IC Present IVA 012026.pdf', 'IC Compensacion saldo iva 012026.pdf']],
  ['2026-03', 7550255.89, 10632486.75, 0, 0, 2142.18, '2026-04-20', 'Ic IVA 032026.pdf', ['Ic Present IVA 032026.pdf']],
  ['2026-04', 10466120.02, 17974996.83, 3082230.86, 2142.18, 4443.55, '2026-05-18', 'IC IVA 042026.pdf', ['IC Present IVA 042026.pdf']],
  ['2026-07', 19045792.47, 5063921.20, 8589840.92, 13198.38, 337266.10, '2026-08-20', 'IVA DDJJ 072026 IC.pdf', ['IVA DDJJ 072026 IC Acuse.pdf']],
  ['2026-08', 12443857.92, 3635737.90, 0, 0, -10568.16, '2026-09-20', 'IVA DDJJ 082026 IC.pdf', ['IVA DDJJ 082026 IC Acuse.pdf']],
  ['2026-09', 14995295.89, 25010495.78, 0, 0, 3176.88, '2026-10-20', 'IVA DDJJ 092026 IC.pdf', ['IVA DDJJ 092026 IC Acuse.pdf']],
  ['2026-10', 18620896.43, 20239828.43, 10015199.89, 3176.88, 2190, '2026-11-15', 'IVA DDJJ 102026 IC.pdf', ['IVA DDJJ 102026 IC Acuse.pdf']],
  ['2026-11', 5054688.96, 11896151.33, 11634131.89, 5366.88, 2190, '2026-12-17', 'IVA DDJJ 112026 IC.pdf', ['IVA DDJJ 112026 IC Acuse.pdf']],
];
// Saldo que imprime cada formulario: + a pagar (a favor de ARCA), − saldo técnico a favor
const IVA_RESULTADO = { '2025-12': -1121606.65, '2026-01': 1021376.46, '2026-03': -3082230.86, '2026-04': -10591107.67, '2026-07': 5041565.87, '2026-08': 8818688.18, '2026-09': -10015199.89, '2026-10': -11634131.89, '2026-11': -18475594.26 };
const IVA_PAGO = {
  '2026-01': { estado: 'pagada', fecha_pago: '2026-04-16', nota: 'Cancelado por compensación con saldo de Ganancias 2024 (F.1151, transacción 000103905213).' },
  '2026-07': { estado: 'presentada', nota: 'En plan de 4 cuotas de $1.348.218,51 (según calendario; cuota 1 debitada el 16/11/2026). El PDF del plan no está en la carpeta.' },
  '2026-08': { estado: 'presentada', nota: 'En plan de pagos W907218, 12 cuotas (ver Vencimientos).', adj: ['../impuestos/SICORE/Plan de pagos - IVA 08.2026.pdf'] },
};
for (const [periodo, deb, cred, ant, libreAnt, ret, pres, pdf, adj] of IVA) {
  const tecnico = red(deb - cred - ant);
  const resultado = tecnico > 0 ? red(tecnico - libreAnt - ret) : tecnico;
  cuadra(resultado, IVA_RESULTADO[periodo], `IVA ${periodo}`);
  const p = IVA_PAGO[periodo] || {};
  const libre = tecnico <= 0 ? red(libreAnt + ret) : 0;
  fila({ tipo: 'IVA', periodo, organismo: 'ARCA', monto: Math.max(resultado, 0), determinado: Math.max(resultado, 0), aFavor: tecnico <= 0 ? -tecnico : 0, pres,
    estado: p.estado || 'presentada', fecha_pago: p.fecha_pago || '', pdf: 'IVA/' + pdf, adj: [...adj.map(a => 'IVA/' + a), ...(p.adj || []).map(a => a.replace('../impuestos/', ''))],
    notas: [`Débito $${deb}, crédito $${cred}, saldo técnico anterior $${ant}.`, libre ? `Libre disponibilidad $${libre}.` : '', p.nota || ''].join(' ').trim() });
}

// IIBB: contribuyente local CABA (F.5220) y Convenio Multilateral (CM03) desde 07/2026
const LOCAL = [
  ['2025-12', 1730882.85, 2079930.42, 1611, 0, 350658.57, '2026-01-09', '2026-01-15', 'IC IB 122025.pdf', 'IC Present  IB 122025.pdf'],
  ['2026-01', 1356244.82, 1641885.25, 4538, 350658.57, 640837.00, '2026-02-11', '2026-02-20', 'IC IB 012026.pdf', 'IC Present IB 012026.pdf'],
  ['2026-04', 1089341.82, 2437810.20, 4400.97, 0, 1352869.35, '2026-05-11', '2026-05-13', 'IC IB 042026.pdf', 'IC Present IB 042026.pdf'],
];
for (const [periodo, det, ret, perc, otros, favor, pres, venc, pdf, acuse] of LOCAL) {
  cuadra(ret + perc + otros - det, favor, `IIBB ${periodo}`);
  fila({ tipo: 'IIBB', periodo, organismo: 'AGIP (CABA)', monto: 0, determinado: det, aFavor: favor, pres, venc, estado: 'presentada', pdf: 'IIBB/' + pdf, adj: ['IIBB/' + acuse],
    notas: `Contribuyente local. Retenciones $${ret}, percepciones $${perc}. Sin saldo a pagar.` });
}
const CM = [
  ['2026-07', 2762647.50, 4766842.19, 2004194.69, '2026-08-20', 'DDJJ CM 072026 IC.pdf', ['DDJJ CM 072026 IC Acuse.pdf'], 'Rectificativa 1.'],
  ['2026-08', 2086782.39, 2403304.37, 316521.98, '2026-09-15', 'DDJJ CM 082026 IC.pdf', ['DDJJ CM 082026 IC Acuse.pdf'], ''],
  ['2026-09', 2142185.13, 4473475.47, 2331290.34, '2026-10-16', 'DDJJ CM 092026 IC R1.pdf', ['DDJJ CM 092026 IC Acuse R1.pdf', 'DDJJ CM 092026 IC.pdf', 'DDJJ CM 092026 IC Acuse.pdf'], 'Rectificativa 1 (la original tenía $1.959.633,93 a favor).'],
  ['2026-10', 2118392.52, 6958296.64, 4839904.12, '2026-11-15', 'DDJJ CM 102026 IC.pdf', ['DDJJ CM 102026 IC Acuse.pdf'], ''],
  ['2026-11', 722098.42, 5472587.52, 4750489.10, '2026-12-15', 'DDJJ CM 112026 IC.pdf', ['DDJJ CM 112026 IC Acuse.pdf'], ''],
];
for (const [periodo, det, restan, favor, pres, pdf, adj, nota] of CM) {
  cuadra(restan - det, favor, `CM ${periodo}`);
  fila({ tipo: 'IIBB', periodo, organismo: 'Convenio Multilateral (CABA y Buenos Aires)', monto: 0, determinado: det, aFavor: favor, pres, estado: 'presentada', pdf: 'IIBB/' + pdf, adj: adj.map(a => 'IIBB/' + a),
    notas: `Créditos computados $${restan}. Sin saldo a pagar. ${nota}`.trim() });
}

// SICORE (F.744): total del período y pagos [línea del extracto | fecha sin extracto, importe]
const SIC = [
  ['2025-12', 561336.94, [], '2026-01-08', 'Ic Sicore 122025.pdf', ['IC Present Sicore 122025.pdf'], 'Ingresado a cuenta según el F.744; el pago no aparece en el extracto 2026.'],
  ['2026-01', 840119.15, [[2149, 840119.15]], '2026-02-05', 'Ic Sicore 012026.pdf', ['Ic Present Sicore 012026.pdf']],
  ['2026-02', 247589.32, [[2239, 247589.32]], '2026-03-03', 'IC Sicore 022026.pdf', ['IC Present  Sicore 022026.pdf']],
  ['2026-03', 1314853.01, [[2390, 1213674.83], [2467, 101178.18]], '2026-04-06', 'IC Sicore 032026.pdf', ['IC Present Sicore 032026.pdf']],
  ['2026-04', 1630850.91, [[2524, 714419.78], [2612, 916431.13]], '2026-05-04', 'IC Sicore 042026.pdf', ['IC Present Sicore 042026.pdf']],
  ['2026-06', 439402.44, [[2819, 273690], [2868, 165712.44]], '2026-07-07', 'F.144 SICORE 06.2026 IC.pdf', ['F.144 SICORE 06.2026 IC (Acuse).pdf']],
  ['2026-07', 637597.89, [[2938, 334891.41], [3054, 302706.48]], '2026-08-09', 'F.144 SICORE 07.2026 IC.pdf', ['F.144 SICORE 07.2026 IC (Acuse).pdf']],
  ['2026-09', 1301965.15, [[3226, 591067.91], [3332, 710897.24]], '2026-10-12', 'F.144 SICORE 09.2026 IC.pdf', ['F.144 SICORE 09.2026 IC (Acuse).pdf']],
  ['2026-10', 1559013.51, [[3353, 1435758.50], [3469, 123255.01]], '2026-11-10', 'F.144 SICORE 10.2026 IC.pdf', ['F.144 SICORE 10.2026 IC (Acuse).pdf', 'F.144 SICORE 10.2026 IC (Pago a Cta.).pdf'], 'Intereses resarcitorios pendientes $564,92 (calendario).', '1697751982'],
  ['2026-11', 2165825.69, [[3526, 237352.51], ['2026-12-14', 1928473.18]], '2026-12-09', 'F.144 SICORE 11.2026 IC.pdf', ['F.144 SICORE 11.2026 IC (Acuse).pdf', 'F.144 SICORE 11.2026 IC (VEP).pdf'], 'El saldo de $1.928.473,18 figura pagado el 14/12 en el calendario; todavía no hay extracto de diciembre. Intereses resarcitorios pendientes $2.855,64.', '1718281560'],
];
for (const [periodo, total, pagos, pres, pdf, adj, nota, vep] of SIC) {
  if (pagos.length) cuadra(pagos.reduce((s, p) => s + p[1], 0), total, `SICORE ${periodo}`);
  const det = [];
  for (const [id, imp] of pagos) {
    if (typeof id === 'string') { det.push({ fecha: id, imp, linea: null }); continue; }
    const l = await db.get(`SELECT fecha, debito FROM extractos_lineas WHERE id=?`, [id]);
    cuadra(l.debito, imp, `línea de extracto ${id}`);
    det.push({ fecha: l.fecha, imp, linea: id });
  }
  fila({ tipo: 'SICORE (Ret. Ganancias)', periodo, organismo: 'ARCA', monto: total, determinado: total, aFavor: 0, pres, estado: 'pagada', vep: vep || '',
    fecha_pago: det.at(-1)?.fecha || '', linea: det.find(d => d.linea)?.linea || null, pdf: 'SICORE/' + pdf, adj: adj.map(a => 'SICORE/' + a),
    notas: [det.length ? `Pagos: ${det.map(d => `$${d.imp} el ${d.fecha}${d.linea ? '' : ' (sin extracto)'}`).join(' + ')}.` : '', nota || ''].join(' ').trim() });
}

// Calendario: solo IT Click. LBO va aparte en el informe.
const hoja = leerLibro('2026_Calendario Impuestos_ LBO_IC.xlsx').Sheets['Vencimientos'];
const cal = XLSX.utils.sheet_to_json(hoja, { header: 1, raw: false, defval: '' }).slice(5).map(r => r.map(c => String(c).trim()));
const iso = s => { const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
const venc = [], sinFecha = [], lbo = [];
for (const [concepto, , empresa, periodo, fecha, importe, estado, fechaPago, , nota] of cal) {
  if (!empresa) continue;
  const v = { concepto, periodo, fecha: iso(fecha), importe: Number(importe.replace(/[^\d.]/g, '')) || 0, estado, fechaPago: iso(fechaPago), nota: nota === 'EJEMPLO' ? '' : nota };
  if (!/^IC /i.test(empresa)) { lbo.push({ ...v, empresa }); continue; }
  if (!v.fecha) { sinFecha.push(v); continue; }
  const plan = /Moratoria/i.test(concepto) && periodo === 'Agosto 2026' ? 'plan W907218' : '';
  const descripcion = [concepto, periodo, v.nota, plan].filter(Boolean).join(' · ');
  venc.push({ descripcion, fecha: v.fecha, importe: v.importe, estado: estado === 'Pagado' ? 'pagado' : 'pendiente' });
}

console.log({ ddjj: filas.length, porTipo: filas.reduce((a, f) => ({ ...a, [f.tipo]: (a[f.tipo] || 0) + 1 }), {}), vencimientos: venc.length, pendientes: venc.filter(v => v.estado === 'pendiente').length, lbo: lbo.length, sinFecha: sinFecha.length });

if (APLICAR) {
  const cols = (await db.all(`SELECT name FROM pragma_table_info('declaraciones_juradas')`)).map(c => c.name);
  if (!cols.includes('importe_determinado')) await db.run(`ALTER TABLE declaraciones_juradas ADD COLUMN importe_determinado REAL DEFAULT NULL`);
  if (!cols.includes('adjuntos')) await db.run(`ALTER TABLE declaraciones_juradas ADD COLUMN adjuntos TEXT DEFAULT ''`);
  for (const f of filas) {
    if (await db.get(`SELECT id FROM declaraciones_juradas WHERE tipo=? AND periodo=?`, [f.tipo, f.periodo])) continue;
    await db.run(`INSERT INTO declaraciones_juradas (tipo, periodo, vep, monto, fecha_pago, estado, notas, archivo_path, organismo, fecha_presentacion, fecha_vencimiento, saldo_a_favor, origen, extracto_linea_id, importe_determinado, adjuntos)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [f.tipo, f.periodo, f.vep || '', f.monto, f.fecha_pago || '', f.estado, f.notas.replace(/\$(\d+(?:\.\d{1,2})?)(?![\d.,]*\d)/g, (m, n) => '$' + pesos(Number(n))), `${DIR}/${f.pdf}`, f.organismo, f.pres, f.venc || '', f.aFavor, 'ddjj', f.linea || null, f.determinado, (f.adj || []).map(a => `${DIR}/${a}`).join(';')]);
  }
  for (const v of venc) {
    if (await db.get(`SELECT id FROM vencimientos_fiscales WHERE descripcion=? AND fecha_vencimiento=?`, [v.descripcion, v.fecha])) continue;
    await db.run(`INSERT INTO vencimientos_fiscales (descripcion, fecha_vencimiento, importe, estado) VALUES (?,?,?,?)`, [v.descripcion, v.fecha, v.importe, v.estado]);
  }
  console.log(await db.all(`SELECT (SELECT COUNT(*) FROM declaraciones_juradas WHERE periodo>='2025-12') ddjj, (SELECT COUNT(*) FROM vencimientos_fiscales) venc`));
}
fs.writeFileSync('datos/2026/bloque5.json', JSON.stringify({ aplicado: APLICAR, filas, venc, sinFecha, lbo }, null, 1));
process.exit(0);
