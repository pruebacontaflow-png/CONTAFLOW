// Correcciones de Ro 1-4 y 6 (facturas recibidas). Simula salvo --aplicar. Uso: node cor-p1-p6.mjs [--punto N] [--aplicar]
import { APLICAR, db, USUARIO, reasientarCompra, reasientarPago, actualizarEstadoFacturas, aConfirmar, reversarAsientosDe, pesos, copiarPdf } from "./cor-comun.mjs";
const arg = process.argv.indexOf("--punto"); const SOLO = arg > 0 ? Number(process.argv[arg + 1]) : 0;
const quiero = n => !SOLO || SOLO === n;
const fr = (prov, num, extra = "") => db.get(`select f.* from facturas_recibidas f join proveedores p on p.id=f.proveedor_id where p.razon_social like ? and cast(f.numero as integer)=? ${extra}`, [prov, num]);
const nota = (id, t) => db.run("update facturas_recibidas set comentario_admin = trim(coalesce(comentario_admin,'') || case when coalesce(comentario_admin,'')='' then '' else ' · ' end || ?) where id=?", [t, id]);
const L = (...a) => console.log(...a);

// ── 1. HITCOWORK FA 00002-00005279: USD 1.573 a TC 1.440 = $ 2.265.120; pagada 14/11/2025 con la OP 164 ──
if (quiero(1)) {
  const f = await fr("HITCOWORK%", 5279); const op = await db.get("select * from ordenes_pago where op_nro_tango='0000100000164'");
  L("P1", f.id, "OP", op.id, "→ neto 1.872.000 + IVA 393.120 = 2.265.120 (USD 1.573 × 1.440)");
  if (APLICAR) {
    await db.run("update facturas_recibidas set importe_neto=?, neto_gravado=?, importe_iva=?, importe_total=?, moneda='USD', tipo_cambio=1440 where id=?", [1872000, 1872000, 393120, 2265120, f.id]);
    await nota(f.id, "Factura en USD: USD 1.573 a TC 1.440 = $ 2.265.120 (corregida con la respuesta de Ro; antes estaba cargada como $ 1.573).");
    const rv = await reasientarCompra(f.id, "Corrección: factura en USD 1.573 a TC 1.440 = $ 2.265.120 (estaba como $ 1.573)");
    // La OP 164 de Tango imputó $ 2.264.120 (PDF de la OP), retuvo Ganancias $ 111.648 y transfirió $ 2.152.472
    await db.run("update ordenes_pago set importe_bruto=?, a_revisar=1, revisar_motivo=?, diferencia=? where id=?",
      [2264120, "La OP 164 de Tango imputó $ 2.264.120 contra una factura de $ 2.265.120 (USD 1.573 × 1.440): $ 1.000 de diferencia sin explicación en la OP ni en las retenciones (Ganancias $ 111.648, certificado 00001-2025-00000027).", 1000, op.id]);
    await reasientarPago(op.id, "Corrección: la OP 164 imputó $ 2.264.120 (no $ 1.573); retención de Ganancias $ 111.648 y neto $ 2.152.472");
    await actualizarEstadoFacturas([f.id]);
    await aConfirmar("Hitcowork FA 00002-00005279", "OP 164 (14/11/2025)", "La factura es de $ 2.265.120 (USD 1.573 × 1.440), la OP 164 imputó $ 2.264.120 y retuvo Ganancias $ 111.648: quedan $ 1.000 sin explicar. Confirmar con el PDF de la OP.", 1000);
    L("  reversos compra:", rv);
  }
}

