// Pendientes etapa 11, punto 2 (punto 7 del checklist): centros de costo.
//  A) Unifica Viaticos+Viáticos → Viáticos, LJ+LUCAS JINKIS+Lucas Jinkis → Lucas Jinkis, Barreda+BARREDA → Barreda (los nombres viejos quedan como alias;
//     «Viáticos Comerciales», «VB - BARREDA» y «VB - PEPITA PISTO.» NO se tocan). No se borra historia: cada cambio queda en centros_costo_cambios.
//  B) Facturas sin centro (hoja «2 - Facturas sin centro» de Revisar - Centros de costo.xlsx, solo lectura): se asigna el centro SOLO si el proveedor usa el mismo
//     en el 80 % o más de sus facturas con centro («asignado por historial»); las demás quedan sin centro y marcadas «A revisar».
// Simula por defecto; --aplicar escribe (backup antes); --revertir deshace todo lo del lote.
import fs from "fs";
import { APLICAR, db, require, txt } from "../etapa10/comun.mjs";
const XLSX = require("xlsx");
const LOTE = "etapa11-pend-p2";
const HOJA = "C:/Users/rocio/Downloads/IT CLICK - Importacion ContaFlow/Revisar - Centros de costo.xlsx";
const L = (...a) => console.log(...a);
const GRUPOS = [
  { canon: "Viáticos", viejos: ["Viaticos", "Viáticos"] },
  { canon: "Lucas Jinkis", viejos: ["LJ", "LUCAS JINKIS", "Lucas Jinkis"] },
  { canon: "Barreda", viejos: ["Barreda", "BARREDA"] },
];
const UMBRAL = 0.8;
const log = (tabla, id, campo, ant, nuevo, motivo) =>
  db.run("INSERT INTO centros_costo_cambios (lote,tabla,registro_id,campo,valor_anterior,valor_nuevo,motivo) VALUES (?,?,?,?,?,?,?)", [LOTE, tabla, id, campo, ant, nuevo, motivo]);

if (process.argv.includes("--revertir")) {
  const cs = await db.all("SELECT * FROM centros_costo_cambios WHERE lote=? ORDER BY id DESC", [LOTE]);
  for (const c of cs) {
    if (c.tabla === "centros_costo_alias") await db.run("DELETE FROM centros_costo_alias WHERE id=?", [c.registro_id]);
    else if (c.tabla === "centros_costo") await db.run(`UPDATE centros_costo SET ${c.campo}=? WHERE id=?`, [c.valor_anterior, c.registro_id]);
    else await db.run(`UPDATE ${c.tabla} SET ${c.campo}=? WHERE id=?`, [c.valor_anterior ?? "", c.registro_id]);
  }
  await db.run("DELETE FROM centros_costo_cambios WHERE lote=?", [LOTE]);
  L("Revertido:", cs.length, "cambios");
  process.exit(0);
}
if ((await db.get("SELECT COUNT(*) n FROM centros_costo_cambios WHERE lote=?", [LOTE])).n) { L("Este lote ya se aplicó (usar --revertir antes de repetir)."); process.exit(0); }

