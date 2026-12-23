// Cierre de la etapa 10: respuestas de Ro a los «Para confirmar» + retenciones de La Matanza 2026.
// Uso: node scripts/etapa10/cor-cierre.mjs --p=1[,2,...] [--aplicar]   (sin --aplicar solo simula)
import fs from "fs";
import { APLICAR, db, hoja, iso, txt, redondear, pesos, copiarPdf, migrarRetenciones, asentarRecibo, reasientarPago, reasientarVenta, actualizarEstadoFacturas, USUARIO } from "./cor-comun.mjs";
const P = new Set((process.argv.find(a => a.startsWith("--p=")) || "--p=1,2,3,4,5,6").slice(4).split(",").map(Number));
const L = (...a) => console.log(...a);
const resolver = (area, nota) => APLICAR && db.run("update a_confirmar set resuelto=1, detalle=detalle||' → '||? where area=? and resuelto=0", [nota, area]);
await migrarRetenciones();
for (const c of ["recibo_tango TEXT DEFAULT ''", "cliente_texto TEXT DEFAULT ''", "leyenda TEXT DEFAULT ''"]) { try { await db.run(`ALTER TABLE retenciones_sufridas ADD COLUMN ${c}`); } catch {} }

// ── 1. HITCOWORK ─────────────────────────────────────────────────────────────
if (P.has(1)) {
  L("== 1. Hitcowork");
  const ra = await db.get("select * from retenciones_aplicadas where orden_pago_id=501 and tipo='ganancias' and coalesce(anulada,0)=0");
  if (!ra || Math.abs(ra.importe - 111648) > 0.01) throw new Error("No está la retención de $ 111.648 en la OP 501");
  const MARCA = "Diferencia a definir — no incluir en lotes";
  if (APLICAR) {
    await db.run(`update retenciones_aplicadas set codigo_regimen='094', descripcion='Ganancias - Locaciones de obra y/o servicios (RG 830 reg. 094)', config_id=6, certificado_numero='0000-2025-000057', certificado_path='',
      comprobante_origen='Certificado informado por Ro (enviado por el proveedor el 14/11/2025). En la OP de Tango figura 00001-2025-00000027. El PDF no está en el paquete: adjuntarlo.' where id=?`, [ra.id]);
    await db.run("update ordenes_pago set a_revisar=0, revisar_motivo='', observaciones=observaciones||' · Retención de Ganancias régimen 94 $ 111.648 (certificado 0000-2025-000057). La OP cancela $ 2.264.120 de la factura de $ 2.265.120: quedan $ 1.000 como saldo pendiente (Diferencia a definir).' where id=501");
    await db.run("update ordenes_pago_items set importe=2264120 where orden_pago_id=501 and factura_id=752");
    await actualizarEstadoFacturas([752]);
    await db.run("update facturas_recibidas set moneda='ARS' where id=752"); // el importe va en pesos (USD 1.573 × 1.440); las facturas en USD llevan el importe en dólares
    await db.run("update facturas_recibidas set estado_pago=?, comentario_admin=? where id=752", [MARCA, "Pagada parcialmente: la OP 164 (14/11/2025) canceló $ 2.264.120 de $ 2.265.120. Saldo $ 1.000 a definir; no incluir en lotes."]);
    await resolver("Hitcowork FA 00002-00005279", "Cerrado con Ro (23/12): retención 0000-2025-000057 cargada; $ 1.000 quedan como saldo de la factura, «Diferencia a definir».");
  }
  L("  factura 752:", JSON.stringify(await db.get("select estado, estado_pago from facturas_recibidas where id=752")));
}

// ── 2. AZAR MATARRESE ───────────────────────────────────────────────────────
if (P.has(2)) {
  L("== 2. Azar Matarrese");
  const fr = await db.all("select id, numero, fecha_pago from facturas_recibidas where id in (1343,1227,2161)");
  if (fr.some(f => f.fecha_pago !== "2026-11-02")) throw new Error("La fecha de pago de alguna factura no es 02/11/2026");
  if (APLICAR) {
    await db.run("update ordenes_pago set observaciones=? where id=1091", ["Pago anticipado: FC 249 y 250 emitidas después del pago. Transferencia del 02/11/2026 por $ 1.850.000 = FC 226 ($ 740.000) + FC 249 ($ 1.100.000) + FC 250 ($ 10.000)."]);
    await resolver("Azar Matarrese FC C 00004-00000250", "Cerrado con Ro (23/12): pago anticipado del 02/11/2026; las tres facturas se pagaron ese día.");
  }
}

