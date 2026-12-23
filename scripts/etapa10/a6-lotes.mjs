// Bloque A.6: cotejo de «Lotes de pago 2026» contra lotes_pago / lotes_pago_items de ContaFlow, y vínculo de cada ítem con su OP. Solo informa salvo --aplicar (completa op_id donde falte y es inequívoco).
import { APLICAR, db, hoja, iso, cuitSolo, txt, pvNum, redondear, pesos } from "./comun.mjs";
const lp = hoja("05_Pagos_Cobros_y_Lotes.xlsx", "Lotes de pago 2026");
const lotes = await db.all("select * from lotes_pago order by id");
const items = await db.all("select i.*, f.numero fnum, f.punto_venta fpv, f.tipo_comprobante ftipo, f.proveedor_id fprov from lotes_pago_items i left join facturas_recibidas f on f.id=i.factura_id");
const porLote = new Map(); for (const i of items) (porLote.get(i.lote_id) ?? porLote.set(i.lote_id, []).get(i.lote_id)).push(i);
const nombreIso = n => { const m = txt(n).match(/(\d{2})\.(\d{2})\.(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ""; };
// lotes del paquete agrupados por nombre
const gp = new Map(); for (const r of lp) (gp.get(txt(r.Lote)) ?? gp.set(txt(r.Lote), []).get(txt(r.Lote))).push(r);
console.log("lotes paquete", gp.size, "filas", lp.length, "total", pesos(lp.reduce((a, r) => a + r.Monto, 0)), "| lotes CF", lotes.length, "ítems", items.length, "total ítems", pesos(items.reduce((a, i) => a + i.importe, 0)));
const cfPorNombre = new Map(); for (const l of lotes) (cfPorNombre.get(txt(l.nombre).replace(/\s.*$/, "")) ?? cfPorNombre.set(txt(l.nombre).replace(/\s.*$/, ""), []).get(txt(l.nombre).replace(/\s.*$/, ""))).push(l);
const res = { loteSinCF: [], loteSoloCF: [], difItems: [], difTotal: [] };
for (const [nombre, rs] of gp) {
  const cands = cfPorNombre.get(nombre) || lotes.filter(l => l.fecha === nombreIso(nombre) || l.fecha_pago === nombreIso(nombre));
  if (!cands.length) { res.loteSinCF.push([nombre, rs.length, redondear(rs.reduce((a, r) => a + r.Monto, 0))]); continue; }
  const its = cands.flatMap(l => porLote.get(l.id) || []);
  const tp = redondear(rs.reduce((a, r) => a + r.Monto, 0)), tc = redondear(its.reduce((a, i) => a + i.importe, 0));
  if (rs.length !== its.length || Math.abs(tp - tc) > 0.05) res.difTotal.push([nombre, "paquete " + rs.length + " / " + pesos(tp), "CF " + its.length + " / " + pesos(tc), cands.map(l => l.nombre + " (" + l.estado + ")").join(", ")]);
}
for (const l of lotes) { const n = txt(l.nombre).replace(/\s.*$/, ""); if (!gp.has(n)) res.loteSoloCF.push([l.id, l.nombre, l.estado, l.fecha, (porLote.get(l.id) || []).length, pesos(l.total)]); }
console.log("Lotes del paquete sin lote en CF:", res.loteSinCF.length); res.loteSinCF.slice(0, 20).forEach(x => console.log(" ", JSON.stringify(x)));
console.log("Lotes con distinta cantidad/total:", res.difTotal.length); res.difTotal.slice(0, 25).forEach(x => console.log(" ", JSON.stringify(x)));
console.log("Lotes solo en CF:", res.loteSoloCF.length); res.loteSoloCF.slice(0, 15).forEach(x => console.log(" ", JSON.stringify(x)));
console.log("ítems de lotes ejecutados sin op_id:", items.filter(i => !i.op_id && lotes.find(l => l.id === i.lote_id)?.estado === "ejecutado").length);
// ── cotejo ítem por ítem ──
const nn = s => { const m = txt(s).match(/(\d{4,5})[-A-Z]*0*(\d{1,8})$/); return m ? Number(m[1]) + "-" + Number(m[2]) : txt(s); };
const dif = { soloPaquete: [], soloCF: [] }; const usados = new Set();
for (const [nombre, rs] of gp) {
  const base = nombre.replace(/^Prov\.? /, ""); const f = nombreIso(nombre);
  const ls = lotes.filter(l => (l.fecha === f || l.fecha_pago === f)); const its = ls.flatMap(l => (porLote.get(l.id) || []).map(i => ({ ...i, lote: l })));
  for (const r of rs) {
    const [pv, n] = pvNum(r.Numero); const clave = Number(pv) + "-" + Number(n);
    const i = its.find(x => !usados.has(x.id) && x.fnum && Number(x.fpv) + "-" + Number(x.fnum) === clave && cuitSolo(x.cuit) === cuitSolo(r.CUIT) || (!usados.has(x.id) && x.fnum && Number(x.fpv) + "-" + Number(x.fnum) === clave && Math.abs(x.importe - r.Monto) < 0.05));
    if (i) usados.add(i.id); else dif.soloPaquete.push([nombre, r.Proveedor, r.Numero, r.Monto]);
  }
}
for (const l of lotes.filter(l => String(l.fecha_pago || l.fecha).startsWith("2026"))) for (const i of porLote.get(l.id) || []) if (!usados.has(i.id)) dif.soloCF.push([l.nombre, l.estado, i.proveedor, i.comprobante || i.fnum, i.importe]);
console.log("ítems del paquete sin ítem en CF:", dif.soloPaquete.length); dif.soloPaquete.slice(0, 30).forEach(x => console.log(" ", JSON.stringify(x)));
console.log("ítems de CF 2026 sin fila en el paquete:", dif.soloCF.length); dif.soloCF.slice(0, 30).forEach(x => console.log(" ", JSON.stringify(x)));
