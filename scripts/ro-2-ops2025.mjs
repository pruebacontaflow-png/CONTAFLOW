// Respuestas de Ro (18/12), punto 2: facturas 2025 con dos o tres OPs por el total.
// Cada OP queda con lo que salió del banco; lo que no salió se anula. Asientos: reverso + asiento nuevo en borrador.
import fs from 'node:fs';
import { db, lib, red, ORIGEN } from './etapa9/comun.mjs';

const { anularOP, actualizarEstadoFacturas } = lib('ordenes-pago');
const { reversarAsientosDe } = lib('asientos-reverso');
const { asientoPago } = lib('asientos-auto');
const { audit } = lib('audit');
const QUIEN = 'Ro (18/12)';

if (await db.get(`SELECT 1 FROM ordenes_pago WHERE motivo_edicion LIKE 'Punto 2 Ro:%'`)) { console.log('Ya aplicado'); process.exit(0); }

const op = id => db.get(`SELECT * FROM ordenes_pago WHERE id=?`, [id]);
const facturasDe = async id => (await db.all(`SELECT factura_id FROM ordenes_pago_items WHERE orden_pago_id=?`, [id])).map(i => Number(i.factura_id)).filter(Boolean);
const conciliar = (linea, id) => db.run(`UPDATE extractos_lineas SET conciliado=1, referencia_tipo='orden_pago', referencia_id=? WHERE id=?`, [id, linea]);
const seAnulan = (a, b, texto) => db.run(`UPDATE extractos_lineas SET conciliado=1, referencia_tipo='transferencia_devuelta', referencia_id=CASE id WHEN ? THEN ? ELSE ? END, observaciones=? WHERE id IN (?,?)`, [a, b, a, texto, a, b]);

/** Deja la OP con el importe real: reversa su asiento y genera uno nuevo. items: { facturaId: importe }. */
async function corregir(id, { neto, ret = 0, items, motivo }) {
  const antes = await op(id);
  const bruto = red(neto + ret);
  await reversarAsientosDe('orden_pago', id, { motivo: `${antes.numero}: ${motivo}`, usuario: QUIEN });
  await db.run(`UPDATE ordenes_pago SET importe_bruto=?, total_retenciones=?, importe_neto=?, editada_por=?, editada_en=datetime('now','localtime'), motivo_edicion=? WHERE id=?`,
    [bruto, ret, neto, QUIEN, `Punto 2 Ro: ${motivo}`, id]);
  const facturas = await facturasDe(id);
  if (items) {
    await db.run(`DELETE FROM ordenes_pago_items WHERE orden_pago_id=?`, [id]);
    for (const [f, importe] of Object.entries(items)) await db.run(`INSERT INTO ordenes_pago_items (orden_pago_id, factura_id, importe) VALUES (?,?,?)`, [id, Number(f), importe]);
  }
  const a = await asientoPago(id, 'borrador');
  if (!a.id) throw new Error(`${antes.numero}: ${a.motivo}`);
  await actualizarEstadoFacturas([...facturas, ...Object.keys(items || {}).map(Number)]);
  await audit(QUIEN, 'corregir', 'orden_pago', id, { bruto: antes.importe_bruto, neto: antes.importe_neto, ret: antes.total_retenciones }, { bruto, neto, ret, motivo });
}
async function anular(id, motivo) {
  const r = await anularOP(id, motivo, QUIEN);
  if (!r.ok) throw new Error(`OP ${id}: ${r.error}`);
}

// Cuotas reales
await corregir(43, { neto: 50000, items: { 78: 50000 }, motivo: 'cuota 1 de FC 69 (banco 06/02/25)' });
await corregir(57, { neto: 300000, items: { 78: 300000 }, motivo: 'cuota 2 de FC 69 (banco 07/02/25)' });
await corregir(84, { neto: 200000, items: { 141: 200000 }, motivo: 'cuota 1 de FC 216 (banco 06/03/25)' });
await corregir(88, { neto: 1500000, items: { 141: 1500000 }, motivo: 'cuota 2 de FC 216 (banco 07/03/25)' });
await corregir(105, { neto: 2000000, items: { 166: 2000000 }, motivo: 'cuota 1 de FC 2467 (banco 18/03/25)' });
await corregir(108, { neto: 2409816.44, ret: 74114.56, items: { 166: 2483931 }, motivo: 'cuota 2 de FC 2467 (banco 25/03/25) con la retención' });
await corregir(540, { neto: 3307632.26, ret: 62313.15, items: { 802: 3369945.41 }, motivo: 'cuota 1 de FC 2529 (banco 11/12/25) con la retención' });
await db.run(`UPDATE retenciones_aplicadas SET anulada=1 WHERE id=13 AND orden_pago_id=554`); // misma retención que el certificado Tango de la OP 540
await corregir(554, { neto: 400000, items: { 802: 400000 }, motivo: 'cuota 2 de FC 2529 (banco 23/12/25); la retención ya está en la OP 2025-0538' });
await corregir(550, { neto: 1500000, items: { 803: 1500000 }, motivo: 'cuota 1 de FC 99 (banco 16/12/25)' });
await corregir(558, { neto: 1596910, items: { 803: 1596910 }, motivo: 'cuota 2 de FC 99 (banco 26/12/25)' });
await corregir(380, { neto: 340490, items: { 552: 302500, 553: 37990 }, motivo: 'transferencia 1 de FC 777 y 778 (banco 04/09/25)' });
await corregir(394, { neto: 121000, items: { 553: 121000 }, motivo: 'transferencia 2 de FC 777 y 778 (banco 04/09/25)' });