// ── 3. E.R.A. OP 632 ────────────────────────────────────────────────────────
if (P.has(3)) {
  L("== 3. ERA OP 632");
  const op = await db.get("select * from ordenes_pago where id=1581");
  if (Math.abs(op.importe_bruto - 3134795.92) > 0.01) throw new Error("bruto inesperado");
  const base = "PDF/OP_y_Retenciones_Practicadas_2026/OCTUBRE/ERA LEGALES/";
  const cert = copiarPdf(base + "O_P_0000100000632_G00000118.pdf"), opPdf = copiarPdf(base + "O_P_0000100000632.pdf");
  if (!cert) throw new Error("falta el PDF del certificado");
  L("  certificado:", cert);
  if (APLICAR) {
    const ya = await db.get("select id from retenciones_aplicadas where orden_pago_id=1581 and coalesce(anulada,0)=0");
    if (!ya) await db.run(`insert into retenciones_aplicadas (orden_pago_id,config_id,tipo,descripcion,codigo_regimen,base_calculo,alicuota,importe,certificado_numero,fecha,cuit_retenido,retenido,certificado_path,comprobante_origen)
      values (1581,6,'ganancias','Ganancias - Locaciones de obra y/o servicios (RG 830 reg. 094)','094',2594905.71,0.02,50554.71,'00001-2026-00000118','2026-10-22','30-71612320-7','E.R.A. CONSULTORES LEGALES SRL',?,'Certificado 00001-2026-00000118 del 22/10/2026 (paquete)')`, [cert]);
    await db.run("update ordenes_pago set total_retenciones=50554.71, importe_neto=3084241.21, a_revisar=0, revisar_motivo='', linea_extracto_id=3357, tango_pdf_path=?, tango_ret_paths=?, observaciones=observaciones||' · Retención de Ganancias régimen 94 $ 50.554,71 (certificado 00001-2026-00000118, base $ 2.594.905,71); neto transferido $ 3.084.241,21.' where id=1581", [opPdf || "", cert]);
    await db.run("update extractos_lineas set conciliado=1, referencia_tipo='orden_pago', referencia_id=1581 where id=3357");
    const n = await reasientarPago(1581, "OP 632 E.R.A.: la diferencia de $ 50.554,71 es retención de Ganancias practicada (certificado 00001-2026-00000118)");
    L("  asientos reversados:", n);
    await resolver("ERA OP 632", "Cerrado con Ro (23/12): retención de Ganancias $ 50.554,71, certificado 00001-2026-00000118.");
  }
}

// ── 4. FE 303 y 332 a Libero ────────────────────────────────────────────────
if (P.has(4)) {
  L("== 4. FE 303 y 332 → Libero");
  for (const id of [239, 248]) {
    const f = await db.get("select numero, cliente_id from facturas_emitidas where id=?", [id]);
    L("  FE", f.numero, "cliente actual", f.cliente_id);
    if (!APLICAR) continue;
    await db.run("update facturas_emitidas set cliente_id=25 where id=?", [id]);
    await reasientarVenta(id, `FE ${Number(f.numero)}: en ARCA está emitida a LIBERO CONTENIDOS S.A. (CUIT 30-71206355-2), no a OMG`);
    for (const r of await db.all("select distinct r.id from recibos_cobro r join recibos_cobro_items i on i.recibo_id=r.id where i.factura_id=? and coalesce(r.anulado,0)=0", [id])) {
      await db.run("update recibos_cobro set cliente_id=25 where id=?", [r.id]);
      await asentarRecibo(r.id, `FE ${Number(f.numero)} pasó de OMG a LIBERO: el recibo se reasienta`);
    }
  }
  await resolver("Clientes OMG/OMD/Libero", "Cerrado con Ro (23/12): FC 303 y 332 son de LIBERO (ARCA); FC 335 es de OMD.");
}

