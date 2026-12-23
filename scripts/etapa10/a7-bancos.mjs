// Bloque A.7: extracto Credicoop 2025-2026 línea a línea contra ContaFlow (completa Detalle / Empresa fantasía / Cta Tango / Comentario)
// y carga de 2024 (libros Tango) como extracto propio de la cuenta «Credicoop (libros Tango 2024)». Simula salvo --aplicar.
import { APLICAR, db, hoja, iso, txt, redondear, pesos } from "./comun.mjs";
const ex = hoja("06_Bancos_Credicoop_2024-2026.xlsx", "Credicoop 2025-2026 extracto");
const cf = await db.all("select l.*, e.fecha_desde from extractos_lineas l join extractos_bancarios e on e.id=l.extracto_id order by l.fecha, l.id");
console.log("paquete", ex.length, "CF", cf.length);
// emparejar por orden dentro de (fecha, débito, crédito)
const key = (f, d, c) => `${f}|${redondear(d).toFixed(2)}|${redondear(c).toFixed(2)}`;
const pool = new Map(); for (const l of cf) (pool.get(key(l.fecha, l.debito, l.credito)) ?? pool.set(key(l.fecha, l.debito, l.credito), []).get(key(l.fecha, l.debito, l.credito))).push(l);
const sinPar = [], cambios = []; let saldoPrimero = null;
for (const r of ex) {
  const k = key(iso(r.Fecha), r.Debito, r.Credito); const c = pool.get(k)?.shift();
  if (!c) { sinPar.push([iso(r.Fecha), txt(r.Concepto).slice(0, 50), r.Debito, r.Credito, r.Saldo]); continue; }
  const set = {};
  const v = { comentario: txt(r.Detalle), linea_negocio: txt(r.Empresa_fantasia), cuenta_tango: r.Cta_Tango == null ? "" : String(r.Cta_Tango), comentario_ro: txt(r.Comentario) };
  if (v.comentario && txt(c.comentario) !== v.comentario) set.comentario = v.comentario;
  if (v.linea_negocio && txt(c.linea_negocio) !== v.linea_negocio) set.linea_negocio = v.linea_negocio;
  if (v.cuenta_tango && txt(c.cuenta_tango) !== v.cuenta_tango) set.cuenta_tango = v.cuenta_tango;
  if (v.comentario_ro && txt(c.comentario_ro) !== v.comentario_ro) set.comentario_ro = v.comentario_ro;
  if (Math.abs(redondear(c.saldo) - redondear(r.Saldo)) > 0.01) set._saldo = [c.saldo, r.Saldo];
  if (Object.keys(set).length) cambios.push({ id: c.id, fecha: c.fecha, set });
}
const sobran = [...pool.values()].flat();
console.log("sin par en CF (paquete→CF):", sinPar.length); sinPar.slice(0, 20).forEach(x => console.log(" ", JSON.stringify(x)));
console.log("líneas de CF sin par en el paquete:", sobran.length); sobran.slice(0, 20).forEach(l => console.log(" ", l.fecha, l.descripcion.slice(0, 50), l.debito, l.credito, l.saldo));
const conSaldo = cambios.filter(c => c.set._saldo); console.log("líneas con saldo distinto:", conSaldo.length, conSaldo.slice(0, 10).map(c => [c.id, c.fecha, c.set._saldo]));
const campos = {}; for (const c of cambios) for (const k of Object.keys(c.set)) campos[k] = (campos[k] || 0) + 1; console.log("campos a completar:", campos, "líneas", cambios.length);
if (APLICAR) for (const c of cambios) { const s = { ...c.set }; delete s._saldo; if (Object.keys(s).length) await db.run(`UPDATE extractos_lineas SET ${Object.keys(s).map(k => k + "=?").join(",")} WHERE id=?`, [...Object.values(s), c.id]); }
// saldos de control
const ult = ex[ex.length - 1]; console.log("último saldo paquete", iso(ult.Fecha), pesos(ult.Saldo));
const filaJun = ex.filter(r => iso(r.Fecha) <= "2026-06-30").pop(), filaJul = ex.find(r => iso(r.Fecha) >= "2026-07-01");
console.log("30/06/2026:", iso(filaJun.Fecha), pesos(filaJun.Saldo), "| primera 01/07:", iso(filaJul.Fecha), txt(filaJul.Concepto).slice(0, 40), pesos(filaJul.Saldo), filaJul.Debito, filaJul.Credito, "| saldo previo implícito", pesos(redondear(filaJul.Saldo + filaJul.Debito - filaJul.Credito)));
console.log(APLICAR ? "APLICADO" : "SIMULACIÓN");
// ── 2024 según libros Tango: extracto propio, sin mezclar con el extracto real ──
const lb = hoja("06_Bancos_Credicoop_2024-2026.xlsx", "Credicoop 2024 libros Tango");
// Un solo banco (Credicoop): el extracto de 2024 queda marcado con origen 'libros_tango_2024' dentro de la misma cuenta
const cta = { id: 13 };
const ya = await db.get("select id from extractos_bancarios where origen='libros_tango_2024'");
const sumD = redondear(lb.reduce((a, r) => a + r.Debito, 0)), sumC = redondear(lb.reduce((a, r) => a + r.Credito, 0));
const sIni = redondear(lb[0].Saldo + lb[0].Debito - lb[0].Credito), sFin = redondear(lb[lb.length - 1].Saldo);
console.log("2024 libros:", lb.length, "líneas | saldo inicial", pesos(sIni), "débitos", pesos(sumD), "créditos", pesos(sumC), "saldo final", pesos(sFin), "| control", pesos(redondear(sIni - sumD + sumC)));
const dif = redondear(7906085.63 - sFin); console.log("dif libros 31/12/2024 vs extracto 01/01/2025:", pesos(dif));
if (APLICAR && cta && !ya) {
  const obs = `Saldo según libros de Tango al 31/12/2024: ${pesos(sFin)}. El extracto bancario real de 2025 abre en 7.906.085,63: diferencia de ${pesos(dif)} sin explicar en el paquete (no se ajusta).`;
  const r = await db.run("INSERT INTO extractos_bancarios (cuenta_bancaria_id,fecha_desde,fecha_hasta,saldo_inicial,saldo_final,total_debitos,total_creditos,cantidad_lineas,nombre_archivo,observaciones,origen) VALUES (?,?,?,?,?,?,?,?,?,?,'libros_tango_2024')",
    [cta.id, iso(lb[0].Fecha), iso(lb[lb.length - 1].Fecha), sIni, sFin, sumD, sumC, lb.length, "06_Bancos_Credicoop_2024-2026.xlsx · Credicoop 2024 libros Tango", obs]);
  const eid = Number(r.lastInsertRowid);
  const opsM = new Map((await db.all("select id,op_nro_tango n from ordenes_pago where origen='paquete_2024_2026' and op_nro_tango like 'OPM %'")).map(o => [o.n, o.id]));
  let vinc = 0;
  for (const l of lb) {
    const comp = txt(l.Nro_cpbte ?? l.Nro_Cpbte); const opId = opsM.get(comp);
    await db.run(`INSERT INTO extractos_lineas (extracto_id,fecha,descripcion,referencia,debito,credito,saldo,conciliado,referencia_tipo,referencia_id,nro_comprobante,comentario,linea_negocio,cuenta_tango,origen) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'libros_tango_2024')`,
      [eid, iso(l.Fecha), txt(l.Concepto), comp, l.Debito, l.Credito, l.Saldo, opId ? 1 : 0, opId ? "orden_pago" : "", opId ?? null, comp, txt(l.Detalle), txt(l.Empresa_fantasia), l.Cta_Tango == null ? "" : String(l.Cta_Tango)]);
    if (opId) vinc++;
  }
    console.log("extracto 2024 cargado", eid, "líneas vinculadas a OP:", vinc);
}
