// Pendientes de la etapa 8: asiento de la línea "Suscripción al Periódico Acción" (2025) y estado de la 00000338.
import { db } from './comun.mjs';
import { sesion } from './api.mjs';
const api = await sesion();
const l = await db.get(`SELECT id, extracto_id, conciliado, asiento_id, cuenta_contable_id FROM extractos_lineas WHERE id=1`);
if (l && !l.asiento_id) console.log('línea 1:', JSON.stringify(await api(`/api/extractos/${l.extracto_id}/lineas/${l.id}`, 'PUT', { conciliado: true })));
const r = await db.run(`UPDATE facturas_emitidas SET estado='cobro_pendiente' WHERE numero='00000338' AND estado='vencida'`);
console.log('00000338 corregida:', r.rowsAffected);