// ── 2. PITOCCO FC C 00001-00000228 $ 4.000.000 + NC C 00001-00000011 $ 100.000; pago 02/11/2026 $ 3.900.000 ──
if (quiero(2)) {
  const f = await fr("PITOCCO%", 228, "and f.tipo_comprobante like 'Factura%'"); const nc = await fr("PITOCCO%", 11, "and f.tipo_comprobante like 'Nota%'"); const op = await db.get("select * from ordenes_pago where numero='OP 2026-0502'");
  L("P2", f.id, nc.id, op.id);
  if (APLICAR) {
    await db.run("update facturas_recibidas set importe_neto=4000000, neto_gravado=4000000, importe_total=4000000 where id=?", [f.id]);
    await nota(f.id, "Importe corregido a $ 4.000.000 (PDF/ARCA); el 27/10/2026 se emitió la NC C 00001-00000011 por $ 100.000. El pago de $ 3.900.000 cancela FC y NC.");
    await db.run("update facturas_recibidas set nc_imputa_id=? where id=?", [f.id, nc.id]);
    if (!(await db.get("select id from ordenes_pago_items where orden_pago_id=? and factura_id=?", [op.id, nc.id])))
      await db.run("insert into ordenes_pago_items (orden_pago_id,factura_id,importe,tipo,descripcion) values (?,?,0,'factura',?)", [op.id, nc.id, "Nota de Crédito C 00001-00000011"]);
    await reasientarCompra(f.id, "Corrección: la FC 228 es de $ 4.000.000 (estaba en $ 3.900.000)");
    await actualizarEstadoFacturas([f.id, nc.id]);
    await db.run("update ordenes_pago set concepto='Pago FC 228 menos NC 11' where id=?", [op.id]);
  }
}

// ── 3. AZAR MATARRESE FC C 00004-00000249 $ 1.100.000 y FC 00004-00000250 $ 10.000; transferencia 02/11/2026 $ 1.850.000 (226 + 249 + 250) ──
if (quiero(3)) {
  const f249 = await fr("AZAR MAT%", 249); const f250 = await fr("AZAR MAT%", 250); const op = await db.get("select * from ordenes_pago where numero='OP 2026-0512'");
  L("P3", f249.id, f250.id, op.id, "250 estado", f250.estado);
  if (APLICAR) {
    await db.run("update facturas_recibidas set importe_neto=1100000, neto_gravado=1100000, importe_total=1100000 where id=?", [f249.id]);
    await nota(f249.id, "Importe corregido a $ 1.100.000 (PDF/ARCA): los $ 10.000 restantes son la FC C 00004-00000250.");
    await reasientarCompra(f249.id, "Corrección: la FC 249 es de $ 1.100.000 (estaba en $ 1.110.000)");
    await db.run("update facturas_recibidas set estado='pendiente_pago', motivo_revision='' where id=? and estado='a_revisar'", [f250.id]);
    if (!(await db.get("select id from ordenes_pago_items where orden_pago_id=? and factura_id=?", [op.id, f250.id])))
      await db.run("insert into ordenes_pago_items (orden_pago_id,factura_id,importe,tipo,descripcion) values (?,?,0,'factura',?)", [op.id, f250.id, "Factura C 00004-00000250"]);
    await nota(f250.id, "Pagada el 02/11/2026 junto con las FC 226 y 249 (transferencia de $ 1.850.000, OP 2026-0512). Fecha de emisión 30/11/2026 informada por Ro: posterior al pago, a confirmar con el PDF.");
    await reasientarCompra(f250.id, "Alta de la FC 250 informada por Ro");
    await actualizarEstadoFacturas([f249.id, f250.id]);
    await db.run("update facturas_recibidas set estado_pago='Pagado', pendiente_conciliar=0 where id in (?,?)", [f249.id, f250.id]);
    await db.run("update ordenes_pago set concepto='Pago FC 226, 249 y 250' where id=?", [op.id]);
    await aConfirmar("Azar Matarrese FC C 00004-00000250", "30/11/2026 · $ 10.000", "Ro informó fecha de emisión 30/11/2026, posterior al pago del 02/11/2026 (transferencia de $ 1.850.000 = FC 226 $ 740.000 + FC 249 $ 1.100.000 + FC 250 $ 10.000). Confirmar fecha con el PDF.", 10000);
  }
}

