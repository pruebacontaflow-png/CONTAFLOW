// Punto 1: cuenta contable a los proveedores de la solapa "Con cuenta en maestro". Sin --aplicar solo muestra.
import { db, APLICAR, hoja, libAsientos, EXCEL_CUENTAS, CUENTAS_PASIVO, txt, soloDigitos } from './comun.mjs';

const filas = hoja(EXCEL_CUENTAS, 'Con cuenta en maestro').slice(1).filter(f => f[0]);
const { regenerarAsientosProveedor } = APLICAR ? libAsientos() : {};
let asignados = 0, asientos = 0, errores = 0;
for (const [id, nombre, cuit, , codigo] of filas) {
  const p = (await db.execute({ sql: 'SELECT id, cuit, razon_social, cuenta_contable_id FROM proveedores WHERE id=?', args: [id] })).rows[0];
  if (!p || soloDigitos(p.cuit) !== soloDigitos(cuit)) { console.log('NO COINCIDE ID/CUIT', id, nombre, cuit, p?.cuit); errores++; continue; }
  if (CUENTAS_PASIVO.includes(txt(codigo))) { console.log('PENDIENTE (pasivo)', id, nombre, codigo); continue; }
  const c = (await db.execute({ sql: 'SELECT id FROM plan_cuentas WHERE codigo=? AND activo=1', args: [txt(codigo)] })).rows[0];
  if (!c) { console.log('CUENTA INEXISTENTE', nombre, codigo); errores++; continue; }
  if (p.cuenta_contable_id && Number(p.cuenta_contable_id) !== Number(c.id)) { console.log('YA TIENE OTRA CUENTA', nombre); continue; }
  asignados++;
  if (!APLICAR) continue;
  await db.execute({ sql: 'UPDATE proveedores SET cuenta_contable_id=? WHERE id=?', args: [c.id, id] });
  const r = await regenerarAsientosProveedor(Number(id)); // misma función que la pantalla de Proveedores
  asientos += r.generados; errores += r.errores;
  console.log('OK', id, nombre, codigo, 'asientos', r.generados);
}
console.log({ filas: filas.length, asignados, asientos, errores, aplicado: APLICAR });
