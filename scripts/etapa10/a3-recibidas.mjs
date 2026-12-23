// Bloque A.3: facturas recibidas 2024-2026 desde el paquete. Clave CUIT + tipo + PV + número. Simula salvo --aplicar.
import { APLICAR, db, hoja, iso, cuitSolo, cuitFmt, norm, txt, tipoPaq, pvNum, esNC, redondear, copiarPdf, sumarDias, lib, pesos } from "./comun.mjs";
const fr = hoja("03_Facturas_Recibidas_2024-2026.xlsx", "Facturas recibidas");
const MAPA = {
  "Pagado": ["pagada", "Pagado"], "Pendiente": ["pendiente_pago", "No Pagado"], "No pagar": ["pendiente_pago", "NO PAGAR"],
  "Revisar": ["a_revisar", ""], "Anulada por NC": ["anulada", ""], "Nota de crédito": ["nc_aplicada", ""],
};
const provs = await db.all("select id,cuit,razon_social,nombre_en_cxp,cuenta_contable_id from proveedores");
const pCuit = new Map(provs.map(p => [cuitSolo(p.cuit), p])); const pNom = new Map(provs.flatMap(p => [[norm(p.razon_social), p], [norm(p.nombre_en_cxp), p]]).filter(([k]) => k));
const cf = await db.all("select f.*, p.cuit pcuit from facturas_recibidas f join proveedores p on p.id=f.proveedor_id");
const key = (c, t, pv, n) => [cuitSolo(c), t, Number(pv), Number(n)].join("|");
const mCf = new Map(); const invCf = new Map();
for (const f of cf) { if (f.tipo_comprobante === "Invoice (exterior)") invCf.set(f.proveedor_id + "|" + String(f.numero).replace(/^0+/, "").replace(/^#?/, ""), f); else mCf.set(key(f.cuit_emisor || f.pcuit, f.tipo_comprobante, f.punto_venta, f.numero), f); }
const reclamadas = new Set();
const clavesPaquete = new Set(fr.map(r => { const [pv, n] = pvNum(r.Numero); return key(r.CUIT, tipoPaq(r.Tipo), pv, n); }));
const identidades = [];
const R = { nuevas: 0, existentes: 0, cambioEstado: {}, sinProv: [], importesDistintos: [], ncSigno: 0, ncSinLink: [], pdfFaltan: 0, pdfCopiados: 0, compFaltan: 0 };
const nuevosIds = []; const cambios = []; const ncs = []; const mapaPaqCf = new Map();
for (const r of fr) {
  const tipo = tipoPaq(r.Tipo); const [pv, num] = pvNum(r.Numero); const nc = esNC(tipo);
  const prov = (r.CUIT && pCuit.get(cuitSolo(r.CUIT))) || pNom.get(norm(r.Proveedor));
  if (!prov) { R.sinProv.push([r.Proveedor, r.Numero]); continue; }
  const ext = tipo === "Invoice (exterior)";
  let f = ext ? invCf.get(prov.id + "|" + txt(r.Numero).replace(/^#/, "").replace(/^0+/, "")) : mCf.get(key(r.CUIT || prov.cuit, tipo, pv, num));
  let identidad = null;
  if (!f && !ext) { // mismo proveedor, fecha, importe y número pero otro PV/tipo: es el mismo comprobante con la identidad mal cargada → manda el paquete (ARCA)
    const c = cf.find(x => x.proveedor_id === prov.id && !reclamadas.has(x.id) && x.fecha_emision === iso(r.Fecha) && Math.abs(Math.abs(x.importe_total) - Math.abs(r.Total)) < 0.01 && Number(x.numero) === Number(num) && !clavesPaquete.has(key(x.cuit_emisor || x.pcuit, x.tipo_comprobante, x.punto_venta, x.numero)));
    if (c) { f = c; identidad = { tipo_comprobante: tipo, punto_venta: pv }; }
  }
  if (f) reclamadas.add(f.id);
  const [estado, estadoPago] = MAPA[txt(r.Estado)] ?? [null, null];
  if (!estado) { console.log("ESTADO DESCONOCIDO", r.Estado); continue; }
  const sg = nc ? -1 : 1; const total = redondear(sg * Math.abs(r.Total)); const iva = redondear(sg * Math.abs(r.IVA || 0)); const neto = redondear(total - iva);
  if (nc && r.Total > 0) R.ncSigno++;
  const fecha = iso(r.Fecha), fpago = estado === "pagada" ? iso(r.F_Pago) : "";
  const motivo = estado === "a_revisar" ? [r.Origen_estado, r.Obs_pago].filter(Boolean).join(" · ") : "";
  const fac = copiarPdf(r.Archivo_factura), comp = copiarPdf(r.Archivo_comprobante_pago);
  if (fac === null) R.pdfFaltan++; if (comp === null) R.compFaltan++;
  if (f) {
    R.existentes++; mapaPaqCf.set(r, f.id);
    if (Math.abs(Math.abs(f.importe_total) - Math.abs(total)) > 0.01) R.importesDistintos.push([prov.razon_social, r.Numero, f.importe_total, total]);
    const set = {};
    if (identidad && (f.tipo_comprobante !== tipo || f.punto_venta !== pv)) { Object.assign(set, identidad); identidades.push([prov.razon_social, `${f.tipo_comprobante} ${f.punto_venta}-${f.numero} → ${tipo} ${pv}-${num}`]); }
    if (f.estado !== estado) { set.estado = estado; const k = f.estado + "→" + estado; R.cambioEstado[k] = (R.cambioEstado[k] || 0) + 1; }
    if (estado !== "a_revisar" && estado !== "anulada" && estado !== "nc_aplicada" && f.estado_pago !== estadoPago && !(f.estado === estado && f.estado_pago.startsWith(estadoPago) && estadoPago)) set.estado_pago = estadoPago;
    if (estado === "a_revisar" && f.estado_pago) set.estado_pago = "";
    if (estado === "pagada" && fpago && !txt(f.fecha_pago)) set.fecha_pago = fpago;
    if (estado === "pendiente_pago" && txt(f.fecha_pago)) set.fecha_pago = "";
    if (motivo && f.motivo_revision !== motivo) set.motivo_revision = motivo;
    if (fac && !txt(f.pdf_path)) set.pdf_path = fac;
    if (comp && !txt(f.comprobante_pago_path)) set.comprobante_pago_path = comp;
    if (r.CAE && !txt(f.cae)) set.cae = String(r.CAE);
    if (Object.keys(set).length) cambios.push({ id: f.id, set, nombre: prov.razon_social, numero: r.Numero });
    if (nc) ncs.push({ id: f.id, r, prov, cf: f });
    continue;
  }
  R.nuevas++;
  const fila = { proveedor_id: prov.id, tipo_comprobante: tipo, numero: ext ? "00000" + txt(r.Numero) : num, punto_venta: ext ? "00000" : pv, fecha_emision: fecha, fecha_vencimiento: sumarDias(fecha, 30),
    importe_neto: neto, tipo_iva: "21%", importe_iva: iva, importe_total: total, concepto: txt(r.Concepto), estado, pdf_path: fac || "", cuit_emisor: r.CUIT ? cuitFmt(cuitSolo(r.CUIT)) : "",
    cae: r.CAE ? String(r.CAE) : "", moneda: /USD/.test(r.Moneda) ? "USD" : "ARS", tipo_cambio: 1, neto_gravado: neto, origen: "paquete_2024_2026", motivo_revision: motivo,
    fecha_pago: fpago, comprobante_pago_path: comp || "", estado_pago: estadoPago, periodo: txt(r.Periodo), proyecto: txt(r.Proyecto), centro_costo: txt(r.Centro_Costo), area: txt(r.Area),
    periodo_contable: fecha.slice(0, 7), comentario_admin: `Cargada desde el paquete 2024-2026 (${txt(r.Fuente)})` };
  if (APLICAR) {
    const ks = Object.keys(fila);
    const res = await db.run(`INSERT INTO facturas_recibidas (${ks.join(",")}) VALUES (${ks.map(() => "?").join(",")})`, ks.map(k => fila[k]));
    const id = Number(res.lastInsertRowid); nuevosIds.push(id); mapaPaqCf.set(r, id);
    if (nc) ncs.push({ id, r, prov, cf: { nc_imputa_id: null } });
  }
}
if (APLICAR) for (const c of cambios) await db.run(`UPDATE facturas_recibidas SET ${Object.keys(c.set).map(k => k + "=?").join(",")} WHERE id=?`, [...Object.values(c.set), c.id]);
// NC → factura que anula ("Anula FC 00010-00000079"); la factura queda anulada si el paquete la da por anulada
let ligadas = 0;
if (APLICAR) {
  const todas = await db.all("select f.id, f.proveedor_id, f.tipo_comprobante, f.punto_venta, f.numero, f.estado from facturas_recibidas f");
  const idx = new Map(todas.map(f => [f.proveedor_id + "|" + f.punto_venta + "|" + f.numero, f]));
  for (const n of ncs) {
    const m = txt(n.r.Obs_pago).match(/Anula FC (\d{5})-(\d{8})/); if (!m) { if (!n.cf.nc_imputa_id) R.ncSinLink.push([n.prov.razon_social, n.r.Numero]); continue; }
    const orig = idx.get(n.prov.id + "|" + m[1] + "|" + m[2]); if (!orig) { R.ncSinLink.push([n.prov.razon_social, n.r.Numero, "no encuentro FC " + m[1] + "-" + m[2]]); continue; }
    await db.run("UPDATE facturas_recibidas SET nc_imputa_id=? WHERE id=? AND (nc_imputa_id IS NULL OR nc_imputa_id=0)", [orig.id, n.id]); ligadas++;
    if (orig.estado !== "anulada") { const pq = fr.find(x => x.Estado === "Anulada por NC" && mapaPaqCf.get(x) === orig.id); if (pq) await db.run("UPDATE facturas_recibidas SET estado='anulada', comentario_admin=? WHERE id=?", [`Anulada por ${n.r.Tipo.replace(/^\d+ - /, "")} ${n.r.Numero}`, orig.id]); }
  }
}
console.log("IDENTIDAD CORREGIDA", identidades.length, identidades.slice(0,60).map(x=>x.join(": ")).join("\n"));
console.log("CF sin respaldo en el paquete:", cf.filter(x => !reclamadas.has(x.id) && !clavesPaquete.has(key(x.cuit_emisor || x.pcuit, x.tipo_comprobante, x.punto_venta, x.numero)) && x.tipo_comprobante !== "Invoice (exterior)").map(x => [x.id, x.pcuit, x.tipo_comprobante, x.punto_venta + "-" + x.numero, x.importe_total, x.estado].join(" ")).join("\n"));
console.log(JSON.stringify({ ...R, cambiosFilas: cambios.length, ncLigadas: ligadas, ncs: ncs.length, sinProv: R.sinProv.length ? R.sinProv : 0, importesDistintos: R.importesDistintos }, null, 1));
console.log(APLICAR ? "APLICADO" : "SIMULACIÓN (usar --aplicar)");
