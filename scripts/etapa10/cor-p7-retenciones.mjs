// Punto 7: retenciones sufridas desde 09_Retenciones_en_Cobros.xlsx (2024-2025 Tango y 2026 banco vs FC + certificados). Simula salvo --aplicar.
import fs from "fs";
import { APLICAR, db, hoja, iso, txt, redondear, pesos, copiarPdf, migrarRetenciones, asentarRecibo, crearRecibo, reversarAsiento, USUARIO, aConfirmar } from "./cor-comun.mjs";
const L = (...a) => console.log(...a);
await migrarRetenciones();
const dd = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
const hay = (rid, fuente) => db.get("select id from retenciones_sufridas where recibo_id=? and fuente like ?", [rid, fuente + "%"]);
const items = async rid => redondear((await db.get("select coalesce(sum(importe),0) s from recibos_cobro_items where recibo_id=?", [rid])).s);
const R = { t2425: { filas: 0, existentes: 0, creados: 0, sinIdent: [], desajuste: [] }, t26: { filas: 0, ok: 0, creados: 0, sin: [], desajuste: [] } };
const acum = { gan: 0, iibb: 0, sin: 0, tot: 0 };
async function cobroHistoricoReversar(feId, motivo) {
  if (!APLICAR) return;
  for (const a of await db.all("select id from asientos where referencia_tipo='factura_emitida' and referencia_id=? and tipo='cobro' and reversa_de is null and reversado_por is null", [feId])) await reversarAsiento(a.id, { motivo, usuario: USUARIO });
}
// ── 2024-2025 ───────────────────────────────────────────────────────────────
const a = hoja("09_Retenciones_en_Cobros.xlsx", "Cobros 2024-2025 Tango").filter(r => iso(r.Fecha));
const fes = await db.all("select f.id,f.numero,f.fecha_emision,f.fecha_cobro,f.importe_total t,f.estado,f.cliente_id,c.razon_social cli,(select count(*) from recibos_cobro_items i join recibos_cobro r on r.id=i.recibo_id and coalesce(r.anulado,0)=0 where i.factura_id=f.id) nrec from facturas_emitidas f join clientes c on c.id=f.cliente_id where f.fecha_emision<'2026-01-01'");
const lineas = await db.all("select id,fecha,credito,conciliado,referencia_tipo from extractos_lineas where credito>0");
for (const r of a) {
  R.t2425.filas++;
  const k = txt(r["Recibo Tango"]), f = iso(r.Fecha), imp = redondear(r["Imputado a Deudores (11301)"]), ban = redondear(r["Ingreso Banco (11154)"]);
  const gan = redondear(r["Ret. Ganancias (11408)"] || 0), iibb = redondear(r["Ret. IIBB (11409)"] || 0), sin = redondear(r["Ret. sin identificar (11413)"] || 0);
  if (Math.abs(imp - ban - gan - iibb - sin) > 0.02) { R.t2425.desajuste.push([k, "la planilla no cierra", imp, ban, gan, iibb, sin]); continue; }
  let rec = await db.get("select * from recibos_cobro where numero_tango=? and coalesce(anulado,0)=0", [k]);
  if (!rec) { // identificar por factura: mismo importe, un solo candidato, cobrada sin recibo y fecha de cobro cercana
    const cand = fes.filter(x => Math.abs(x.t - imp) < 0.02 && x.nrec === 0 && x.estado === "cobrada" && (!x.fecha_cobro || dd(x.fecha_cobro, f) <= 5 || x.fecha_cobro.startsWith("0205")));
    const usadas = new Set((await db.all("select factura_id from recibos_cobro_items")).map(x => x.factura_id));
    const unica = cand.filter(x => !usadas.has(x.id));
    const ln = lineas.filter(l => Math.abs(l.credito - ban) < 0.02 && dd(l.fecha, f) <= 5 && !l.conciliado);
    if (unica.length === 1 && (ln.length === 1 || ln.length === 0)) {
      const fe = unica[0]; L("  identifica", k, "→ FE", fe.numero, fe.cli.slice(0, 18), "línea", ln[0]?.id ?? "-");
      if (APLICAR) {
        if (fe.fecha_cobro?.startsWith("0205")) await db.run("update facturas_emitidas set fecha_cobro=? where id=?", [f, fe.id]);
        await cobroHistoricoReversar(fe.id, `Recibo propio (${k}): el cobro se asienta con el importe que entró por banco`);
        const c = await crearRecibo({ fecha: f, clienteId: fe.cliente_id, importe: ban, facturas: [{ id: fe.id, importe: fe.t }], lineaId: ln[0]?.id ?? null, concepto: `Cobranza ${fe.cli} - FC ${fe.numero} (${k} de Tango)`, motivo: `Recibo de ${k} identificado por importe exacto y fecha` });
        await db.run("update recibos_cobro set numero_tango=?, origen='paquete_2024_2026' where id=?", [k, c.rid]);
        rec = await db.get("select * from recibos_cobro where id=?", [c.rid]);
      } else rec = { id: -1 };
      R.t2425.creados++; x_marca(fe);
    } else { R.t2425.sinIdent.push([k, f, txt(r["Leyenda (cliente / FC)"]), imp, ban, gan, iibb, sin, `cand ${unica.length}, líneas ${ln.length}`]); acum.sinIdent = (acum.sinIdent || 0) + gan + iibb + sin; continue; }
  } else R.t2425.existentes++;
  function x_marca(fe) { fe.nrec = 1; }
  if (APLICAR && rec.id > 0) {
    if (Math.abs(await items(rec.id) - imp) > 0.02 || Math.abs(rec.importe - ban) > 0.02) { R.t2425.desajuste.push([k, "recibo ≠ planilla", await items(rec.id), imp, rec.importe, ban]); continue; }
    if (!(await hay(rec.id, "Tango")) && (gan || iibb || sin)) {
      for (const [tipo, v, cta] of [["ganancias", gan, "11408"], ["iibb", iibb, "11409"]]) if (v) await db.run("insert into retenciones_sufridas (recibo_id,tipo,certificado_numero,fecha,importe,fuente,observaciones,cuenta_codigo) values (?,?,?,?,?,?,?,?)", [rec.id, tipo, "", f, v, "Tango (asientos de Tesorería)", "Clasificada por Tango; sin certificado en el paquete", cta]);
      if (!gan && !iibb) await db.run("insert into retenciones_sufridas (recibo_id,tipo,certificado_numero,fecha,importe,fuente,observaciones,cuenta_codigo) values (?,?,?,?,0,?,?,?)", [rec.id, "sin_identificar", "", f, "Tango (asientos de Tesorería)", "Toda la retención quedó en 11413 en Tango", "11413"]);
      await asentarRecibo(rec.id, "Retención clasificada según los asientos de Tesorería de Tango: Ganancias 11408 / IIBB 11409 / sin identificar 11413");
    }
  }
  acum.gan += gan; acum.iibb += iibb; acum.sin += sin; acum.tot += gan + iibb + sin;
}
L("2024-25:", JSON.stringify({ filas: R.t2425.filas, existentes: R.t2425.existentes, identificadosNuevos: R.t2425.creados, sinIdent: R.t2425.sinIdent.length, desajuste: R.t2425.desajuste.length }));
R.t2425.sinIdent.forEach(x => L("   sin identificar", JSON.stringify(x))); R.t2425.desajuste.forEach(x => L("   desajuste", JSON.stringify(x)));
// ── 2026 ────────────────────────────────────────────────────────────────────
const b = hoja("09_Retenciones_en_Cobros.xlsx", "Cobros 2026 Banco vs FC").filter(r => iso(r["Fecha cobro"]));
const recs26 = await db.all("select r.*, (select group_concat(cast(f.numero as integer)) from recibos_cobro_items i join facturas_emitidas f on f.id=i.factura_id where i.recibo_id=r.id and f.punto_venta='00001') nums from recibos_cobro r where coalesce(anulado,0)=0 and fecha>='2026-01-01'");
const dirCert = "PDF/Retenciones_Cobros_2026/";
for (const r of b) {
  R.t26.filas++;
  const nums = txt(r["FC IT Click"]).split("/").map(x => Number(x.trim())), f = iso(r["Fecha cobro"]);
  const ban = redondear(r["Ingreso Banco"]), tot = redondear(r["Total FC(s)"]);
  const gan = redondear(r["Ret. Ganancias (certificado)"] || 0), iibb = redondear(r["Ret. IIBB (certificado)"] || 0), sin = Math.max(0, redondear(r["Diferencia sin certificado"] || 0)), dif = redondear(r["Diferencia total"]);
  if (Math.abs(tot - ban - dif) > 0.02 || Math.abs(dif - gan - iibb - sin) > 0.02) { R.t26.desajuste.push([nums.join("/"), "la planilla no cierra", tot, ban, dif, gan, iibb, sin]); continue; }
  let rec = recs26.find(x => nums.every(n => (x.nums || "").split(",").map(Number).includes(n)) && dd(x.fecha, f) < 6);
  if (!rec) { // factura cobrada sin recibo: se identifica por número de factura, importe y línea del extracto
    const fe = (await db.all("select f.id,f.numero,f.importe_total t,f.cliente_id,f.estado,c.razon_social cli from facturas_emitidas f join clientes c on c.id=f.cliente_id where f.punto_venta='00001' and cast(f.numero as integer)=? and f.fecha_emision>='2026-01-01' and f.tipo_comprobante not like 'Nota%'", [nums[0]]));
    const ln = lineas.filter(l => Math.abs(l.credito - ban) < 0.02 && dd(l.fecha, f) <= 4);
    if (nums.length === 1 && fe.length === 1 && Math.abs(fe[0].t - tot) < 0.02 && ln.length === 1) {
      L("  identifica 2026 FC", nums[0], fe[0].cli, "línea", ln[0].id, ln[0].conciliado ? "(ya conciliada con " + ln[0].referencia_tipo + ")" : "");
      if (APLICAR) {
        await cobroHistoricoReversar(fe[0].id, `Recibo propio de la FC ${nums[0]}`);
        const c = await crearRecibo({ fecha: f, clienteId: fe[0].cliente_id, importe: ban, facturas: [{ id: fe[0].id, importe: tot }], lineaId: ln[0].id, concepto: `Cobranza ${fe[0].cli} - FC ${fe[0].numero}`, motivo: `Recibo de la FC ${nums[0]} identificado por factura, importe y línea del extracto` });
        rec = await db.get("select * from recibos_cobro where id=?", [c.rid]);
      } else rec = { id: -1 };
      R.t26.creados++;
    } else { R.t26.sin.push([nums.join("/"), f, txt(r.Cliente), tot, ban, `FE ${fe.length}, líneas ${ln.length}`]); continue; }
  } else R.t26.ok++;
  if (!APLICAR || rec.id < 0) continue;
  if (Math.abs(await items(rec.id) - tot) > 0.02 || Math.abs(rec.importe - ban) > 0.02) { R.t26.desajuste.push([nums.join("/"), "recibo ≠ planilla", await items(rec.id), tot, rec.importe, ban]); continue; }
  const archivo = txt(r["Archivo certificado"]);
  if (archivo && !(await hay(rec.id, "Certificado"))) {
    const ruta = copiarPdf(dirCert + archivo); if (!ruta) { L("  FALTA el PDF", archivo); continue; }
    const num = (() => { const m = archivo.match(/GEO MEDIA - FC (\d+)/); const g = { 316: "0000-2026-002419", 326: "0000-2026-002388", 327: "0000-2026-002425" }; const mda = { 317: "9709", 344: "10204", 352: "10369" }; return g[nums[0]] || mda[nums[0]] || `Opticom FC ${nums[0]}`; })();
    for (const [tipo, v, cta] of [["ganancias", gan, "11408"], ["iibb", iibb, "11409"]]) if (v) await db.run("insert into retenciones_sufridas (recibo_id,tipo,certificado_numero,fecha,importe,certificado_path,fuente,observaciones,factura_id,cuenta_codigo) values (?,?,?,?,?,?,?,?,?,?)", [rec.id, tipo, num, f, v, ruta, "Certificado " + archivo, "Importe exacto de la planilla 09_Retenciones_en_Cobros", null, cta]);
    await asentarRecibo(rec.id, `Retención con certificado (${archivo}): Ganancias ${pesos(gan)} en 11408, IIBB ${pesos(iibb)} en 11409`);
  } else if (!archivo && Math.abs((rec.diferencia || 0) - sin) > 0.02) R.t26.desajuste.push([nums.join("/"), "diferencia sin certificado distinta", rec.diferencia, sin]);
}
L("2026:", JSON.stringify({ filas: R.t26.filas, conRecibo: R.t26.ok, creados: R.t26.creados, sinRecibo: R.t26.sin.length, desajuste: R.t26.desajuste.length }));
R.t26.sin.forEach(x => L("   sin recibo", JSON.stringify(x))); R.t26.desajuste.forEach(x => L("   desajuste", JSON.stringify(x)));
L(APLICAR ? "APLICADO" : "SIMULACIÓN (usar --aplicar)");