// ── 5. 8 recibos de Tango: retenciones a nivel de recibo ────────────────────
const SIN = ["REC 58", "REC 61", "REC 21", "REC 24", "REC 203", "REC 193", "REC 198", "REC 200"];
if (P.has(5)) {
  L("== 5. Retenciones de 8 recibos de Tango (a nivel de recibo)");
  const a = hoja("09_Retenciones_en_Cobros.xlsx", "Cobros 2024-2025 Tango").filter(r => SIN.includes(txt(r["Recibo Tango"])));
  if (a.length !== 8) throw new Error("no están las 8 filas");
  let tot = 0;
  for (const r of a) {
    const k = txt(r["Recibo Tango"]), f = iso(r.Fecha), ley = txt(r["Leyenda (cliente / FC)"]);
    for (const [tipo, v, cta] of [["ganancias", r["Ret. Ganancias (11408)"], "11408"], ["iibb", r["Ret. IIBB (11409)"], "11409"], ["sin_identificar", r["Ret. sin identificar (11413)"], "11413"]]) {
      const imp = redondear(v || 0); if (!imp) continue; tot += imp;
      if (APLICAR && !(await db.get("select id from retenciones_sufridas where recibo_tango=? and tipo=?", [k, tipo])))
        await db.run("insert into retenciones_sufridas (recibo_id,tipo,certificado_numero,fecha,importe,fuente,observaciones,cuenta_codigo,recibo_tango,cliente_texto,leyenda) values (0,?,'',?,?,?,?,?,?,?,?)",
          [tipo, f, imp, "Tango (asientos de Tesorería)", "A nivel de recibo de Tango, sin factura única: Ro lo revisa. No genera asiento hasta que se asigne la factura.", cta, k, ley.replace(/^Cobranza\s+/i, "").split(" - ")[0], ley]);
    }
  }
  L("  retenciones cargadas por", pesos(tot));
}

