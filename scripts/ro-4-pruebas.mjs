// Respuestas de Ro (18/12), punto 4: anular la OP y el recibo de prueba del 18/12 con reverso de sus asientos.
import { db, lib } from './etapa9/comun.mjs';
const { anularOP } = lib('ordenes-pago');
const { reversarAsientosDe, puedeReversar } = lib('asientos-reverso');
const { audit } = lib('audit');
const motivo = 'Prueba de Ro del 18/12';

const op = await db.get(`SELECT id, estado FROM ordenes_pago WHERE numero='OP 2026-0001' AND origen='manual' AND proveedor_id=27`);
if (op?.estado === 'pagada') {
  const r = await anularOP(op.id, motivo, 'Ro (18/12)');
  if (!r.ok) throw new Error(r.error);
  await db.run(`UPDATE facturas_recibidas SET estado_pago='No Pagado' WHERE id=1607`);
}
const rc = await db.get(`SELECT id, anulado FROM recibos_cobro WHERE numero='RC-2026-001'`);
if (rc && !rc.anulado) {
  const bloqueo = await puedeReversar('recibo_cobro', rc.id);
  if (bloqueo) throw new Error(bloqueo);
  await reversarAsientosDe('recibo_cobro', rc.id, { motivo, usuario: 'Ro (18/12)' });
  await db.run(`UPDATE facturas_emitidas SET estado='cobro_pendiente' WHERE id=298 AND estado='cobrada'`);
  await db.run(`UPDATE recibos_cobro SET anulado=1 WHERE id=?`, [rc.id]);
  await audit('Ro (18/12)', 'anular', 'recibo_cobro', rc.id, { numero: 'RC-2026-001' }, { motivo });
}
console.log(await db.get(`SELECT estado, estado_pago, fecha_pago, numero_op FROM facturas_recibidas WHERE id=1607`));
console.log(await db.get(`SELECT estado, estado_cobro, fecha_cobro FROM facturas_emitidas WHERE id=298`));
console.log(await db.all(`SELECT id, referencia_tipo, reversa_de, reversado_por FROM asientos WHERE (referencia_tipo='orden_pago' AND referencia_id=?) OR (referencia_tipo='recibo_cobro' AND referencia_id=?)`, [op.id, rc.id]));
process.exit(0);
