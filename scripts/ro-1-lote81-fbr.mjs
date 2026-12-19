// Respuestas de Ro (18/12), punto 1: lote 81 y retención de más a FBR. Sin --aplicar solo muestra.
import { db, lib, APLICAR, red } from './etapa9/comun.mjs';

const op = await db.get(`SELECT * FROM ordenes_pago WHERE numero='OP 2026-0549' AND proveedor_id=61`);
const f = await db.get(`SELECT * FROM facturas_recibidas WHERE id=1613`);
const cibeira = await db.all(`SELECT id, factura_id, importe FROM lotes_pago_items WHERE lote_id=81 AND factura_id IN (709,710,772,773)`);
if (!op || op.estado !== 'pagada' || cibeira.length !== 4) { console.log('Ya aplicado o los datos cambiaron', op?.estado, cibeira.length); process.exit(0); }
console.log({ anular: op.numero, neto: op.importe_neto, sacar: cibeira.length });
if (!APLICAR) process.exit(0);

const { anularOP, registrarPago } = lib('ordenes-pago');
const r = await anularOP(op.id, 'Retención practicada de más: el 2% de toda la factura 00000316 ya se había retenido en la OP 2026-0530. Se rehace sin retención.', 'Ro (18/12)');
if (!r.ok) throw new Error(r.error);

const ult = await db.get(`SELECT MAX(CAST(substr(numero,9) AS INTEGER)) n FROM ordenes_pago WHERE numero LIKE 'OP 2026-%'`);
const numero = `OP 2026-${String(Number(ult.n) + 1).padStart(4, '0')}`;
const pagado = red(op.importe_neto);
const ins = await db.run(
  `INSERT INTO ordenes_pago (numero, fecha, proveedor_id, importe_bruto, total_retenciones, importe_neto, cuenta_bancaria_id, estado, observaciones,
     comprobante_path, comprobante_paths, concepto, cuit_proveedor, nombre_en_banco, origen, medio_pago)
   VALUES (?,?,?,?,0,?,?,'pagada',?,?,?,?,?,?,?,?)`,
  [numero, op.fecha, op.proveedor_id, pagado, pagado, op.cuenta_bancaria_id, `Reemplaza a ${op.numero} (anulada). Importe transferido según OP Tango 654; falta el extracto de diciembre.`,
   op.comprobante_path, op.comprobante_paths, op.concepto, op.cuit_proveedor, op.nombre_en_banco, op.origen, op.medio_pago]);
const id = Number(ins.lastInsertRowid);
await db.run(`INSERT INTO ordenes_pago_items (orden_pago_id, factura_id, importe, descripcion) VALUES (?,?,?,'Saldo FC 00000316 (pago parcial)')`, [id, f.id, pagado]);
const pago = await registrarPago(id);

await db.run(`DELETE FROM lotes_pago_items WHERE lote_id=81 AND factura_id IN (709,710,772,773)`);
const prov = await db.get(`SELECT razon_social, cuit, cbu FROM proveedores WHERE id=?`, [f.proveedor_id]);
const saldo = red(f.importe_total - 10247933.89 - pagado);
await db.run(
  `INSERT INTO lotes_pago_items (lote_id, factura_id, importe, descripcion, proveedor, comprobante, cbu, cuit, fecha_factura, proveedor_id, sin_retencion)
   VALUES (81,?,?,?,?,?,?,?,?,?,1)`,
  [f.id, saldo, 'Saldo FC 00000316: retención de Ganancias practicada de más en el 2º pago', prov.razon_social, `${f.tipo_comprobante} 00001-${f.numero}`,
   prov.cbu || '', prov.cuit || '', f.fecha_emision, f.proveedor_id]);
await db.run(`UPDATE lotes_pago SET total=(SELECT ROUND(SUM(importe),2) FROM lotes_pago_items WHERE lote_id=81) WHERE id=81`);
console.log({ numero, pagado, saldo, asiento: pago });
console.log(await db.get(`SELECT estado, total, (SELECT COUNT(*) FROM lotes_pago_items WHERE lote_id=81) items FROM lotes_pago WHERE id=81`));
console.log(await db.get(`SELECT estado FROM facturas_recibidas WHERE id=1613`));
console.log(await db.all(`SELECT a.id, a.estado, a.referencia_id, a.reversa_de, a.reversado_por, (SELECT SUM(debe) FROM asientos_lineas l WHERE l.asiento_id=a.id) debe FROM asientos a WHERE a.referencia_tipo='orden_pago' AND a.referencia_id IN (?,?) ORDER BY a.id`, [op.id, id]));
process.exit(0);
