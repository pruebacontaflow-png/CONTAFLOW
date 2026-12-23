// Bloque E: recibos reales 2024-2026. Un recibo por cada cobro identificado del paquete ("Cobros por factura" y "Recibos Tango 2024-2025"),
// con el importe que efectivamente entró por banco, vinculado a la línea del extracto, con su asiento de cobro (sin duplicar el existente).
// Si entró menos que la factura, la diferencia queda como SALDO A REVISAR (no hay certificados de retención en el paquete).
import { APLICAR, db, hoja, iso, txt, norm, redondear, pesos, pvNum, lib } from "./comun.mjs";
const { insertarAsiento } = lib("asientos-auto");
const { reversarAsiento } = lib("asientos-reverso");

if (APLICAR) {
  for (const [t, c] of [["recibos_cobro", "numero_tango TEXT DEFAULT ''"], ["recibos_cobro", "origen TEXT DEFAULT ''"], ["recibos_cobro", "linea_extracto_id INTEGER DEFAULT NULL"], ["recibos_cobro", "diferencia REAL DEFAULT 0"], ["recibos_cobro", "motivo_diferencia TEXT DEFAULT ''"]]) {
    const cols = (await db.all(`pragma table_info(${t})`)).map(r => r.name); if (!cols.includes(c.split(" ")[0])) await db.run(`ALTER TABLE ${t} ADD COLUMN ${c}`);
  }
  await db.run(`CREATE TABLE IF NOT EXISTS retenciones_sufridas (id INTEGER PRIMARY KEY AUTOINCREMENT, recibo_id INTEGER NOT NULL, tipo TEXT NOT NULL DEFAULT '', certificado_numero TEXT NOT NULL DEFAULT '', fecha TEXT DEFAULT '', importe REAL NOT NULL DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))`);
}
const yaHechos = APLICAR || (await db.all("pragma table_info(recibos_cobro)")).some(c => c.name === "numero_tango")
  ? new Set((await db.all("select numero_tango n from recibos_cobro where origen='paquete_2024_2026'")).map(r => r.n)) : new Set();

// ── Datos de partida ───────────────────────────────────────────────────────
const rs = hoja("05_Pagos_Cobros_y_Lotes.xlsx", "Recibos Tango 2024-2025");
const cobros = hoja("05_Pagos_Cobros_y_Lotes.xlsx", "Cobros por factura");
const g = new Map(); for (const r of rs) (g.get(txt(r.Comprobante)) ?? g.set(txt(r.Comprobante), []).get(txt(r.Comprobante))).push(r);
const recTango = [...g.entries()].map(([k, v]) => ({
  k, fecha: iso(v[0].Fecha), ley: txt(v[0].Leyenda),
  banco: redondear(v.filter(x => Number(x.Cuenta) === 11154).reduce((a, x) => a + x.Debe, 0)),
  cxc: redondear(v.filter(x => Number(x.Cuenta) === 11301).reduce((a, x) => a + x.Haber - x.Debe, 0)),
  ret: redondear(v.filter(x => [11408, 11409, 11413].includes(Number(x.Cuenta))).reduce((a, x) => a + x.Debe, 0)),
})).filter(r => r.cxc > 0);
const fe = await db.all(`select f.id,f.cliente_id,f.punto_venta,f.numero,f.tipo_comprobante,f.importe_total,f.estado,f.fecha_emision,c.razon_social cli from facturas_emitidas f join clientes c on c.id=f.cliente_id`);
const feKey = (pv, n) => fe.filter(f => String(f.punto_venta).padStart(5, "0") === pv && String(f.numero).padStart(8, "0") === n && !/Cr[eé]dito/.test(f.tipo_comprobante));
const lineasCred = await db.all(`select l.*, e.origen eorigen from extractos_lineas l join extractos_bancarios e on e.id=l.extracto_id where l.credito>0`);
const reclamadas = new Set((await db.all("select linea_extracto_id i from recibos_cobro where linea_extracto_id is not null and coalesce(anulado,0)=0").catch(() => [])).map(r => r.i));

