/**
 * Regenera asientos de facturas_recibidas usando la cuenta del proveedor.
 * - Si el proveedor tiene cuenta_contable_id: genera asiento con esa cuenta.
 * - Si NO tiene cuenta: no genera asiento (queda en pendientes).
 * Borra primero todos los asientos de tipo factura_recibida, luego los regenera.
 */
import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

// Cuentas de IVA y Proveedores desde parametros
async function getParam(clave) {
  const r = await c.execute('SELECT valor FROM parametros WHERE clave = ?', [clave]);
  return r.rows.length ? r.rows[0][0] : null;
}
async function getCuentaId(clave) {
  const codigo = await getParam(clave);
  if (!codigo) throw new Error(`Parametro no encontrado: ${clave}`);
  const r = await c.execute('SELECT id FROM plan_cuentas WHERE codigo = ? AND activo = 1', [codigo]);
  if (!r.rows.length) throw new Error(`Cuenta no encontrada en plan_cuentas: codigo=${codigo} (clave=${clave})`);
  return Number(r.rows[0][0]);
}

const ivaId = await getCuentaId('cuenta_iva_credito');
const provId = await getCuentaId('cuenta_proveedores');
console.log(`Cuentas: IVA CF id=${ivaId}, Proveedores id=${provId}`);

// Borrar todos los asientos de facturas_recibidas
const asBorrar = await c.execute("SELECT id FROM asientos WHERE referencia_tipo = 'factura_recibida'");
const ids = asBorrar.rows.map(r => Number(r[0]));
console.log(`Borrando ${ids.length} asientos de FR...`);
if (ids.length > 0) {
  // Borrar lineas y luego asientos
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const ph = chunk.map(() => '?').join(',');
    await c.execute(`DELETE FROM asientos_lineas WHERE asiento_id IN (${ph})`, chunk);
  }
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const ph = chunk.map(() => '?').join(',');
    await c.execute(`DELETE FROM asientos WHERE id IN (${ph})`, chunk);
  }
  console.log('Asientos de FR borrados.');
}

// Traer todas las FR activas con su proveedor y cuenta
const frs = await c.execute(`
  SELECT fr.id, fr.numero, fr.tipo_comprobante, fr.fecha_emision,
         fr.importe_neto, fr.importe_iva, fr.importe_total, fr.proveedor_id,
         p.razon_social, p.cuenta_contable_id,
         pc.codigo as cuenta_codigo, pc.nombre as cuenta_nombre
  FROM facturas_recibidas fr
  JOIN proveedores p ON p.id = fr.proveedor_id
  LEFT JOIN plan_cuentas pc ON pc.id = p.cuenta_contable_id
  WHERE fr.estado NOT IN ('anulada', 'anulada_nc', 'rechazada')
  ORDER BY fr.fecha_emision
`);

console.log(`\nTotal FR a procesar: ${frs.rows.length}`);

let generados = 0, pendientes = 0, errores = 0;
const listaPendientes = [];

for (const row of frs.rows) {
  const id = Number(row[0]), nro = row[1], tipo = row[2], fecha = row[3];
  const netoStr = row[4], ivaStr = row[5], totalStr = row[6];
  const provId2 = row[7], razon = row[8], cuentaContableId = row[9];
  const cuentaCodigo = row[10], cuentaNombre = row[11];
  const neto   = Number(netoStr  ?? 0);
  const iva    = Number(ivaStr   ?? 0);
  const total  = Number(totalStr ?? 0);

  if (!cuentaContableId) {
    pendientes++;
    listaPendientes.push({ id, nro, tipo, proveedor: razon });
    continue;
  }

  const cuentaGastoId = Number(cuentaContableId);
  const desc = `Compra ${tipo} ${nro} ${(razon ?? '').slice(0, 40)}`;

  try {
    let lineas;
    if (iva > 0.01) {
      // Con IVA: Debe gastos + Debe IVA CF / Haber Proveedores
      const diff = parseFloat((total - neto - iva).toFixed(2));
      lineas = [
        { cuentaId: cuentaGastoId, debe: parseFloat((neto + (diff < 0 ? diff : 0)).toFixed(2)), haber: 0 },
        { cuentaId: ivaId,         debe: parseFloat((iva  + (diff > 0 ? diff : 0)).toFixed(2)), haber: 0 },
        { cuentaId: provId,        debe: 0,                                                      haber: total },
      ];
    } else {
      // Sin IVA: Debe gastos / Haber Proveedores
      lineas = [
        { cuentaId: cuentaGastoId, debe: total, haber: 0 },
        { cuentaId: provId,        debe: 0,     haber: total },
      ];
    }

    // Verificar balance
    const sumDebe  = lineas.reduce((s, l) => s + l.debe,  0);
    const sumHaber = lineas.reduce((s, l) => s + l.haber, 0);
    const diff2 = parseFloat((sumDebe - sumHaber).toFixed(2));
    if (Math.abs(diff2) > 0.10) {
      errores++;
      console.log(`  SKIP FR ${id} ${nro}: desbalance $${diff2}`);
      listaPendientes.push({ id, nro, tipo, proveedor: razon, razon: `desbalance ${diff2}` });
      continue;
    }
    // Absorber redondeo residual
    if (Math.abs(diff2) > 0) {
      lineas[lineas.length - 1].haber = parseFloat((lineas[lineas.length - 1].haber + diff2).toFixed(2));
    }

    const anio = String(fecha ?? '').slice(0, 4);
    const mes  = String(fecha ?? '').slice(5, 7);
    const ins = await c.execute(
      `INSERT INTO asientos (fecha, descripcion, tipo, estado, referencia_id, referencia_tipo, anio, mes)
       VALUES (?, ?, 'compra', 'borrador', ?, 'factura_recibida', ?, ?)`,
      [fecha, desc, id, anio, mes]
    );
    const asientoId = Number(ins.lastInsertRowid);
    for (const l of lineas) {
      await c.execute(
        `INSERT INTO asientos_lineas (asiento_id, cuenta_id, debe, haber, descripcion) VALUES (?, ?, ?, ?, ?)`,
        [asientoId, l.cuentaId, l.debe, l.haber, desc]
      );
    }
    generados++;
  } catch (e) {
    errores++;
    console.log(`  ERROR FR ${id}: ${e.message}`);
  }
}

console.log(`\n=== Resultado ===`);
console.log(`Asientos generados: ${generados}`);
console.log(`Sin cuenta (pendientes): ${pendientes}`);
console.log(`Errores/skip: ${errores}`);

if (listaPendientes.length > 0) {
  console.log(`\nPrimeros 20 pendientes:`);
  listaPendientes.slice(0, 20).forEach(p => console.log(`  FR ${p.id} ${p.nro} - ${p.proveedor}${p.razon ? ' [' + p.razon + ']' : ''}`));
}
