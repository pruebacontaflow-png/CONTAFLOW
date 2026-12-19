// Bloque 1: analiza los dos extractos 2026 y prepara el archivo enero–junio.
import fs from 'fs';
import path from 'path';
import { XLSX, ORIGEN, lib, red, pesos } from './comun.mjs';
const { parseExtracto } = lib('extracto-parser');
const A = 'BANCO IT CLICK/Banco Credicoop 2026 IT CLICK.xlsx';
const B = 'BANCO IT CLICK/Extracto bancario - Julio a Noviembre de 2026 - IT CLICK VIDEO SA.xlsx';
const leer = f => parseExtracto(fs.readFileSync(path.join(ORIGEN, f))).lineas;
const a = leer(A), b = leer(B);

function cadena(nombre, ls, inicial) {
  let saldo = inicial ?? red(ls[0].saldo + ls[0].debito - ls[0].credito);
  console.log(`== ${nombre}: ${ls.length} líneas ${ls[0].fecha} a ${ls.at(-1).fecha}, saldo inicial ${pesos(saldo)}`);
  const saltos = [];
  let prev = '';
  for (const l of ls) {
    const calc = red(saldo - l.debito + l.credito);
    if (Math.abs(calc - l.saldo) > 0.011) saltos.push(`${l.fecha} ${l.descripcion.slice(0, 50)} | esperado ${pesos(calc)} dice ${pesos(l.saldo)}`);
    if (l.fecha < prev) saltos.push(`FUERA DE ORDEN ${l.fecha} después de ${prev}`);
    saldo = l.saldo; prev = l.fecha;
  }
  console.log(`saldo final ${pesos(saldo)}; saltos ${saltos.length}`);
  saltos.slice(0, 15).forEach(s => console.log('  ', s));
  return saldo;
}
const ene = a.filter(l => l.fecha < '2026-07-01');
const finJunio = cadena('Archivo anual, enero a junio', ene, 23418251.19);
cadena('Archivo julio a noviembre', b, finJunio);

// Julio en los dos archivos
const clave = l => `${l.fecha}|${l.debito}|${l.credito}|${l.saldo}`;
const ja = a.filter(l => l.fecha.startsWith('2026-07')), jb = b.filter(l => l.fecha.startsWith('2026-07'));
const sb = new Set(jb.map(clave)), sa = new Set(ja.map(clave));
const soloA = ja.filter(l => !sb.has(clave(l))), soloB = jb.filter(l => !sa.has(clave(l)));
console.log(`== Julio: anual ${ja.length}, jul-nov ${jb.length}; solo anual ${soloA.length}, solo jul-nov ${soloB.length}`);
for (const [n, ls] of [['solo anual', soloA], ['solo jul-nov', soloB]]) ls.slice(0, 12).forEach(l => console.log(`  ${n}: ${l.fecha} D ${l.debito} C ${l.credito} S ${l.saldo} ${l.descripcion.slice(0, 60)}`));
const otros = a.filter(l => l.fecha >= '2026-08-01');
console.log('Líneas del archivo anual posteriores a julio:', otros.length, '| fechas fuera de 2026:', a.concat(b).filter(l => !l.fecha.startsWith('2026')).length);

// Archivo enero–junio con las mismas columnas que el original
const wb = XLSX.read(fs.readFileSync(path.join(ORIGEN, A)), { type: 'buffer' });
const m = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true });
const { normalizeDate } = lib('extracto-parser');
const filas = [m[0], ...m.slice(1).filter(r => { const f = normalizeDate(r[0]); return f && f < '2026-07-01'; })];
const out = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(out, XLSX.utils.aoa_to_sheet(filas), 'Enero-Junio 2026');
fs.mkdirSync('datos/2026/bancos', { recursive: true });
XLSX.writeFile(out, 'datos/2026/bancos/Credicoop enero-junio 2026.xlsx');
fs.copyFileSync(path.join(ORIGEN, B), 'datos/2026/bancos/Credicoop julio-noviembre 2026.xlsx');
const p = parseExtracto(fs.readFileSync('datos/2026/bancos/Credicoop enero-junio 2026.xlsx')).lineas;
console.log('Archivo preparado:', p.length, 'líneas; igual al filtrado:', JSON.stringify(p) === JSON.stringify(ene.map(l => ({ ...l, hoja: 'Enero-Junio 2026' }))));