// ── Armado de los cobros ───────────────────────────────────────────────────
const lista = []; const sinIdentificar = [], conflictos = [];
const cobPorRec = new Map(); for (const c of cobros) { const m = /Tango (REC \d+)/.exec(txt(c.Origen)); if (m) (cobPorRec.get(m[1]) ?? cobPorRec.set(m[1], []).get(m[1])).push(c); }
const facturasDeCobros = new Set();
for (const c of cobros) { const [pv, n] = pvNum(c.Factura); if (!/Tango REC/.test(txt(c.Origen))) continue; for (const f of feKey(pv, n)) if (norm(f.cli).split(" ")[0] === norm(c.Cliente).split(" ")[0]) facturasDeCobros.add(f.id); }
for (const r of recTango) {
  let facts = [];
  if (cobPorRec.has(r.k)) {
    for (const c of cobPorRec.get(r.k)) { const [pv, n] = pvNum(c.Factura); const cand = feKey(pv, n).filter(f => norm(f.cli).split(" ")[0] === norm(c.Cliente).split(" ")[0] || norm(f.cli).includes(norm(c.Cliente)) || norm(c.Cliente).includes(norm(f.cli)));
      const f = cand.length === 1 ? cand[0] : feKey(pv, n).find(x => Math.abs(x.importe_total - c.Total_factura) < 0.02); if (f) facts.push(f); }
    if (facts.length !== cobPorRec.get(r.k).length) { conflictos.push([r.k, "factura del cobro no encontrada en ContaFlow"]); continue; }
    r.via = "Cobros por factura";
  } else {
    const m = /FC?\.? ?(?:nro|n°|Nro)?\.? ?(\d+)/i.exec(r.ley); if (!m) { sinIdentificar.push(r); continue; }
    const n = String(Number(m[1])).padStart(8, "0"); const cand = fe.filter(f => String(f.numero).padStart(8, "0") === n && Math.abs(f.importe_total - r.cxc) < 0.02 && !/Cr[eé]dito/.test(f.tipo_comprobante));
    if (cand.length !== 1) { sinIdentificar.push(r); continue; } facts = cand; r.via = "Leyenda del asiento Tango";
  }
  // La leyenda de Tango a veces nombra una factura que otro cobro del paquete ya canceló: manda "Cobros por factura"
  if (r.via === "Leyenda del asiento Tango" && facts.some(f => facturasDeCobros.has(f.id) || lista.some(l => l.facts.some(x => x.id === f.id)))) { sinIdentificar.push({ ...r, motivo: "la leyenda nombra una factura que otro recibo del paquete ya canceló" }); continue; }
  if (facts.some(f => f.estado !== "cobrada")) { conflictos.push([r.k, `factura ${facts.map(f => f.punto_venta + "-" + f.numero + " " + f.estado)} no está cobrada en el paquete`]); continue; }
  if (Math.abs(redondear(facts.reduce((a, f) => a + f.importe_total, 0)) - r.cxc) > 0.02) { conflictos.push([r.k, `las facturas suman ${pesos(facts.reduce((a, f) => a + f.importe_total, 0))} y el recibo Tango ${pesos(r.cxc)}`]); continue; }
  lista.push({ ...r, facts, origen: "tango" });
}
// línea del extracto de cada recibo Tango
const libros = await db.all("select l.* from extractos_lineas l join extractos_bancarios e on e.id=l.extracto_id where e.origen='libros_tango_2024'");
for (const c of lista) {
  const ids = new Set(c.facts.map(f => f.id)); const dias = x => Math.abs(Date.parse(x.fecha) - Date.parse(c.fecha)) / 86400000;
  let l;
  if (c.fecha < "2025-01-01") l = libros.find(x => txt(x.referencia) === c.k && Math.abs(x.credito - c.banco) < 0.02);
  else {
    const cands = lineasCred.filter(x => x.eorigen !== "libros_tango_2024" && !reclamadas.has(x.id) && Math.abs(x.credito - c.banco) < 0.02 && dias(x) <= 4);
    l = cands.find(x => x.referencia_tipo === "factura_emitida" && ids.has(Number(x.referencia_id))) ?? cands.sort((a, b) => dias(a) - dias(b))[0];
  }
  if (l) { c.linea = l; reclamadas.add(l.id); }
}
// cobros de "Extracto Credicoop" (4) y resto de créditos del extracto ya vinculados a una factura
for (const c of cobros.filter(x => /Extracto/.test(txt(x.Origen)))) {
  const [pv, n] = pvNum(c.Factura); const f = feKey(pv, n).find(x => norm(x.cli).startsWith(norm(c.Cliente).split(" ")[0])); if (!f) { conflictos.push(["Extracto " + txt(c.Factura), "factura no encontrada"]); continue; }
  const l = lineasCred.find(x => !reclamadas.has(x.id) && x.referencia_tipo === "factura_emitida" && Number(x.referencia_id) === f.id);
  if (!l) { conflictos.push(["Extracto " + txt(c.Factura), "línea del extracto no encontrada"]); continue; }
  reclamadas.add(l.id); lista.push({ k: "", fecha: l.fecha, ley: txt(l.comentario), banco: l.credito, cxc: f.importe_total, facts: [f], linea: l, origen: "extracto", via: "Cobros por factura (Extracto Credicoop)" });
}
const factYaCubiertas = new Set(lista.flatMap(c => c.facts.map(f => f.id)));
const resto = lineasCred.filter(x => !reclamadas.has(x.id) && x.referencia_tipo === "factura_emitida" && x.eorigen !== "libros_tango_2024");
let extraSinFactura = 0;
for (const l of resto) {
  const f = fe.find(x => x.id === Number(l.referencia_id)); if (!f || f.estado !== "cobrada") { extraSinFactura++; continue; }
  if (factYaCubiertas.has(f.id)) continue; // ya tiene su recibo (por otra línea): no se duplica
  // «FC Nro 259 y 260» / «270,279 y 291»: una línea puede cobrar varias facturas del mismo cliente
  let facts = [f];
  const mm = /FC\.? ?Nro\.? ?([\d ,y]+)/i.exec(txt(l.comentario));
  if (mm) { const nums = mm[1].split(/[, y]+/).filter(Boolean).map(x => String(Number(x)).padStart(8, "0")); if (nums.length > 1) {
    const grp = nums.map(n => fe.find(x => x.cliente_id === f.cliente_id && String(x.numero).padStart(8, "0") === n && x.estado === "cobrada" && !factYaCubiertas.has(x.id) && !/Cr[eé]dito/.test(x.tipo_comprobante))).filter(Boolean);
    if (grp.length === nums.length) facts = grp; } }
  facts.forEach(x => factYaCubiertas.add(x.id)); reclamadas.add(l.id);
  lista.push({ k: "", fecha: l.fecha, ley: txt(l.comentario), banco: l.credito, cxc: redondear(facts.reduce((a, x) => a + x.importe_total, 0)), facts, linea: l, origen: "extracto", via: "Crédito del extracto vinculado a la factura" });
}
// Idempotencia: un cobro cuya factura ya tiene un recibo vigente no se vuelve a generar
const conRecibo = new Set((await db.all("select distinct i.factura_id f from recibos_cobro_items i join recibos_cobro r on r.id=i.recibo_id and coalesce(r.anulado,0)=0").catch(() => [])).map(r => r.f));
for (let i = lista.length - 1; i >= 0; i--) if (lista[i].facts.every(f => conRecibo.has(f.id))) lista.splice(i, 1);
lista.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.k.localeCompare(b.k, "es", { numeric: true }));
const conDif = lista.filter(c => redondear(c.cxc - c.banco) > 0.02), sobra = lista.filter(c => redondear(c.banco - c.cxc) > 0.02);
console.log({ recibosAGenerar: lista.length, tango: lista.filter(c => c.origen === "tango").length, extracto: lista.filter(c => c.origen === "extracto").length, conLinea: lista.filter(c => c.linea).length, conDiferencia: conDif.length, difTotal: pesos(conDif.reduce((a, c) => a + c.cxc - c.banco, 0)), ingresoMayorAFactura: sobra.length, tangoSinIdentificar: sinIdentificar.length, conflictos: conflictos.length, creditosSinFacturaCobrada: extraSinFactura });
conflictos.slice(0, 10).forEach(x => console.log("  conflicto", JSON.stringify(x)));
sobra.slice(0, 5).forEach(c => console.log("  ingreso > factura", c.k, c.fecha, pesos(c.banco), pesos(c.cxc)));
const cobradasSinRecibo = fe.filter(f => f.estado === "cobrada" && !factYaCubiertas.has(f.id)); console.log("facturas cobradas SIN cobro identificado (van a revisar):", cobradasSinRecibo.length, pesos(cobradasSinRecibo.reduce((a, f) => a + f.importe_total, 0)));
if (process.argv.includes("--detalle")) {
  for (const c of lista.filter(x => x.origen === "extracto")) { const d = redondear(c.cxc - c.banco); if (Math.abs(d) > 0.02) console.log("EXT", c.fecha, pesos(c.banco), "vs", pesos(c.cxc), "dif", pesos(d), "|", c.facts[0].cli.slice(0, 22), c.facts[0].numero, "|", (c.ley || "").slice(0, 60)); }
  for (const c of lista.filter(x => x.origen === "tango" && redondear(x.cxc - x.banco) > 0.02).slice(0, 12)) console.log("TAN", c.k, c.fecha, pesos(c.banco), "vs", pesos(c.cxc), "ret tango", pesos(c.ret));
}
if (!APLICAR) { console.log("SIMULACIÓN"); process.exit(0); }

