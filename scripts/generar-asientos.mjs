/**
 * Genera asientos contables para todos los movimientos existentes:
 * - Facturas recibidas → Debe Gastos / Debe IVA CF / Haber Proveedores
 * - Facturas emitidas  → Debe Clientes / Haber Ventas / Haber IVA DF
 * - Órdenes de pago   → Debe Proveedores / Haber Banco / Haber Retenciones
 *
 * Estado: 'borrador' (a validar con la contadora).
 * No genera si ya existe un asiento para ese comprobante.
 * Si no encuentra cuenta, agrega a lista de pendientes (no inventa).
 */
import { createClient } from '@libsql/client';

const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function getCuenta(clave) {
  const p = await c.execute('SELECT valor FROM parametros WHERE clave=?', [clave]);
  if (!p.rows.length) return null;
  const r = await c.execute('SELECT id FROM plan_cuentas WHERE codigo=? AND activo=1', [String(p.rows[0][0])]);
  return r.rows.length ? Number(r.rows[0][0]) : null;
}

function periodo(fecha) {
  const d = new Date(String(fecha));
  return { anio: d.getFullYear(), mes: d.getMonth() + 1 };
}

async function insertarAsiento(fecha, desc, tipo, refId, refTipo, lineas) {
  // Verificar que no exista
  const ex = await c.execute(
    'SELECT id FROM asientos WHERE referencia_id=? AND referencia_tipo=?',
    [refId, refTipo]
  );
  if (ex.rows.length) return 'ya_existe';

  // Validar partida doble — ajustar última línea debe/haber para absorber diferencia de redondeo
  const debe  = lineas.reduce((s, l) => s + (l.debe || 0), 0);
  const haber = lineas.reduce((s, l) => s + (l.haber || 0), 0);
  const diff  = parseFloat((haber - debe).toFixed(2));
  if (Math.abs(diff) > 0.10) return `desbalanceado debe=${debe.toFixed(2)} haber=${haber.toFixed(2)} diff=${diff}`;
  // Absorber centavos: ajustar la primera línea de debe o haber
  if (Math.abs(diff) > 0.001) {
    if (diff > 0) lineas[0].debe = parseFloat((lineas[0].debe + diff).toFixed(2));
    else          lineas[lineas.length-1].haber = parseFloat((lineas[lineas.length-1].haber + Math.abs(diff)).toFixed(2));
  }

  const { anio, mes } = periodo(fecha);

  const r = await c.execute(
    `INSERT INTO asientos (fecha,descripcion,tipo,referencia_id,referencia_tipo,anio,mes,estado)
     VALUES (?,?,?,?,?,?,?,'borrador')`,
    [String(fecha), String(desc), tipo, refId, refTipo, anio, mes]
  );
  const asientoId = Number(r.lastInsertRowid);
  for (const l of lineas) {
    await c.execute(
      'INSERT INTO asientos_lineas (asiento_id,cuenta_id,descripcion,debe,haber) VALUES (?,?,?,?,?)',
      [asientoId, l.cid, l.desc || '', l.debe || 0, l.haber || 0]
    );
  }
  return 'ok';
}

// ─── Cargar cuentas ───────────────────────────────────────────────────────────

const [cGastos, cIvaCredito, cProveedores, cClientes, cVentas, cIvaDebito, cBanco, cRetenciones] = await Promise.all([
  getCuenta('cuenta_gastos_default'),
  getCuenta('cuenta_iva_credito'),
  getCuenta('cuenta_proveedores'),
  getCuenta('cuenta_creditos_clientes'),
  getCuenta('cuenta_ventas_default'),
  getCuenta('cuenta_iva_debito'),
  getCuenta('cuenta_banco_default'),
  getCuenta('cuenta_retenciones_pagar'),
]);

console.log('Cuentas resueltas:', { cGastos, cIvaCredito, cProveedores, cClientes, cVentas, cIvaDebito, cBanco, cRetenciones });

const pendientes = [];
let ok = 0, yaExiste = 0, sinCuenta = 0;

// ─── 1. Facturas recibidas ────────────────────────────────────────────────────

