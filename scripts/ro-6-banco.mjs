// Respuestas de Ro (18/12), punto 6: recalcula enero-junio 2026 desde la apertura de julio (sin tocar saldos),
// ubica los débitos que faltan con el impuesto Ley 25.413 (0,6%) y concilia solo lo que tiene respaldo exacto.
import fs from 'node:fs';
import { db, red, pesos } from './etapa9/comun.mjs';

const ls = await db.all(`SELECT * FROM extractos_lineas WHERE extracto_id=4 ORDER BY id`);
const APERTURA_JULIO = 38879592.13, CIERRE_2025 = 23418251.19;
const neto = red(ls.reduce((a, l) => a + l.credito - l.debito, 0));
console.log('Apertura 01/01 recalculada', pesos(red(APERTURA_JULIO - neto)), '| diferencia contra cierre 2025', pesos(red(CIERRE_2025 - (APERTURA_JULIO - neto))));

const dias = new Map();
for (const l of ls) {
  const d = dias.get(l.fecha) || { deb: 0, cred: 0, impDeb: 0, saldo: 0 };
  if (/25\.413/.test(l.descripcion) && /s\/Debitos/i.test(l.descripcion)) d.impDeb += l.debito - l.credito;
  else if (!/25\.413/.test(l.descripcion)) { d.deb += l.debito; d.cred += l.credito; }
  d.saldo = l.saldo; d.neto = red((d.neto || 0) + l.credito - l.debito);
  dias.set(l.fecha, d);
}
let atras = APERTURA_JULIO - neto, faltaAcum = 0;
const csv = ['fecha;saldo_archivo;saldo_recalculado_desde_julio;debitos_que_faltan;saldo_con_los_faltantes'];
const porMes = {};
for (const [fecha, d] of dias) {
  atras = red(atras + d.neto);
  const dif = red(d.impDeb / 0.006 - d.deb);
  const falta = dif > 2000 ? Math.round(dif) : 0;
  faltaAcum += falta;
  const m = fecha.slice(0, 7);
  porMes[m] ||= { falta: 0, dias: [] };
  Object.assign(porMes[m], { archivo: d.saldo, atras, corregido: red(d.saldo - faltaAcum) });
  if (falta) { porMes[m].falta += falta; porMes[m].dias.push(`${fecha.slice(8)}/${fecha.slice(5, 7)} ${pesos(falta)}`); }
  csv.push([fecha, d.saldo, atras, falta || '', red(d.saldo - faltaAcum)].map(v => String(v).replace('.', ',')).join(';'));
}
fs.writeFileSync('docs/banco-2026-ene-jun-recalculo.csv', csv.join('\r\n') + '\r\n');
for (const [m, v] of Object.entries(porMes)) console.log(m, '| archivo', pesos(v.archivo), '| recalculado', pesos(v.atras), '| faltan', pesos(v.falta), '| con faltantes', pesos(v.corregido), '|', v.dias.join(', '));
console.log('total faltante', pesos(faltaAcum));

// Conciliación: importe y fecha exactos, con comprobante
let n = 0;
for (const [linea, numero] of [[2127, 'OP 2026-0063'], [2130, 'OP 2026-0064'], [2424, 'OP 2026-0152'], [2779, 'OP 2026-0278']]) {
  const op = await db.get(`SELECT id, importe_neto, fecha, comprobante_path, linea_extracto_id FROM ordenes_pago WHERE numero=? AND estado='pagada'`, [numero]);
  const l = ls.find(x => x.id === linea);
  if (!op || l.conciliado || op.linea_extracto_id) continue;
  if (Math.abs(l.debito - op.importe_neto) > 0.01 || l.fecha !== op.fecha || !op.comprobante_path) throw new Error(`${numero} no cruza`);
  await db.run(`UPDATE extractos_lineas SET conciliado=1, referencia_tipo='orden_pago', referencia_id=? WHERE id=?`, [op.id, linea]);
  await db.run(`UPDATE ordenes_pago SET linea_extracto_id=? WHERE id=?`, [linea, op.id]);
  n++;
}
const banco = (await db.get(`SELECT cuenta_contable_id c FROM cuentas_bancarias WHERE id=13`)).c;
for (const id of [127, 128]) {
  const dj = await db.get(`SELECT periodo, monto, fecha_pago, extracto_linea_id FROM declaraciones_juradas WHERE id=?`, [id]);
  const l = ls.find(x => x.id === dj.extracto_linea_id);
  if (l.conciliado || l.asiento_id) continue;
  if (Math.abs(l.debito - dj.monto) > 0.01 || l.fecha !== dj.fecha_pago || !l.cuenta_contable_id || !banco) throw new Error(`VEP ${id} no cruza`);
  const a = Number((await db.run(`INSERT INTO asientos (fecha, descripcion, tipo, referencia_id, referencia_tipo, anio, mes, estado) VALUES (?,?,'conciliacion_bancaria',?,'extracto_linea',2026,?,'borrador')`,
    [l.fecha, `Conciliación bancaria: VEP SICORE ${dj.periodo}`, l.id, Number(l.fecha.slice(5, 7))])).lastInsertRowid);
  await db.run(`INSERT INTO asientos_lineas (asiento_id,cuenta_id,descripcion,debe,haber) VALUES (?,?,?,?,0)`, [a, l.cuenta_contable_id, `SICORE ${dj.periodo}`, l.debito]);
  await db.run(`INSERT INTO asientos_lineas (asiento_id,cuenta_id,descripcion,debe,haber) VALUES (?,?,?,0,?)`, [a, banco, `SICORE ${dj.periodo}`, l.debito]);
  await db.run(`UPDATE extractos_lineas SET conciliado=1, asiento_id=?, observaciones=? WHERE id=?`, [a, `VEP SICORE ${dj.periodo}`, l.id]);
  n++;
}
console.log('conciliadas ahora:', n, '| sin conciliar ene-jun:', (await db.get(`SELECT COUNT(*) n FROM extractos_lineas WHERE extracto_id=4 AND conciliado=0`)).n);
process.exit(0);