// ── 6. La Matanza 2026: 30 certificados ─────────────────────────────────────
if (P.has(6)) {
  L("== 6. La Matanza 2026");
  const dir = "PDF/Retenciones_Cobros_2026/MATANZA/";
  const MES = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
  const pdfDir = "C:/Users/rocio/Downloads/IT CLICK - Importacion ContaFlow/IT CLICK ContaFlow 2024-2026/" + dir;
  const { execFileSync } = await import("child_process");
  const leer = f => execFileSync("pdftotext", ["-layout", pdfDir + f, "-"], { encoding: "latin1" }).replace(/[ \t]+/g, " ");
  const archivos = fs.readdirSync(pdfDir).filter(f => f.endsWith(".pdf"));
  const certs = archivos.map(f => {
    const t = leer(f); const m = f.match(/^Ret (Ganancias|IIBB) MATANZA - FC ([\d-]+) - OP (\d+)\.pdf$/);
    const fe = t.match(/(\d+) de (\w+) de (20\d\d)/i);
    const imps = [...t.matchAll(/\$([\d,]+\.\d\d)/g)].map(x => Number(x[1].replace(/,/g, "")));
    return { f, tipo: m[1] === "Ganancias" ? "ganancias" : "iibb", fcs: m[2].split("-").map(Number), op: Number(m[3]), nro: t.match(/Nro\. (\d+)/)[1], op_pdf: Number(t.match(/Orden de Pago (\d+)/)[1]), fecha: `${fe[3]}-${String(MES[fe[2].toLowerCase()]).padStart(2, "0")}-${fe[1].padStart(2, "0")}`, importe: imps[imps.length - 1] };
  });
  if (certs.length !== 30) throw new Error("se esperaban 30 certificados: " + certs.length);
  for (const c of certs) if (c.op !== c.op_pdf) throw new Error("OP del PDF ≠ nombre: " + c.f);
  // hoja: importe por cobro; grupos de FC con varias OP → se asigna por orden de fecha de cobro (y por número de FC si coincide la fecha)
  const hojaM = hoja("09_Retenciones_en_Cobros.xlsx", "Cobros 2026 Banco vs FC").filter(r => iso(r["Fecha cobro"]) && /matanza/i.test(txt(r.Cliente)));
  const filas = hojaM.map(r => ({ fc: Number(txt(r["FC IT Click"])), cobro: iso(r["Fecha cobro"]), gan: redondear(r["Ret. Ganancias (certificado)"]), iibb: redondear(r["Ret. IIBB (certificado)"]), total: r["Total FC(s)"], banco: r["Ingreso Banco"] }));
  const asign = []; // {fc, op, nota}
  const gruposFC = new Map(); for (const c of certs) { const k = c.fcs.join("-"); if (!gruposFC.has(k)) gruposFC.set(k, new Set()); gruposFC.get(k).add(c.op); }
  for (const [k, ops] of gruposFC) {
    const fcs = k.split("-").map(Number), opsOrd = [...ops].sort((a, b) => a - b);
    if (fcs.length === 1) { asign.push({ fc: fcs[0], op: opsOrd[0], nota: "" }); continue; }
    const porCobro = fcs.map(fc => filas.find(x => x.fc === fc)).sort((x, y) => x.cobro.localeCompare(y.cobro) || x.fc - y.fc);
    porCobro.forEach((x, i) => asign.push({ fc: x.fc, op: opsOrd[i], nota: "OP asignada por orden: el certificado no indica la factura" }));
  }
  L("  asignación:", asign.map(a => `FC ${a.fc}→OP ${a.op}`).join(", "));
  let sg = 0, si = 0;
  for (const a of asign) {
    const fila = filas.find(x => x.fc === a.fc);
    const cg = certs.find(c => c.op === a.op && c.tipo === "ganancias"), ci = certs.find(c => c.op === a.op && c.tipo === "iibb");
    if (Math.abs(cg.importe - fila.gan) > .01 || Math.abs(ci.importe - fila.iibb) > .01) throw new Error(`FC ${a.fc}: el certificado no coincide con la planilla`);
    if (Math.abs(fila.total - fila.banco - fila.gan - fila.iibb) > .02) throw new Error(`FC ${a.fc}: no cierra con el banco`);
    const rec = await db.get(`select r.* from recibos_cobro r join recibos_cobro_items i on i.recibo_id=r.id join facturas_emitidas fe on fe.id=i.factura_id
      where coalesce(r.anulado,0)=0 and cast(fe.numero as integer)=? and fe.punto_venta='00001' and fe.cliente_id=27 and abs(julianday(r.fecha)-julianday(?))<7 and fe.fecha_emision>='2025-12-01'`, [a.fc, fila.cobro]);
    if (!rec) throw new Error("sin recibo para FC " + a.fc);
    if (APLICAR && !(await db.get("select id from retenciones_sufridas where recibo_id=? and certificado_path<>''", [rec.id]))) {
      for (const c of [cg, ci]) {
        const ruta = copiarPdf(dir + c.f);
        await db.run("insert into retenciones_sufridas (recibo_id,tipo,certificado_numero,fecha,importe,certificado_path,fuente,observaciones,cuenta_codigo) values (?,?,?,?,?,?,?,?,?)",
          [rec.id, c.tipo, c.nro, c.fecha, c.importe, ruta, "Certificado de la Municipalidad de La Matanza (Portal de Proveedores)", `OP Municipalidad ${c.op}. ` + (a.nota ? a.nota + ". " : "") + "Importe exacto de 09_Retenciones_en_Cobros.", c.tipo === "ganancias" ? "11408" : "11409"]);
      }
      await asentarRecibo(rec.id, `Retenciones con certificado de la Municipalidad de La Matanza (OP ${a.op}): Ganancias ${pesos(cg.importe)} en 11408, IIBB ${pesos(ci.importe)} en 11409`);
    }
    sg += cg.importe; si += ci.importe;
  }
  L("  total certificados: Ganancias", pesos(sg), "IIBB", pesos(si));
  if (Math.abs(sg - 5641216.88) > .01 || Math.abs(si - 8580000) > .01) throw new Error("los totales no coinciden con los de Ro");
  // FC 151 y 156: anuladas por su NC, sin cobro ni retención
  for (const n of [151, 156]) {
    const f = await db.get("select id, estado from facturas_emitidas where cast(numero as integer)=? and punto_venta='00001' and cliente_id=27 and fecha_emision>='2026-01-01'", [n]);
    const rc = await db.get("select count(*) n from recibos_cobro_items i join recibos_cobro r on r.id=i.recibo_id and coalesce(r.anulado,0)=0 where i.factura_id=?", [f.id]);
    L(`  FC ${n}: estado ${f.estado}, recibos ${rc.n}`);
  }
}
L(APLICAR ? "APLICADO" : "SIMULACIÓN (usar --aplicar)");