if (!cGastos || !cIvaCredito || !cProveedores) {
  console.log('SKIP facturas recibidas: falta cuenta');
} else {
  const facturas = await c.execute(`
    SELECT fr.*, p.razon_social as proveedor_nombre
    FROM facturas_recibidas fr
    LEFT JOIN proveedores p ON p.id = fr.proveedor_id
    WHERE fr.estado NOT IN ('anulada','anulada_nc','rechazada')
    AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fr.id AND a.referencia_tipo='factura_recibida')
    ORDER BY fr.fecha_emision
  `);
  console.log(`\nFacturas recibidas a procesar: ${facturas.rows.length}`);

  for (const f of facturas.rows) {
    const neto  = Number(f[facturas.columns.indexOf('importe_neto')])  || 0;
    const iva   = Number(f[facturas.columns.indexOf('importe_iva')])   || 0;
    const total = Number(f[facturas.columns.indexOf('importe_total')]) || 0;
    const fecha = String(f[facturas.columns.indexOf('fecha_emision')]);
    const id    = Number(f[facturas.columns.indexOf('id')]);
    const tipo  = String(f[facturas.columns.indexOf('tipo_comprobante')] || '');
    const nro   = String(f[facturas.columns.indexOf('numero')] || '');
    const prov  = String(f[facturas.columns.indexOf('proveedor_nombre')] || '');

    if (!fecha || isNaN(new Date(fecha).getTime())) {
      pendientes.push({ tipo: 'fr', id, razon: 'fecha inválida' });
      sinCuenta++;
      continue;
    }

    const lineas = [
      { cid: cGastos,      desc: `Gasto ${tipo}-${nro}`, debe: neto,  haber: 0 },
      { cid: cIvaCredito,  desc: 'IVA CF',                debe: iva,   haber: 0 },
      { cid: cProveedores, desc: `Proveedor ${prov}`,     debe: 0,     haber: total },
    ].filter(l => l.debe > 0 || l.haber > 0);

    // Si IVA es 0, solo gastos y proveedores (el neto = total)
    const lineasFinal = iva > 0
      ? lineas
      : [
          { cid: cGastos,      desc: `Gasto ${tipo}-${nro}`, debe: total, haber: 0 },
          { cid: cProveedores, desc: `Proveedor ${prov}`,     debe: 0,     haber: total },
        ];

    const r = await insertarAsiento(fecha, `Compra ${tipo}-${nro} ${prov}`, 'historico_compra', id, 'factura_recibida', lineasFinal);
    if (r === 'ok') ok++;
    else if (r === 'ya_existe') yaExiste++;
    else { pendientes.push({ tipo: 'fr', id, nro, razon: r }); sinCuenta++; }
  }
  console.log(`FR: ok=${ok} ya_existen=${yaExiste} pendientes=${sinCuenta}`);
}

// ─── 2. Facturas emitidas ─────────────────────────────────────────────────────

let okFE = 0, skFE = 0;
if (!cClientes || !cVentas || !cIvaDebito) {
  console.log('SKIP facturas emitidas: falta cuenta');
} else {
  const facturas = await c.execute(`
    SELECT fe.*, cl.razon_social as cliente_nombre
    FROM facturas_emitidas fe
    LEFT JOIN clientes cl ON cl.id = fe.cliente_id
    WHERE fe.estado NOT IN ('anulada')
    AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fe.id AND a.referencia_tipo='factura_emitida')
    ORDER BY fe.fecha_emision
  `);
  console.log(`\nFacturas emitidas a procesar: ${facturas.rows.length}`);

  for (const f of facturas.rows) {
    const neto  = Number(f[facturas.columns.indexOf('importe_neto')])  || 0;
    const iva   = Number(f[facturas.columns.indexOf('importe_iva')])   || 0;
    const total = Number(f[facturas.columns.indexOf('importe_total')]) || 0;
    const fecha = String(f[facturas.columns.indexOf('fecha_emision')]);
    const id    = Number(f[facturas.columns.indexOf('id')]);
    const tipo  = String(f[facturas.columns.indexOf('tipo_comprobante')] || '');
    const nro   = String(f[facturas.columns.indexOf('numero')] || '');
    const cli   = String(f[facturas.columns.indexOf('cliente_nombre')] || '');

    if (!fecha || isNaN(new Date(fecha).getTime())) {
      pendientes.push({ tipo: 'fe', id, razon: 'fecha inválida' });
      skFE++; continue;
    }

    const lineas = [
      { cid: cClientes,   desc: `Crédito ${cli}`, debe: total, haber: 0 },
      { cid: cVentas,     desc: `Venta ${tipo}-${nro}`, debe: 0, haber: neto },
      { cid: cIvaDebito,  desc: 'IVA DF', debe: 0, haber: iva },
    ];
    const lineasFinal = iva > 0 ? lineas : [
      { cid: cClientes, desc: `Crédito ${cli}`, debe: total, haber: 0 },
      { cid: cVentas,   desc: `Venta ${tipo}-${nro}`, debe: 0, haber: total },
    ];

    const r = await insertarAsiento(fecha, `Venta ${tipo}-${nro} ${cli}`, 'historico_venta', id, 'factura_emitida', lineasFinal);
    if (r === 'ok') okFE++;
    else { pendientes.push({ tipo: 'fe', id, nro, razon: r }); skFE++; }
  }
  console.log(`FE: ok=${okFE} pendientes=${skFE}`);
}