// ── Escritura ──────────────────────────────────────────────────────────────
const ctaBanco = await db.get("select id, cuenta_contable_id from cuentas_bancarias where banco like '%Credicoop%' order by id limit 1");
const pc = async cod => (await db.get("select id from plan_cuentas where codigo=?", [cod])).id;
const [c11301, c11413] = [await pc("11301"), await pc("11413")];
const prox = {}; const sig = async anio => { if (!(anio in prox)) { const f = await db.all("select numero from recibos_cobro where numero like ?", [`RC-${anio}-%`]); prox[anio] = Math.max(0, ...f.map(r => parseInt(String(r.numero).slice(8), 10) || 0)); } return `RC-${anio}-${String(++prox[anio]).padStart(6, "0")}`; };
let creados = 0, relinkeados = 0, reversados = 0, nuevosAs = 0, sinAsiento = 0;
for (const c of lista) {
  if (c.k && yaHechos.has(c.k)) continue;
  const dif = redondear(Math.max(0, c.cxc - c.banco));
  const numero = await sig(c.fecha.slice(0, 4));
  const f0 = c.facts[0];
  const concepto = `Cobranza ${f0.cli} - ${c.facts.map(f => `${f.tipo_comprobante.replace("Factura ", "FC ")} ${f.punto_venta}-${f.numero}`).join(", ")}`;
  const r = await db.run(`INSERT INTO recibos_cobro (numero,fecha,cliente_id,importe,concepto,medio_cobro,cuenta_bancaria_id,creado_por,numero_tango,origen,linea_extracto_id,diferencia,motivo_diferencia) VALUES (?,?,?,?,?,'transferencia',?,'paquete_2024_2026',?,'paquete_2024_2026',?,?,?)`,
    [numero, c.fecha, f0.cliente_id, c.banco, concepto, ctaBanco.id, c.k, c.linea?.id ?? null, dif,
     dif ? `Entró ${pesos(c.banco)} y la factura es de ${pesos(c.cxc)}: la diferencia de ${pesos(dif)} no tiene certificado de retención en el paquete. Queda como saldo a revisar${c.ret ? ` (Tango la registró como retención ${pesos(c.ret)} en 11408/11409/11413)` : ""}.` : ""]);
  const rid = Number(r.lastInsertRowid); creados++;
  for (const f of c.facts) await db.run("insert into recibos_cobro_items (recibo_id,factura_id,importe) values (?,?,?)", [rid, f.id, f.importe_total]);
  if (c.linea) await db.run("update extractos_lineas set conciliado=1, referencia_tipo=case when coalesce(referencia_tipo,'')='' then 'factura_emitida' else referencia_tipo end, referencia_id=case when referencia_id is null then ? else referencia_id end where id=?", [f0.id, c.linea.id]);
  // asiento de cobro: se reutiliza el histórico (mismo importe) o se reversa y se genera el nuevo
  const previos = []; for (const f of c.facts) previos.push(...await db.all("select a.id, (select sum(debe) from asientos_lineas where asiento_id=a.id and cuenta_id=?) d from asientos a where a.referencia_tipo='factura_emitida' and a.referencia_id=? and a.tipo='cobro' and a.reversa_de is null and a.reversado_por is null", [ctaBanco.cuenta_contable_id, f.id]));
  if (previos.length === 1 && c.facts.length === 1 && !dif && Math.abs((previos[0].d ?? 0) - c.banco) < 0.01) {
    await db.run("update asientos set referencia_tipo='recibo_cobro', referencia_id=? where id=?", [rid, previos[0].id]); await db.run("update recibos_cobro set asiento_id=? where id=?", [previos[0].id, rid]); relinkeados++; continue;
  }
  for (const p of previos) { const rv = await reversarAsiento(p.id, { motivo: `Recibo ${numero}: el cobro se asienta con el importe que entró por banco`, usuario: "paquete_2024_2026" }); if (rv.id) reversados++; }
  const lineas = [{ cuenta_id: ctaBanco.cuenta_contable_id, descripcion: "Ingreso banco", debe: c.banco, haber: 0 }];
  if (dif) lineas.push({ cuenta_id: c11413, descripcion: "Diferencia sin certificado (a revisar)", debe: dif, haber: 0 });
  lineas.push({ cuenta_id: c11301, descripcion: "Cancelación cliente", debe: 0, haber: redondear(c.banco + dif) });
  const aid = await insertarAsiento(c.fecha, `Cobro recibo ${numero} – ${f0.cli}`, "automatico_cobro", rid, "recibo_cobro", lineas, "borrador");
  if (aid) { await db.run("update recibos_cobro set asiento_id=? where id=?", [aid, rid]); nuevosAs++; } else sinAsiento++;
}
console.log({ creados, asientoReutilizado: relinkeados, asientosReversados: reversados, asientosNuevos: nuevosAs, sinAsiento });
await db.run("create table if not exists informe_e (clave text primary key, valor text)");
await db.run("insert or replace into informe_e values ('sin_identificar', ?)", [JSON.stringify(sinIdentificar.map(r => [r.k, r.fecha, r.ley, r.cxc, r.banco]))]);
await db.run("insert or replace into informe_e values ('conflictos', ?)", [JSON.stringify(conflictos)]);
console.log("APLICADO");