// ── 4. DURAND FC C 327 ($ 1.640.000, 27/03/2026) anulada por NC C 16 (30/03/2026); la vigente es la FC 328 $ 1.140.000, pagada con las OP 347 y 346 ──
if (quiero(4)) {
  const f327 = await fr("DURAND%", 327, "and f.tipo_comprobante like 'Factura%'"); const f328 = await fr("DURAND%", 328); const nc = await fr("DURAND%", 16, "and f.tipo_comprobante like 'Nota%'");
  const ops = await db.all("select id,numero,op_nro_tango tg from ordenes_pago where op_nro_tango in ('347','346') and proveedor_id=?", [f327.proveedor_id]);
  L("P4", f327.id, f328.id, nc.id, ops);
  if (APLICAR) {
    await db.run("update facturas_recibidas set fecha_emision='2026-03-27', importe_neto=1640000, neto_gravado=1640000, importe_total=1640000, estado='anulada', fecha_pago='', numero_op='', estado_pago='', pendiente_conciliar=0 where id=?", [f327.id]);
    await nota(f327.id, "Anulada por la NC C 00001-00000016 del 30/03/2026 ($ 1.640.000). Los pagos del banco que dicen «FC 327» son de la FC 328.");
    await db.run("update facturas_recibidas set nc_imputa_id=? where id=?", [f327.id, nc.id]);
    await reasientarCompra(f327.id, "Corrección: la FC 327 es de $ 1.640.000 y fecha 27/03/2026; anulada por la NC 16");
    await db.run("update facturas_recibidas set estado='pendiente_pago', motivo_revision='' where id=? and estado='a_revisar'", [f328.id]);
    for (const o of ops) await db.run("update ordenes_pago_items set factura_id=? where orden_pago_id=? and factura_id=?", [f328.id, o.id, f327.id]);
    for (const o of ops) await db.run("update ordenes_pago set concepto='Pago FC 328 (el banco dice FC 327)' where id=?", [o.id]);
    await nota(f328.id, "Reemplaza a la FC 327 (anulada por NC 16). Pagada en dos transferencias: 16/04/2026 $ 380.000 (OP 347) y 11/05/2026 $ 760.000 (OP 346).");
    await reasientarCompra(f328.id, "Alta de la FC 328 informada por Ro");
    await actualizarEstadoFacturas([f328.id, nc.id]);
    await db.run("update facturas_recibidas set estado_pago='Pagado', pendiente_conciliar=0 where id=?", [f328.id]);
  }
}

// ── 6. E.R.A. 00003-00000514 es una Nota de Débito A de $ 24.000, pagada en la OP 632 (22/10/2026), no una factura de $ 58.160 ──
if (quiero(6)) {
  const mala = await fr("E.R.A%", 514, "and f.tipo_comprobante='Factura A'"); const nd = await fr("E.R.A%", 514, "and f.tipo_comprobante like 'Nota de D%'");
  L("P6 mala", mala?.id, "ND ya cargada", nd?.id);
  if (APLICAR && mala) {
    await db.run("update facturas_recibidas set tipo_comprobante='Nota de Débito A', importe_neto=24000, importe_iva=0, importe_total=24000 where id=?", [mala.id]);
    await nota(mala.id, "Es una Nota de Débito A por $ 24.000 (PDF y ARCA), no una factura de $ 58.160 (error de la planilla). Pagada en la OP 632 del 22/10/2026.");
    await reasientarCompra(mala.id, "Corrección: ND A 00003-00000514 por $ 24.000 (estaba como FA por $ 58.160)");
    if (nd) { // la ND cargada desde ARCA es el mismo comprobante: queda un solo registro
      await reversarAsientosDe("factura_recibida", nd.id, { motivo: "Duplicado de la ND A 00003-00000514 (id " + mala.id + ")", usuario: USUARIO });
      await db.run("update facturas_recibidas set estado='anulada', motivo_revision='Duplicado de la ND A 00003-00000514 (id ' || ? || '): un solo registro, el vinculado a la OP 632' where id=?", [mala.id, nd.id]);
      if (nd.pdf_path && !(await db.get("select pdf_path p from facturas_recibidas where id=? and coalesce(pdf_path,'')<>''", [mala.id]))) await db.run("update facturas_recibidas set pdf_path=? where id=?", [nd.pdf_path, mala.id]);
    }
    await actualizarEstadoFacturas([mala.id]);
  }
}
console.log(APLICAR ? "APLICADO" : "SIMULACIÓN (usar --aplicar)");
