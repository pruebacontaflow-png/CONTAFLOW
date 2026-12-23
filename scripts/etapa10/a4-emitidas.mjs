// Bloque A.4: facturas emitidas 2024-2026 desde el paquete. Clave tipo + PV + número (+ cliente). Simula salvo --aplicar.
import { APLICAR, db, hoja, iso, cuitSolo, cuitFmt, norm, txt, tipoPaq, pvNum, esNC, redondear, copiarPdf, sumarDias, lib, pesos } from "./comun.mjs";
const fe = hoja("04_Facturas_Emitidas_2024-2026.xlsx", "Facturas emitidas");
const MAPA = { "Cobrado": ["cobrada", "Cobrado"], "Pendiente": ["cobro_pendiente", "No cobrado"], "Revisar": ["a_revisar", ""], "Anulada por NC": ["anulada", ""], "Nota de crédito": ["anulada", ""] };
const clientes = await db.all("select id,cuit,razon_social,plazo_dias from clientes");
const cCuit = new Map(clientes.map(c => [cuitSolo(c.cuit), c])); const cNom = new Map(clientes.map(c => [norm(c.razon_social), c]));
const cf = await db.all("select * from facturas_emitidas");
const k3 = (t, pv, n) => [t, Number(pv), Number(n)].join("|");
const mCf = new Map(cf.map(f => [k3(f.tipo_comprobante, f.punto_venta, f.numero), f]));
const LINEAS = { "TIME OUT": "TIME OUT", "GLUP STREAMING": "GLUP STREAMING", "IT CLICK": "IT CLICK" };
const R = { nuevas: 0, existentes: 0, sinFacturar: [], cambioEstado: {}, sinCliente: [], importes: [], pdfFaltan: 0, ncSinLink: [] };
const cambios = []; const ncs = []; const mapa = new Map(); const nuevosCobradas = [];
for (const r of fe) {
  if (txt(r.Estado) === "Sin facturar") { R.sinFacturar.push([r.Cliente, iso(r.Fecha), r.Concepto, r.Periodo, r.Total]); continue; }
  const tipo = tipoPaq(r.Tipo); const [pv, num] = pvNum(r.Numero); const nc = esNC(tipo);
  const cli = (r.CUIT_cliente && cCuit.get(cuitSolo(r.CUIT_cliente))) || cNom.get(norm(r.Cliente));
  if (!cli) { R.sinCliente.push([r.Cliente, r.Numero]); continue; }
  const f = mCf.get(k3(tipo, pv, num));
  const [estado, estadoCobro] = MAPA[txt(r.Estado)] ?? [null, null]; if (!estado) { console.log("ESTADO?", r.Estado); continue; }
  const sg = nc ? -1 : 1, total = redondear(sg * Math.abs(r.Total)), iva = redondear(sg * Math.abs(r.IVA || 0)), neto = redondear(total - iva);
  const fecha = iso(r.Fecha), fcobro = estado === "cobrada" ? iso(r.F_Cobro) : "";
  const fac = copiarPdf(r.Archivo_factura); if (fac === null) R.pdfFaltan++;
  const motivo = estado === "a_revisar" ? [r.Origen_estado, r.Obs_cobro].filter(Boolean).join(" · ") : "";
  const fantasia = txt(r.Empresa_fantasia).toUpperCase(); const linea = LINEAS[fantasia] || "";
  if (f) {
    R.existentes++; mapa.set(r, f.id);
    if (Math.abs(Math.abs(f.importe_total) - Math.abs(total)) > 0.01) R.importes.push([r.Cliente, r.Numero, f.importe_total, total]);
    const set = {}; if (f.estado !== estado) { set.estado = estado; const k = f.estado + "→" + estado; R.cambioEstado[k] = (R.cambioEstado[k] || 0) + 1; }
    if (!nc && estado !== "anulada" && f.estado_cobro !== estadoCobro) set.estado_cobro = estadoCobro;
    if (estado === "cobrada" && fcobro && f.fecha_cobro !== fcobro) set.fecha_cobro = fcobro;
    if (estado === "cobro_pendiente" && txt(f.fecha_cobro)) set.fecha_cobro = "";
    if (motivo && f.motivo_revision !== motivo) set.motivo_revision = motivo;
    if (fac && !txt(f.pdf_path)) set.pdf_path = fac;
    if (!txt(f.linea_negocio) && linea) set.linea_negocio = linea;
    if (r.CAE && !txt(f.cae)) set.cae = String(r.CAE);
    if (Object.keys(set).length) cambios.push({ id: f.id, set });
    if (nc) ncs.push({ id: f.id, r, cli, cf: f });
    continue;
  }
  R.nuevas++;
  const fila = { cliente_id: cli.id, tipo_comprobante: tipo, numero: num, punto_venta: pv, fecha_emision: fecha, fecha_vencimiento: sumarDias(fecha, Number(cli.plazo_dias) || 30),
    importe_neto: neto, tipo_iva: "21%", importe_iva: iva, importe_total: total, concepto: txt(r.Concepto), estado, estado_cobro: estadoCobro, fecha_cobro: fcobro, pdf_path: fac || "",
    cuit_receptor: cli.cuit && !/^SIN-CUIT/.test(cli.cuit) ? cli.cuit : (r.CUIT_cliente ? cuitFmt(cuitSolo(r.CUIT_cliente)) : ""), cae: r.CAE ? String(r.CAE) : "", moneda: "ARS", tipo_cambio: 1, neto_gravado: neto,
    origen: "paquete_2024_2026", motivo_revision: motivo, periodo: txt(r.Periodo), proyecto: txt(r.Proyecto), linea_negocio: linea, periodo_contable: fecha.slice(0, 7) };
  if (APLICAR) {
    const ks = Object.keys(fila); const res = await db.run(`INSERT INTO facturas_emitidas (${ks.join(",")}) VALUES (${ks.map(() => "?").join(",")})`, ks.map(k => fila[k]));
    const id = Number(res.lastInsertRowid); mapa.set(r, id); if (nc) ncs.push({ id, r, cli, cf: { nc_imputa_id: null } });
  }
}
if (APLICAR) for (const c of cambios) await db.run(`UPDATE facturas_emitidas SET ${Object.keys(c.set).map(k => k + "=?").join(",")} WHERE id=?`, [...Object.values(c.set), c.id]);
let ligadas = 0; const tomadas = new Set((await db.all('select nc_imputa_id i from facturas_emitidas where nc_imputa_id is not null')).map(x => Number(x.i)));
if (APLICAR) {
  const todas = await db.all("select id,cliente_id,tipo_comprobante,punto_venta,numero,estado,importe_total,fecha_emision from facturas_emitidas");
  for (const n of ncs) {
    if (n.cf.nc_imputa_id) continue;
    const m = txt(n.r.Obs_cobro).match(/Anula FC (\d{5})-(\d{8})/) || txt(n.r.Obs_cobro).match(/(\d{5})-(\d{8})/);
    let orig = m && todas.find(x => x.id !== n.id && x.punto_venta === m[1] && x.numero === m[2] && x.cliente_id === n.cli.id && !/^Nota de Cr/.test(x.tipo_comprobante));
    if (!orig && !m) orig = null;
    if (!orig) orig = todas.find(x => x.id !== n.id && x.cliente_id === n.cli.id && !/^Nota de Cr/.test(x.tipo_comprobante) && Math.abs(x.importe_total) === Math.abs(n.r.Total) && x.fecha_emision <= iso(n.r.Fecha) && x.estado === "anulada" && !tomadas.has(x.id));
    if (!orig) { R.ncSinLink.push([n.r.Cliente, n.r.Numero, n.r.Obs_cobro]); continue; }
    await db.run("UPDATE facturas_emitidas SET nc_imputa_id=? WHERE id=? AND nc_imputa_id IS NULL", [orig.id, n.id]); tomadas.add(orig.id); ligadas++;
  }
}
console.log(JSON.stringify({ ...R, cambiosFilas: cambios.length, ncs: ncs.length, ncLigadas: ligadas, sinFacturar: R.sinFacturar.length }, null, 1));
console.log(APLICAR ? "APLICADO" : "SIMULACIÓN (usar --aplicar)");
