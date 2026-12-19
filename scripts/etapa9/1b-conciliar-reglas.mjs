// Bloque 1: concilia las líneas 2026 que toman las reglas (y las comisiones que marca Ro) y genera sus asientos.
import { db } from './comun.mjs';
import { sesion } from './api.mjs';
const api = await sesion();
const comisiones = (await db.get(`SELECT id FROM plan_cuentas WHERE codigo='42701'`)).id;
const lineas = await db.all(`
  SELECT l.id, l.extracto_id, l.cuenta_contable_id, l.descripcion, l.comentario FROM extractos_lineas l
  JOIN extractos_bancarios e ON e.id=l.extracto_id
  WHERE e.fecha_desde >= '2026-01-01' AND l.conciliado=0 AND l.asiento_id IS NULL
    AND (l.descripcion LIKE '%Comision%' OR l.descripcion LIKE '%Impuesto Ley 25.413%' OR l.descripcion LIKE '%SIRCREB%'
         OR l.comentario LIKE 'Comisi_n Bancaria')`);
let ok = 0; const fallas = [];
for (const l of lineas) {
  const body = { conciliado: true };
  if (!l.cuenta_contable_id) body.cuenta_contable_id = comisiones;
  const r = await api(`/api/extractos/${l.extracto_id}/lineas/${l.id}`, 'PUT', body);
  if (r.status === 200 && r.asiento_id) ok++; else fallas.push({ id: l.id, status: r.status, aviso: r.aviso || r.error });
}
console.log('líneas:', lineas.length, 'con asiento:', ok, 'fallas:', fallas.length, JSON.stringify(fallas.slice(0, 5)));
