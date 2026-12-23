// Tablas del cierre de la etapa 10 → docs/.cierre-tablas.md (las incluye f-doc.mjs). Solo lee.
import fs from "fs";
import { db, hoja, iso, txt, redondear, pesos } from "./comun.mjs";
const out = []; const w = (...l) => out.push(...l);
const ok = b => (b ? "✅" : "🔴");
const cta = {}; for (const c of ["11408", "11409", "11413"]) cta[c] = (await db.get("select id from plan_cuentas where codigo=?", [c])).id;
async function asentado(cond) { const o = {}; for (const [c, id] of Object.entries(cta)) o[c] = redondear((await db.get(`select coalesce(sum(l.debe-l.haber),0) s from asientos_lineas l join asientos a on a.id=l.asiento_id and a.referencia_tipo='recibo_cobro' and a.reversa_de is null and a.reversado_por is null join recibos_cobro r on r.id=a.referencia_id and coalesce(r.anulado,0)=0 where l.cuenta_id=? and ${cond}`, [id])).s); return o; }
const porRecibo = async () => { const o = { ganancias: 0, iibb: 0, sin_identificar: 0 }; for (const r of await db.all("select tipo, sum(importe) s from retenciones_sufridas where coalesce(recibo_id,0)=0 and coalesce(recibo_tango,'')<>'' group by tipo")) o[r.tipo] = redondear(r.s); return o; };
const A = hoja("09_Retenciones_en_Cobros.xlsx", "Cobros 2024-2025 Tango").filter(r => iso(r.Fecha));
const B = hoja("09_Retenciones_en_Cobros.xlsx", "Cobros 2026 Banco vs FC").filter(r => iso(r["Fecha cobro"]));
const sum = (a, k) => redondear(a.reduce((x, r) => x + (Number(r[k]) || 0), 0));
const a1 = await asentado("r.fecha<'2026-01-01'"), a2 = await asentado("r.fecha>='2026-01-01'"), pr = await porRecibo();
const omd = 243000;
w("### 0.1 Retenciones sufridas: planilla contra ContaFlow, por cuenta", "",
  "| Período | Cuenta | Planilla `09_Retenciones_en_Cobros` | ContaFlow (asientos) | ContaFlow (a nivel de recibo de Tango, sin asiento) | Total ContaFlow | |", "|---|---|---:|---:|---:|---:|---|");
const f1 = (per, cuenta, pl, as, rec, extra = 0, nota = "") => { const tot = redondear(as + rec); w(`| ${per} | ${cuenta} | ${pesos(pl)} | ${pesos(as)} | ${rec ? pesos(rec) : "—"} | ${pesos(tot)} | ${ok(Math.abs(tot - extra - pl) < 0.01)}${nota} |`); };
f1("2024-2025", "11408 Ganancias", sum(A, "Ret. Ganancias (11408)"), a1["11408"], pr.ganancias);
f1("2024-2025", "11409 IIBB", sum(A, "Ret. IIBB (11409)"), a1["11409"], pr.iibb);
f1("2024-2025", "11413 sin identificar", sum(A, "Ret. sin identificar (11413)"), a1["11413"], pr.sin_identificar);
w(`| 2024-2025 | **Total** | **${pesos(sum(A, "Total retenciones"))}** | ${pesos(a1["11408"] + a1["11409"] + a1["11413"])} | ${pesos(pr.ganancias + pr.iibb + pr.sin_identificar)} | **${pesos(a1["11408"] + a1["11409"] + a1["11413"] + pr.ganancias + pr.iibb + pr.sin_identificar)}** | ${ok(Math.abs(a1["11408"] + a1["11409"] + a1["11413"] + pr.ganancias + pr.iibb + pr.sin_identificar - sum(A, "Total retenciones")) < 0.01)} |`);
f1("2026", "11408 Ganancias", sum(B, "Ret. Ganancias (certificado)"), a2["11408"], 0);
f1("2026", "11409 IIBB", sum(B, "Ret. IIBB (certificado)"), a2["11409"], 0, omd, " (+ $ 243.000 de OMD, punto 11 de Ro, que la planilla no trae)");
f1("2026", "11413 sin certificado", sum(B, "Diferencia sin certificado"), a2["11413"], 0);
w("", "Con la reclasificación de La Matanza, en 2026 quedan **$ " + pesos(sum(B, "Diferencia sin certificado")) + "** sin certificado (antes $ 22.183.967,39).", "");
// ── 8 recibos ──
w("### 0.2 Los 8 recibos de Tango sin factura única (para que Ro los revise uno por uno)", "",
  "En Tango las retenciones se registran por recibo: quedaron cargadas así (pantalla **Retenciones sufridas → Por recibo de Tango**), con la cuenta de la planilla y **sin asiento** hasta que Ro asigne la factura (un asiento sin factura cancelaría Deudores por Ventas sin nada que cancelar: el control 11301 dejaría de ser solo la apertura 2023).", "");