// ───────────── A) Unificación de nombres ─────────────
const master = await db.all("SELECT id, nombre, activo FROM centros_costo");
const cambiosNombre = [];
for (const g of GRUPOS) {
  const filas = master.filter(m => g.viejos.some(v => v.toLowerCase() === m.nombre.toLowerCase()) || m.nombre.toLowerCase() === g.canon.toLowerCase());
  if (!filas.length) throw new Error("No hay centro en el maestro para " + g.canon);
  const principal = filas.find(m => m.nombre.toLowerCase() === g.canon.toLowerCase()) ?? filas[0];
  const factsAfect = await db.all("SELECT id, centro_costo FROM facturas_recibidas WHERE " + g.viejos.map(() => "TRIM(centro_costo)=?").join(" OR "), g.viejos);
  const provAfect = await db.all("SELECT id, centro_costo_defecto FROM proveedores WHERE " + g.viejos.map(() => "TRIM(centro_costo_defecto)=?").join(" OR "), g.viejos);
  const aCambiar = factsAfect.filter(f => txt(f.centro_costo) !== g.canon);
  L(`${g.canon}: maestro ${filas.map(f => `«${f.nombre}» (#${f.id})`).join(" + ")} → principal #${principal.id}; facturas a re-apuntar: ${aCambiar.length} de ${factsAfect.length}; proveedores con ese centro por defecto: ${provAfect.length}`);
  cambiosNombre.push({ g, principal, filas, aCambiar, provAfect });
}
if (APLICAR) {
  for (const { g, principal, filas, aCambiar, provAfect } of cambiosNombre) {
    if (principal.nombre !== g.canon) { await db.run("UPDATE centros_costo SET nombre=? WHERE id=?", [g.canon, principal.id]); await log("centros_costo", principal.id, "nombre", principal.nombre, g.canon, "unificación"); }
    for (const f of filas) if (f.id !== principal.id && f.activo) { await db.run("UPDATE centros_costo SET activo=0 WHERE id=?", [f.id]); await log("centros_costo", f.id, "activo", "1", "0", "unificado en " + g.canon); }
    const vistos = new Set();
    for (const v of [...g.viejos, ...filas.map(f => f.nombre)]) {
      if (v === g.canon || vistos.has(v.toLowerCase())) continue; vistos.add(v.toLowerCase());
      const r = await db.run("INSERT OR IGNORE INTO centros_costo_alias (alias, centro_id) VALUES (?,?)", [v, principal.id]);
      if (r.rowsAffected) await log("centros_costo_alias", Number(r.lastInsertRowid), "alta", "", v, "alias de " + g.canon);
    }
    for (const f of aCambiar) { await db.run("UPDATE facturas_recibidas SET centro_costo=? WHERE id=?", [g.canon, f.id]); await log("facturas_recibidas", f.id, "centro_costo", f.centro_costo, g.canon, "unificación"); }
    for (const p of provAfect) if (txt(p.centro_costo_defecto) !== g.canon) { await db.run("UPDATE proveedores SET centro_costo_defecto=? WHERE id=?", [g.canon, p.id]); await log("proveedores", p.id, "centro_costo_defecto", p.centro_costo_defecto, g.canon, "unificación"); }
  }
}

// ───────────── B) Facturas sin centro ─────────────
const serialAISO = n => new Date(Date.UTC(1899, 11, 30) + Number(n) * 86400000).toISOString().slice(0, 10);
const hoja = XLSX.utils.sheet_to_json(XLSX.readFile(HOJA).Sheets["2 - Facturas sin centro"], { header: 1, defval: null }).slice(1)
  .map(r => ({ fecha: serialAISO(r[0]), numero: txt(r[1]), cuit: txt(r[2]).replace(/\D/g, ""), prov: txt(r[3]), total: Number(r[6]), centro: txt(r[7]), conf: txt(r[8]), hist: txt(r[9]) }));
const canon = n => { const t = txt(n); const g = GRUPOS.find(x => x.viejos.some(v => v.toLowerCase() === t.toLowerCase())); return g ? g.canon : t; };
const conCentro = await db.all("SELECT proveedor_id, TRIM(centro_costo) c FROM facturas_recibidas WHERE TRIM(COALESCE(centro_costo,''))<>''");
const hist = new Map();
for (const f of conCentro) { const m = hist.get(f.proveedor_id) ?? new Map(); const c = canon(f.c); m.set(c, (m.get(c) ?? 0) + 1); hist.set(f.proveedor_id, m); }
const vacias = await db.all(`SELECT f.id, f.proveedor_id pid, f.punto_venta pv, f.numero n, f.fecha_emision fe, f.importe_total tot, f.estado, p.cuit, p.razon_social prov
  FROM facturas_recibidas f JOIN proveedores p ON p.id=f.proveedor_id WHERE TRIM(COALESCE(f.centro_costo,''))=''`);
const k = (cuit, num) => cuit.replace(/\D/g, "") + "|" + num;
const idxHoja = new Map(); for (const h of hoja) { const a = idxHoja.get(k(h.cuit, h.numero)) ?? []; a.push(h); idxHoja.set(k(h.cuit, h.numero), a); }
const stats = { clara: 0, mixta: 0, sin: 0, sheetClara: 0, difClase: [], difCentro: [], sinHoja: 0 };
const plan = [];
for (const f of vacias) {
  const h = hist.get(f.pid) ?? new Map(); const total = [...h.values()].reduce((a, b) => a + b, 0);
  const orden = [...h.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const top = orden[0];
  let clase, centro = "", nota;
  if (!total) { clase = "Sin historial"; nota = "Sin historial: el proveedor nunca tuvo un centro de costo asignado. A definir."; }
  else if (top[1] / total >= UMBRAL) { clase = "Clara"; centro = top[0]; nota = `Asignado por historial: el proveedor usa «${centro}» en ${top[1]} de sus ${total} facturas con centro (${Math.round((top[1] / total) * 100)} %).`; }
  else { clase = "Mixta"; nota = "El proveedor usa varios centros (" + orden.map(([c, n]) => `${c} (${n})`).join(", ") + "). A definir."; }
  const cand = (idxHoja.get(k(f.cuit, `${f.pv}-${f.n}`)) ?? []);
  const hh = cand.find(x => x.fecha === f.fe && Math.abs(x.total - f.tot) < 0.01) ?? (cand.length === 1 ? cand[0] : null);
  if (!hh) stats.sinHoja++;
  else {
    if (hh.conf !== clase) stats.difClase.push(`${f.prov} ${f.pv}-${f.n}: hoja «${hh.conf}», ahora «${clase}»`);
    else if (clase === "Clara" && canon(hh.centro) !== centro) stats.difCentro.push(`${f.prov} ${f.pv}-${f.n}: hoja «${hh.centro}», ahora «${centro}»`);
  }
  stats[clase === "Clara" ? "clara" : clase === "Mixta" ? "mixta" : "sin"]++;
  plan.push({ f, clase, centro, nota });
}
L("\nFacturas sin centro en la base:", vacias.length, "· en la hoja:", hoja.length);
L(`Con la regla del ${UMBRAL * 100} %: Clara ${stats.clara} (se asigna) · Mixta ${stats.mixta} · Sin historial ${stats.sin} (quedan vacías y marcadas «A revisar»)`);
L("Hoja (Ro): Clara", hoja.filter(h => h.conf === "Clara").length, "· Mixta", hoja.filter(h => h.conf === "Mixta").length, "· Sin historial", hoja.filter(h => h.conf === "Sin historial").length);
L("Facturas de la base que no están en la hoja:", stats.sinHoja, "· cambian de clase respecto de la hoja:", stats.difClase.length, "· cambian de centro:", stats.difCentro.length);
stats.difClase.slice(0, 40).forEach(x => L("  clase:", x)); stats.difCentro.slice(0, 20).forEach(x => L("  centro:", x));
const sinMatchHoja = hoja.filter(h => !vacias.some(f => k(f.cuit, `${f.pv}-${f.n}`) === k(h.cuit, h.numero)));
L("Filas de la hoja que ya no están sin centro en la base:", sinMatchHoja.length, sinMatchHoja.map(h => `${h.prov} ${h.numero}`).join("; "));
if (APLICAR) {
  for (const { f, clase, centro, nota } of plan) {
    if (clase === "Clara") { await db.run("UPDATE facturas_recibidas SET centro_costo=?, centro_origen='historial', centro_nota=? WHERE id=?", [centro, nota, f.id]); await log("facturas_recibidas", f.id, "centro_costo", "", centro, "asignado por historial"); }
    else await db.run("UPDATE facturas_recibidas SET centro_origen='a_revisar', centro_nota=? WHERE id=?", [nota, f.id]);
    await log("facturas_recibidas", f.id, "centro_origen", "", clase === "Clara" ? "historial" : "a_revisar", clase);
    await log("facturas_recibidas", f.id, "centro_nota", "", nota, clase);
  }
  L("\nAPLICADO.");
} else L("\nSIMULACIÓN (usar --aplicar para escribir).");
process.exit(0);
