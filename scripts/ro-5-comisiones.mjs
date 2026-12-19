// Respuestas de Ro (18/12), punto 5: comisiones. Regla 4% de lo cobrado desde 11/2026; marzo explicado.
import { db, lib } from './etapa9/comun.mjs';
const { comisionPorCobrado } = lib('comisiones');
const { audit } = lib('audit');

await db.get('SELECT 1'); // inicializa esquema
if (!(await db.get(`SELECT 1 FROM comisiones_config WHERE vigente_desde='2026-11'`))) {
  await db.run(`INSERT INTO comisiones_config (descripcion, pct_comision, reparto_igual, vigente_desde) VALUES (?,0.04,0,'2026-11')`,
    ['Desde 11/2026: 4% de lo efectivamente cobrado (sin IVA) de facturas Time Out emitidas desde 11/2026. Waciarz no cobra comisiones desde 06/2026.']);
}

// Marzo: vale lo facturado
await db.run(`UPDATE comisiones SET importe=357099.88, notas='FC ' || CASE empleado WHEN 'Diego Waciarz' THEN '410' ELSE '268' END || '. Se paga el % de lo efectivamente cobrado: vale lo facturado. La diferencia de $4.500 con la planilla ($361.599,88) queda explicada (Ro 18/12).' WHERE periodo='2026-03' AND factura_id IN (1134,1136)`);

const waciarz = await db.all(`SELECT periodo, importe, estado FROM comisiones WHERE empleado='Diego Waciarz' AND periodo>='2026-06' AND importe>0`);
if (waciarz.length) console.log('OJO Waciarz desde junio:', waciarz);

for (const periodo of ['2026-11', '2026-12']) {
  const c = await comisionPorCobrado(periodo);
  const nota = `4% de lo cobrado en el mes (${c.facturas.map(f => f.numero.replace(/^0+/, '')).join(', ')})${periodo === '2026-12' ? '. Parcial al 18/12' : ''}.`;
  const actual = await db.get(`SELECT id, importe FROM comisiones WHERE empleado='Leandro Dahlman' AND periodo=? AND estado='pendiente' AND factura_id IS NULL`, [periodo]);
  if (actual) await db.run(`UPDATE comisiones SET base_calculo=?, porcentaje=4, importe=?, notas=? WHERE id=?`, [c.base, c.importe, nota, actual.id]);
  else await db.run(`INSERT INTO comisiones (empleado, periodo, base_calculo, porcentaje, importe, estado, notas) VALUES ('Leandro Dahlman',?,?,4,?,'pendiente',?)`, [periodo, c.base, c.importe, nota]);
  await audit('Ro (18/12)', 'recalcular', 'comision', actual?.id ?? 0, { importe: actual?.importe ?? null }, { periodo, base: c.base, importe: c.importe });
  console.log(periodo, c.base, c.importe, nota);
}
console.log(await db.all(`SELECT periodo, empleado, base_calculo, importe, estado FROM comisiones WHERE periodo IN ('2026-03','2026-11','2026-12') ORDER BY periodo`));
process.exit(0);
