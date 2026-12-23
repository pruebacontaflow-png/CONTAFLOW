// Bloque A.5: órdenes de pago históricas desde «Pagos por factura» y «OP Tango 2024-2025». Simula salvo --aplicar.
// No duplica: una factura que ya está en una OP de ContaFlow no genera otra; una OPM de Tango que ya está en ContaFlow (misma fecha e importe) tampoco.
import { APLICAR, db, hoja, iso, cuitSolo, cuitFmt, norm, txt, pvNum, redondear, copiarPdf, lib, pesos } from "./comun.mjs";
const { actualizarEstadoFacturas } = lib("ordenes-pago"); const { asientoPago } = lib("asientos-auto");
const pg = hoja("05_Pagos_Cobros_y_Lotes.xlsx", "Pagos por factura");
const optango = hoja("05_Pagos_Cobros_y_Lotes.xlsx", "OP Tango 2024-2025").filter(r => !txt(r.Anulado));
const BANCO = 13;
let banco2024 = (await db.get("select id from cuentas_bancarias where banco like '%libros Tango 2024%'"))?.id;
if (!banco2024 && APLICAR) { const r = await db.run("INSERT INTO cuentas_bancarias (banco,tipo,moneda,saldo_actual,cuenta_contable_id,numero_cuenta) VALUES ('Credicoop (libros Tango 2024)','Cuenta Corriente','ARS',6843056.42,41,'')"); banco2024 = Number(r.lastInsertRowid); }
const provs = await db.all("select id,cuit,razon_social,nombre_en_cxp from proveedores"); const pCuit = new Map(provs.map(p => [cuitSolo(p.cuit), p])); const pNom = new Map(provs.flatMap(p => [[norm(p.razon_social), p], [norm(p.nombre_en_cxp), p]]).filter(([k]) => k));
const fcs = await db.all("select f.id,f.proveedor_id,f.cuit_emisor,p.cuit pcuit,f.punto_venta,f.numero,f.tipo_comprobante,f.estado,f.importe_total,f.fecha_emision from facturas_recibidas f join proveedores p on p.id=f.proveedor_id");
const idx = new Map(); for (const f of fcs) { const k = [cuitSolo(f.cuit_emisor || f.pcuit), Number(f.punto_venta), Number(f.numero)].join("|"); (idx.get(k) ?? idx.set(k, []).get(k)).push(f); }
const invExt = new Map(fcs.filter(f => f.tipo_comprobante === "Invoice (exterior)").map(f => [f.proveedor_id + "|" + String(f.numero).replace(/^0+/, "").replace(/^#/, ""), f]));
const conOP = new Set((await db.all("select i.factura_id from ordenes_pago_items i join ordenes_pago o on o.id=i.orden_pago_id where o.estado<>'anulada'")).map(r => r.factura_id));
const R = { filas: pg.length, yaConOP: 0, sinFactura: [], factRevisar: [], grupos: 0, opNuevas: 0, conExtracto: 0, sinExtracto: 0, opmYaEnCF: 0, opmSinFactura: 0, opmSinProveedor: [], items: 0, retenciones: 0, pagosAnuladosCF: [] };
// ── filas de pagos con su factura ──
const filas = [];
for (const r of pg) {
  const [pv, n] = pvNum(r.Factura); let c = idx.get([cuitSolo(r.CUIT), Number(pv), Number(n)].join("|")) || [];
  let f = c.find(x => !/^Nota de Cr/.test(x.tipo_comprobante)) || c[0];
  if (!f && /^#/.test(txt(r.Factura))) { const p = pNom.get(norm(r.Proveedor)); f = p && invExt.get(p.id + "|" + txt(r.Factura).replace(/^#/, "")); }
  if (!f) { R.sinFactura.push([r.Proveedor, r.Factura, r.Origen]); continue; }
  if (conOP.has(f.id)) { R.yaConOP++; continue; }
  if (["a_revisar", "anulada", "rechazada"].includes(f.estado)) { R.factRevisar.push([r.Proveedor, r.Factura, f.estado, r.Total_factura]); continue; }
  filas.push({ r, f });
}
// ── grupos ──
const grupos = new Map();
for (const x of filas) {
  const m = txt(x.r.Origen).match(/^Tango (OPM \d+)$/);
  const k = m ? m[1] : [txt(x.r.Origen), iso(x.r.Fecha), x.f.proveedor_id, txt(x.r.Comprobante)].join("|");
  (grupos.get(k) ?? grupos.set(k, { k, opm: m?.[1] || "", filas: [] }).get(k)).filas.push(x);
}
const opmAsientos = new Map(); for (const r of optango) { const k = txt(r.Comprobante); if (!k.startsWith("OPM")) continue; (opmAsientos.get(k) ?? opmAsientos.set(k, []).get(k)).push(r); }
const sum = (rs, cta, col) => redondear(rs.filter(r => r.Cuenta === cta).reduce((a, r) => a + r[col], 0));
const ops = [];
for (const g of grupos.values()) {
  const prov = provs.find(p => p.id === g.filas[0].f.proveedor_id); const fecha = iso(g.filas[0].r.Fecha);
  const sumF = redondear(g.filas.reduce((a, x) => a + x.r.Total_factura, 0));
  let bruto = sumF, ret = 0, neto = sumF; const asi = g.opm && opmAsientos.get(g.opm);
  if (asi) { bruto = sum(asi, "21101", "Debe"); ret = sum(asi, "21410", "Haber") + sum(asi, "21411", "Haber"); neto = sum(asi, "11154", "Haber"); }
  ops.push({ g, prov, fecha: asi ? iso(asi[0].Fecha) : fecha, bruto, ret, neto, items: g.filas.map(x => x.f), comprobantes: [...new Set(g.filas.map(x => txt(x.r.Comprobante)).filter(Boolean))], opm: g.opm, origen: txt(g.filas[0].r.Origen), nota: asi && Math.abs(bruto - sumF) > 0.05 ? `OJO: OPM ${g.opm} bruto ${bruto} ≠ facturas ${sumF}` : "" });
}
// ── OPM de Tango sin facturas identificadas y sin OP en ContaFlow (mismo importe y fecha ±6 días) ──
const lineas = await db.all("select id,fecha,debito,descripcion from extractos_lineas where debito>0 and conciliado=0 and (referencia_tipo is null or referencia_tipo='')");
const usadasProv = new Set();
const opsCF = await db.all("select o.id,o.fecha,o.importe_bruto,o.importe_neto,o.proveedor_id from ordenes_pago o where o.estado<>'anulada'");
const dd = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
const opmConFacturas = new Set(pg.map(r => txt(r.Origen).match(/^Tango (OPM \d+)$/)?.[1]).filter(Boolean));
const STOP = new Set(["PAGO", "PROVEEDOR", "A", "FC", "NRO", "FACTURA", "DE", "SALDO", "Y", "SUELDO", "SUEL", "S"]);
for (const [k, rs] of opmAsientos) {
  if (opmConFacturas.has(k)) continue;
  const bruto = sum(rs, "21101", "Debe"); if (!bruto) { R.opmSinFactura++; continue; }
  const f = iso(rs[0].Fecha); const banco = sum(rs, "11154", "Haber");
  if (opsCF.some(o => dd(o.fecha, f) <= 6 && (Math.abs(o.importe_bruto - bruto) < 0.02 || Math.abs(o.importe_neto - banco) < 0.02))) { R.opmYaEnCF++; continue; }
  const toks = norm(txt(rs[0].Leyenda)).split(" ").filter(t => t.length > 2 && !STOP.has(t) && !/^\d+$/.test(t));
  const hit = (p, t) => norm(p.razon_social).split(" ").some(w => w === t || (t.length >= 4 && w.startsWith(t)));
  let cand = provs.filter(p => toks.length >= 2 && toks.filter(t => hit(p, t)).length >= Math.min(2, toks.length));
  if (cand.length !== 1) { // sin nombre en la leyenda: la línea del extracto trae el CUIT del beneficiario
    const lin = lineas.filter(l => Math.abs(l.debito - banco) < 0.01 && dd(l.fecha, f) <= 3 && !usadasProv.has(l.id));
    const porCuit = [...new Set(lin.map(l => (l.descripcion.match(/(\d{11})/) || [])[1]).filter(Boolean))].map(c => pCuit.get(c)).filter(Boolean);
    if (porCuit.length === 1) cand = porCuit;
  }
  if (cand.length !== 1) { R.opmSinProveedor.push([k, f, txt(rs[0].Leyenda), bruto, cand.map(c => c.razon_social)]); continue; }
  ops.push({ g: null, prov: cand[0], fecha: f, bruto, ret: sum(rs, "21410", "Haber"), neto: banco, items: [], comprobantes: [], opm: k, origen: "Tango " + k, sinFactura: true, nota: "" });
}
// ── numeración y extracto ──
const sig = ops.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.bruto - b.bruto);
const usadas = new Set(); const seqP = {};
for (const o of sig) {
  const y = o.fecha.slice(0, 4);
  o.numero = o.opm ? `OP ${y}-M${String(o.opm.replace(/\D/g, "")).padStart(4, "0")}` : `OP ${y}-P${String((seqP[y] = (seqP[y] || 0) + 1)).padStart(4, "0")}`;
  if (y >= "2025") { const c = lineas.filter(l => !usadas.has(l.id) && Math.abs(l.debito - o.neto) < 0.01 && dd(l.fecha, o.fecha) <= 3).sort((a, b) => dd(a.fecha, o.fecha) - dd(b.fecha, o.fecha)); if (c.length) { o.linea = c[0]; usadas.add(c[0].id); R.conExtracto++; } else R.sinExtracto++; }
}
R.grupos = grupos.size; R.opNuevas = sig.length; R.items = sig.reduce((a, o) => a + o.items.length, 0); R.retenciones = sig.filter(o => o.ret > 0).length;
R.porAnio = sig.reduce((m, o) => (m[o.fecha.slice(0, 4)] = (m[o.fecha.slice(0, 4)] || 0) + 1, m), {});
if (APLICAR) {
  const numeros = new Set((await db.all("select numero from ordenes_pago")).map(x => x.numero)); const toca = [];
  for (const o of sig) {
    if (numeros.has(o.numero)) { console.log("YA EXISTE", o.numero); continue; }
    const y = o.fecha.slice(0, 4); const comp = o.comprobantes.map(c => copiarPdf(c)).filter(Boolean);
    const obs = o.sinFactura ? `Pago de Tango (${o.opm}) sin factura identificada en el paquete 2024-2026: pago a cuenta o factura de otro período. Pendiente de aclarar.` : `Pago histórico del paquete 2024-2026 (${o.origen}).`;
    const revisar = o.sinFactura || (y >= "2025" && !o.linea) ? 1 : 0;
    const motivo = o.sinFactura ? "Pago de Tango sin factura identificada" : (y >= "2025" && !o.linea ? "Sin línea de extracto que coincida en importe y fecha" : "");
    const res = await db.run(
      `INSERT INTO ordenes_pago (proveedor_id,fecha,numero,importe_bruto,total_retenciones,importe_neto,cuenta_bancaria_id,estado,observaciones,comprobante_path,comprobante_paths,concepto,origen,medio_pago,cuit_proveedor,nombre_en_banco,op_nro_tango,linea_extracto_id,a_revisar,revisar_motivo,pago_a_cuenta_2024)
       VALUES (?,?,?,?,?,?,?,'pagada',?,?,?,?,'paquete_2024_2026','transferencia',?,?,?,?,?,?,?)`,
      [o.prov.id, o.fecha, o.numero, o.bruto, o.ret, o.neto, y === "2024" ? banco2024 : BANCO, obs, comp[0] || "", comp.join(";"), o.items.length ? `Pago FC ${o.items.map(f => f.numero).join(", ")}` : "Pago a cuenta", o.prov.cuit, o.prov.razon_social, o.opm, o.linea?.id ?? null, revisar, motivo, o.sinFactura && y === "2024" ? 1 : 0]);
    const id = Number(res.lastInsertRowid);
    for (const f of o.items) await db.run("INSERT INTO ordenes_pago_items (orden_pago_id,factura_id,importe,tipo,descripcion) VALUES (?,?,0,'factura',?)", [id, f.id, `${f.tipo_comprobante} ${f.punto_venta}-${f.numero}`]);
    if (o.ret > 0) await db.run("INSERT INTO retenciones_aplicadas (orden_pago_id,tipo,descripcion,base_calculo,alicuota,importe,certificado_numero,fecha,cuit_retenido,retenido,comprobante_origen) VALUES (?,'ganancias','Retención de Ganancias (Tango)',?,0,?,?,?,?,?,?)", [id, o.bruto, o.ret, `Tango ${o.opm}`, o.fecha, o.prov.cuit, o.prov.razon_social, `Tango ${o.opm}`]);
    if (o.linea) await db.run("UPDATE extractos_lineas SET conciliado=1, referencia_tipo='orden_pago', referencia_id=? WHERE id=?", [id, o.linea.id]);
    await actualizarEstadoFacturas(o.items.map(f => f.id));
    const a = await asientoPago(id, "borrador"); if (!a.id) console.log("SIN ASIENTO", o.numero, a.motivo);
    if (o.items.length) await db.run(`UPDATE facturas_recibidas SET estado_pago='Pagado', pendiente_conciliar=0 WHERE id IN (${o.items.map(() => "?").join(",")}) AND estado='pagada'`, o.items.map(f => f.id));
  }
}
console.log(JSON.stringify({ ...R, sinFactura: R.sinFactura.length, factRevisar: R.factRevisar.length, opmSinProveedor: R.opmSinProveedor.length }, null, 1));
console.log("sinFactura:", R.sinFactura.slice(0, 12)); console.log("facturas a revisar con pago:", R.factRevisar); console.log("OPM sin proveedor:", R.opmSinProveedor.slice(0, 40).map(x => JSON.stringify(x)).join("\n"));
console.log(APLICAR ? "APLICADO" : "SIMULACIÓN (usar --aplicar)");