const MAP = { matanza: [27], cabrera: ["TKG"], minor: ["LATINA"] };
const clientesDe = async k => (k === "matanza") ? await db.all("select id,razon_social from clientes where id=27") : await db.all("select id,razon_social from clientes where razon_social like ?", [`${k === "cabrera" ? "TKG" : "LATINA"}%`]);
for (const r of A.filter(r => ["REC 58", "REC 61", "REC 21", "REC 24", "REC 203", "REC 193", "REC 198", "REC 200"].includes(txt(r["Recibo Tango"])))) {
  const k = txt(r["Recibo Tango"]), f = iso(r.Fecha), ley = txt(r["Leyenda (cliente / FC)"]), imp = r["Imputado a Deudores (11301)"], ban = r["Ingreso Banco (11154)"];
  const g = r["Ret. Ganancias (11408)"] || 0, i = r["Ret. IIBB (11409)"] || 0, s = r["Ret. sin identificar (11413)"] || 0;
  const clave = /matanza/i.test(ley) ? "matanza" : /cabrera/i.test(ley) ? "cabrera" : "minor";
  const ids = (await clientesDe(clave)).map(c => c.id);
  const cand = ids.length ? await db.all(`select f.numero, f.fecha_emision, f.importe_total, f.estado, f.fecha_cobro, c.razon_social cli,
      (select group_concat(coalesce(nullif(r.numero_tango,''), r.numero)) from recibos_cobro_items i join recibos_cobro r on r.id=i.recibo_id and coalesce(r.anulado,0)=0 where i.factura_id=f.id) rec
     from facturas_emitidas f join clientes c on c.id=f.cliente_id where f.cliente_id in (${ids.join(",")}) and f.tipo_comprobante not like 'Nota%' and f.fecha_emision<=? and f.fecha_emision>=date(?, '-150 days')
     order by (abs(f.importe_total-?)<0.02) desc, abs(julianday(?)-julianday(f.fecha_emision)) limit 6`, [f, f, imp, f]) : [];
  w(`**${k}** · ${f.split("-").reverse().join("/")} · «${ley}»`, "",
    `- Cobrado (ingreso banco): $ ${pesos(ban)} · imputado a deudores: $ ${pesos(imp)}`,
    `- Retenciones: ${g ? `Ganancias 11408 $ ${pesos(g)}` : ""}${g && (i || s) ? " · " : ""}${i ? `IIBB 11409 $ ${pesos(i)}` : ""}${i && s ? " · " : ""}${s ? `sin identificar 11413 $ ${pesos(s)}` : ""} (total $ ${pesos(g + i + s)})`,
    `- Facturas candidatas del mismo cliente: ` + (cand.length ? "" : "ninguna en ContaFlow"));
  for (const c of cand) w(`  - FC ${c.numero} · ${c.fecha_emision} · $ ${pesos(c.importe_total)} · ${c.estado}${c.rec ? ` · ya cobrada con ${c.rec}` : ""}${Math.abs(c.importe_total - imp) < 0.02 ? " · **mismo importe**" : ""}`);
  w("");
}
// ── Matanza ──
w("### 0.3 La Matanza 2026: 30 certificados (15 Ganancias + 15 IIBB)", "", "| FC | OP Municipalidad | Cert. Ganancias | Ganancias | Cert. IIBB | IIBB | Recibo | Nota |", "|---|---:|---|---:|---|---:|---|---|");
const rows = await db.all(`select cast(fe.numero as integer) fc, r.numero rec, g.certificado_numero cg, g.importe ig, i.certificado_numero ci, i.importe ii, g.observaciones og
  from recibos_cobro r join recibos_cobro_items it on it.recibo_id=r.id join facturas_emitidas fe on fe.id=it.factura_id
  join retenciones_sufridas g on g.recibo_id=r.id and g.tipo='ganancias' and g.certificado_path like '%MATANZA%' join retenciones_sufridas i on i.recibo_id=r.id and i.tipo='iibb' and i.certificado_path like '%MATANZA%' where coalesce(r.anulado,0)=0 order by fc`);
let tg = 0, ti = 0;
for (const x of rows) { tg += x.ig; ti += x.ii; const op = (x.og.match(/OP Municipalidad (\d+)/) || [])[1]; w(`| ${x.fc} | ${op} | N° ${x.cg} | ${pesos(x.ig)} | N° ${x.ci} | ${pesos(x.ii)} | ${x.rec} | ${/por orden/.test(x.og) ? "OP asignada por orden: el certificado no indica la factura" : ""} |`); }
w(`| **Total** | | | **${pesos(tg)}** | | **${pesos(ti)}** | | ${ok(Math.abs(tg - 5641216.88) < .01 && Math.abs(ti - 8580000) < .01)} contra la planilla de Ro ($ 5.641.216,88 y $ 8.580.000,00) |`, "");
fs.writeFileSync("docs/.cierre-tablas.md", out.join("\n") + "\n");
console.log("ok", rows.length);