// ─── 3. Órdenes de pago ───────────────────────────────────────────────────────

let okOP = 0, skOP = 0;
if (!cProveedores || !cBanco || !cRetenciones) {
  console.log('SKIP OPs: falta cuenta');
} else {
  const ops = await c.execute(`
    SELECT op.*, p.razon_social as proveedor_nombre
    FROM ordenes_pago op
    LEFT JOIN proveedores p ON p.id = op.proveedor_id
    WHERE op.estado IN ('emitida','pagada')
    AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=op.id AND a.referencia_tipo='orden_pago')
    ORDER BY op.fecha
  `);
  console.log(`\nÓrdenes de pago a procesar: ${ops.rows.length}`);

  for (const op of ops.rows) {
    const bruto = Number(op[ops.columns.indexOf('importe_bruto')]) || 0;
    const neto  = Number(op[ops.columns.indexOf('importe_neto')])  || 0;
    const ret   = Number(op[ops.columns.indexOf('total_retenciones')]) || 0;
    const fecha = String(op[ops.columns.indexOf('fecha')]);
    const id    = Number(op[ops.columns.indexOf('id')]);
    const nro   = String(op[ops.columns.indexOf('numero')] || '');
    const prov  = String(op[ops.columns.indexOf('proveedor_nombre')] || '');

    if (!fecha || isNaN(new Date(fecha).getTime())) {
      pendientes.push({ tipo: 'op', id, razon: 'fecha inválida' });
      skOP++; continue;
    }

    // Recalcular neto a partir de bruto - ret para garantizar balance
    const netoCalc = parseFloat((bruto - ret).toFixed(2));
    const lineas = [
      { cid: cProveedores, desc: `Cancelación prov ${prov}`, debe: bruto, haber: 0 },
      { cid: cBanco,       desc: `Egreso OP ${nro}`,         debe: 0, haber: netoCalc },
    ];
    if (ret > 0.01) {
      lineas.push({ cid: cRetenciones, desc: 'Retenciones OP', debe: 0, haber: ret });
    }

    const r = await insertarAsiento(fecha, `Pago OP ${nro} ${prov}`, 'historico_pago', id, 'orden_pago', lineas);
    if (r === 'ok') okOP++;
    else { pendientes.push({ tipo: 'op', id, nro, razon: r }); skOP++; }
  }
  console.log(`OP: ok=${okOP} pendientes=${skOP}`);
}

// ─── Resumen ──────────────────────────────────────────────────────────────────

const totalAsientos = await c.execute('SELECT COUNT(*) FROM asientos');
console.log('\n=== RESUMEN ===');
console.log('Asientos generados: FR', ok, '/ FE', okFE, '/ OP', okOP);
console.log('Total asientos en DB:', String(totalAsientos.rows[0][0]));

if (pendientes.length > 0) {
  console.log('\n=== PENDIENTES SIN ASIENTO ===');
  pendientes.slice(0, 20).forEach(p => console.log(' ', JSON.stringify(p)));
  if (pendientes.length > 20) console.log('  ... y', pendientes.length - 20, 'más');
}
