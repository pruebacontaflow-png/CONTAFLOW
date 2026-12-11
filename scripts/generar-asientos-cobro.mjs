/**
 * Genera asientos de cobro para las 134 facturas emitidas cobradas.
 * Asiento: Debe banco (11154) / Haber Deudores por Ventas (11301)
 * Usa fecha_cobro de la factura emitida.
 * Si ya existe un asiento de cobro para la FE, lo saltea.
 */
import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

async function getParam(clave) {
  const r = await c.execute('SELECT valor FROM parametros WHERE clave = ?', [clave]);
  return r.rows.length ? String(r.rows[0][0]) : null;
}
async function getCuentaId(clave) {
  const codigo = await getParam(clave);
  if (!codigo) throw new Error(`Parametro no encontrado: ${clave}`);
  const r = await c.execute('SELECT id FROM plan_cuentas WHERE codigo = ? AND activo = 1', [codigo]);
  if (!r.rows.length) throw new Error(`Cuenta no encontrada: codigo=${codigo} (clave=${clave})`);
  return Number(r.rows[0][0]);
}

const cBanco    = await getCuentaId('cuenta_banco_default');
const cDeudores = await getCuentaId('cuenta_creditos_clientes');
console.log(`Cuentas: Banco id=${cBanco}, Deudores id=${cDeudores}`);

// Traer FE cobradas con fecha_cobro
const fes = await c.execute(`
  SELECT id, numero, tipo_comprobante, importe_total, fecha_cobro, fecha_emision
  FROM facturas_emitidas
  WHERE estado = 'cobrada' AND fecha_cobro IS NOT NULL AND fecha_cobro != ''
  ORDER BY fecha_cobro
`);
console.log(`FE cobradas a procesar: ${fes.rows.length}`);

let generados = 0, saltados = 0, errores = 0;

for (const row of fes.rows) {
  const id = Number(row[0]), nro = row[1], tipo = row[2];
  const total = Number(row[3]), fechaCobro = String(row[4]);

  // Verificar si ya existe asiento de cobro
  const exist = await c.execute(
    `SELECT id FROM asientos WHERE referencia_id = ? AND referencia_tipo = 'factura_emitida' AND tipo = 'cobro'`,
    [id]
  );
  if (exist.rows.length) { saltados++; continue; }

  const anio = fechaCobro.slice(0, 4);
  const mes  = fechaCobro.slice(5, 7);
  const desc = `Cobro ${tipo} ${nro}`;

  try {
    const ins = await c.execute(
      `INSERT INTO asientos (fecha, descripcion, tipo, estado, referencia_id, referencia_tipo, anio, mes)
       VALUES (?, ?, 'cobro', 'borrador', ?, 'factura_emitida', ?, ?)`,
      [fechaCobro, desc, id, anio, mes]
    );
    const asientoId = Number(ins.lastInsertRowid);
    // Debe banco / Haber deudores
    await c.execute(`INSERT INTO asientos_lineas (asiento_id, cuenta_id, debe, haber, descripcion) VALUES (?, ?, ?, 0, ?)`, [asientoId, cBanco, total, desc]);
    await c.execute(`INSERT INTO asientos_lineas (asiento_id, cuenta_id, debe, haber, descripcion) VALUES (?, ?, 0, ?, ?)`, [asientoId, cDeudores, total, desc]);
    generados++;
  } catch (e) {
    console.log(`  ERROR FE ${id}: ${e.message}`);
    errores++;
  }
}

console.log(`\n=== Resultado ===`);
console.log(`Asientos cobro generados: ${generados}`);
console.log(`Saltados (ya existían): ${saltados}`);
console.log(`Errores: ${errores}`);

// Resumen final
const total = await c.execute(`SELECT COUNT(*) FROM asientos WHERE tipo='cobro' AND referencia_tipo='factura_emitida'`);
console.log(`Total asientos cobro FE en DB: ${total.rows[0][0]}`);