// Pago real en 2026: tercera cuota de Libero FC 99
const origen = '02. Pago de Proveedores - 2026/ENERO/Comprobante de Pago Total - Libero Contenidos - FC Nro 99.pdf';
const comp = 'facturas-pdf/2026/pagos/LIBERO CONTENIDOS SOCIEDAD ANONIMA/' + origen.split('/').pop();
fs.mkdirSync(comp.slice(0, comp.lastIndexOf('/')), { recursive: true });
fs.copyFileSync(`${ORIGEN}/${origen}`, comp);
const base = await op(550);
const n = (await db.get(`SELECT MAX(CAST(substr(numero,9) AS INTEGER)) n FROM ordenes_pago WHERE numero LIKE 'OP 2026-%'`)).n;
const numero = `OP 2026-${String(Number(n) + 1).padStart(4, '0')}`;
const nueva = Number((await db.run(
  `INSERT INTO ordenes_pago (numero, fecha, proveedor_id, importe_bruto, total_retenciones, importe_neto, cuenta_bancaria_id, estado, observaciones, comprobante_path, comprobante_paths,
     concepto, cuit_proveedor, nombre_en_banco, origen, medio_pago, linea_extracto_id, motivo_edicion)
   VALUES (?,'2026-01-05',?,3536556.12,0,3536556.12,?,'pagada',?,?,?,?,?,?,'planilla_2026','transferencia',1992,'Punto 2 Ro: cuota 3 de FC 99 pagada en 2026')`,
  [numero, base.proveedor_id, base.cuenta_bancaria_id, 'Saldo de FC 99 (OP Tango 195).', comp, comp, 'Pago Proveedor Libero Contenidos FC Nro. 99', base.cuit_proveedor, base.nombre_en_banco])).lastInsertRowid);
await db.run(`INSERT INTO ordenes_pago_items (orden_pago_id, factura_id, importe) VALUES (?,803,3536556.12)`, [nueva]);
await conciliar(1992, nueva);
await asientoPago(nueva, 'borrador');
await actualizarEstadoFacturas([803]);

// Retención devuelta por transferencia: una sola salida neta
await db.run(`UPDATE retenciones_aplicadas SET orden_pago_id=182 WHERE id=31 AND orden_pago_id=183`); // el certificado queda en la OP real
await anular(183, 'No hubo salida de dinero: era la devolución de la retención de la OP 2025-0180');
await corregir(182, { neto: 4079797.95, ret: 67202.05, items: { 280: 4147000 }, motivo: 'salió $4.147.000 y el proveedor devolvió la retención de $67.202,05 (banco 09/05/25)' });
await conciliar(461, 182);
await anular(129, 'No hubo salida de dinero: era la devolución de $22.510 de la OP 2025-0123');
await corregir(125, { neto: 461490, ret: 22510, items: { 192: 484000 }, motivo: 'salió $484.000 y volvieron $22.510 (retención incluida en la DDJJ SICORE 04/2025)' });
await conciliar(325, 125);

// OP 2025-0121 paga la factura 32 de Luna, no la 21
await db.run(`UPDATE ordenes_pago SET concepto='Pago Proveedor Luna Martina FC Nro. 32', comprobante_path='', comprobante_paths='' WHERE id=123`);
await corregir(123, { neto: 533556, items: { 203: 533556 }, motivo: 'la transferencia del 03/04/25 ($533.556) es la factura 32; el comprobante adjunto era el de la OP 2025-0099' });
await actualizarEstadoFacturas([120]);

// Transferencias devueltas
await anular(259, 'No hubo salida de dinero: registraba la devolución de la OP 2025-0247');
await anular(249, 'Transferencia del 03/07/25 devuelta el 04/07: se pagó de nuevo con la OP 2025-0273');
await seAnulan(664, 678, 'Transferencia devuelta: se anulan entre sí (Spina FC 32)');
await anular(472, 'No hubo salida de dinero: registraba el rechazo de la OP 2025-0466');
await anular(468, 'Transferencia del 03/11/25 rechazada: se pagó de nuevo con la OP 2025-0481');
await seAnulan(1262, 1269, 'Transferencia rechazada: se anulan entre sí (Spina FC 39 y 41)');
await db.run(`UPDATE ordenes_pago SET linea_extracto_id=1288, comprobante_path=(SELECT tango_pdf_path FROM ordenes_pago WHERE id=468) WHERE id=483 AND COALESCE(comprobante_path,'')=''`);
await conciliar(1288, 483);

// Resumen
const ids = [43, 57, 84, 88, 101, 105, 108, 123, 125, 129, 182, 183, 249, 259, 275, 380, 394, 468, 472, 483, 540, 554, 550, 558, nueva];
for (const id of ids) {
  const o = await op(id);
  const a = await db.get(`SELECT SUM(l.debe) d, SUM(CASE WHEN p.codigo='11154' THEN l.haber ELSE 0 END) b FROM asientos a JOIN asientos_lineas l ON l.asiento_id=a.id JOIN plan_cuentas p ON p.id=l.cuenta_id WHERE a.referencia_tipo='orden_pago' AND a.referencia_id=? AND a.reversa_de IS NULL AND a.reversado_por IS NULL`, [id]);
  console.log(o.numero, o.estado, o.importe_neto, 'asiento', a.d ?? '-', a.b ?? '-');
}
console.log(await db.all(`SELECT id, numero, estado, importe_total FROM facturas_recibidas WHERE id IN (78,141,166,802,192,552,553,803,120,203,605,280,398,684,686)`));
process.exit(0);
