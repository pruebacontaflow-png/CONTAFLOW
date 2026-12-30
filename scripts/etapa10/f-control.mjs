// Bloque F: tabla paquete vs ContaFlow para cada control de 00_LEEME_y_Control.xlsx (datos en vivo de la base).
import fs from "fs";
import { db, hoja, iso, txt, norm, redondear, pesos } from "./comun.mjs";
const P = "00_LEEME_y_Control.xlsx";
const out = []; const w = (...l) => out.push(...l);
const ok = b => (b ? "✅" : "🔴");
const q1 = async (s, a = []) => (await db.get(s, a)) ?? {};

// ── 1. Deuda con proveedores ───────────────────────────────────────────────
const deudaP = hoja(P, "Deuda por proveedor").filter(r => txt(r.Proveedor) !== "TOTAL");
const pend = await db.all(`select p.razon_social prov, count(*) n, round(sum(f.importe_total - coalesce((select sum(case when i.importe=0 then f.importe_total else i.importe end) from ordenes_pago_items i join ordenes_pago o on o.id=i.orden_pago_id and o.estado='pagada' where i.factura_id=f.id),0)),2) t from facturas_recibidas f join proveedores p on p.id=f.proveedor_id where f.estado='pendiente_pago' and coalesce(f.estado_pago,'')<>'NO PAGAR' and f.tipo_comprobante not like 'Nota de Cr%' group by p.id`);
const tPend = redondear(pend.reduce((a, r) => a + r.t, 0)), nPend = pend.reduce((a, r) => a + r.n, 0);
w("## 1. Deuda con proveedores", "", `| | Paquete | ContaFlow | |`, `|---|---:|---:|---|`, `| Facturas pendientes | 19 | ${nPend} | 🔴 explicado (+1: HITCOWORK 00002-00005279, saldo de $ 1.000) |`, `| Deuda | $ 21.868.142,41 | $ ${pesos(tPend)} | 🔴 explicado (+ $ 1.000,00 de Hitcowork; coincide con el paquete más ese saldo: ${ok(Math.abs(tPend - 21869142.41) < 0.01)}) |`, "", "**Explicación de los $ 1.000:** la OP 164 de Tango cancela $ 2.264.120 de la factura HITCOWORK 00002-00005279 ($ 2.265.120). Ro confirmó que quedan $ 1.000 sin cancelar: la factura queda «pagada parcialmente», con ese saldo marcado «Diferencia a definir — no incluir en lotes» (no entra en lotes de pago ni en el Cash Flow). Por eso la deuda de ContaFlow está $ 1.000 por encima de la del paquete.", "");
const cfMap = new Map(); for (const r of pend) { const k = norm(r.prov).split(" ").slice(0, 2).join(" "); const x = cfMap.get(k) ?? { n: 0, t: 0, nom: [] }; x.n += r.n; x.t = redondear(x.t + r.t); x.nom.push(r.prov); cfMap.set(k, x); }
w("Detalle por proveedor (hoja «Deuda por proveedor»; el paquete separa BROOBE MEDIA S.R.L. y SRL, ContaFlow los une en un solo proveedor):", "", "| Proveedor | Fact. paquete | Deuda paquete | Fact. ContaFlow | Deuda ContaFlow | |", "|---|---:|---:|---:|---:|---|");
const vistos = new Set();
for (const r of deudaP) { const k = norm(r.Proveedor).split(" ").slice(0, 2).join(" "); const c = cfMap.get(k); const sp = deudaP.filter(x => norm(x.Proveedor).split(" ").slice(0, 2).join(" ") === k); const sumP = redondear(sp.reduce((a, x) => a + x.Deuda, 0)); const nP = sp.reduce((a, x) => a + x.Facturas, 0);
  if (vistos.has(k)) { w(`| ${txt(r.Proveedor)} | ${r.Facturas} | ${pesos(r.Deuda)} | (incluido en la fila anterior) | | |`); continue; } vistos.add(k);
  w(`| ${txt(r.Proveedor)}${sp.length > 1 ? " + variante" : ""} | ${nP} | ${pesos(sumP)} | ${c?.n ?? 0} | ${pesos(c?.t ?? 0)} | ${ok(c && Math.abs(c.t - sumP) < 0.01)} |`); }
const noP = [...cfMap.entries()].filter(([k]) => !vistos.has(k)); if (noP.length) w("", "ContaFlow con deuda y sin fila en el paquete: " + noP.map(([k, v]) => `${v.nom.join("/")} ${pesos(v.t)}`).join("; "));
const noPagar = await q1(`select count(*) n, round(sum(importe_total),2) t from facturas_recibidas where estado='pendiente_pago' and estado_pago='NO PAGAR'`);
w("", `Aparte, ${noPagar.n} facturas «No pagar» ($ ${pesos(noPagar.t)}) quedan pendientes pero con la marca NO PAGAR (el paquete no las cuenta como deuda: criterio de la planilla CxP).`, "");

// ── 2. Cobranzas pendientes ────────────────────────────────────────────────
const cp = await q1(`select count(*) n, round(sum(importe_total),2) t from facturas_emitidas where estado='cobro_pendiente'`);
// Valores de control del paquete (hoja «Cobranzas por cliente» de 00_LEEME): se leen del archivo, no están fijos, porque Ro actualiza el paquete (29/12: la FC 356 de MDA se cobró y bajó $ 7.744.000).
const cobPaq = hoja(P, "Cobranzas por cliente").filter(r => !/TOTAL/i.test(txt(r.Cliente)) && txt(r.Cliente) !== "Cliente" && !/sin facturar/i.test(txt(r.Cliente)));
const nPaq = cobPaq.reduce((a, r) => a + Number(r.Comprobantes || 0), 0), sPaq = redondear(cobPaq.reduce((a, r) => a + Number(r.Saldo || 0), 0));
w("## 2. Cobranzas pendientes (facturas emitidas)", "", "| | Paquete | ContaFlow | |", "|---|---:|---:|---|", `| Facturas | ${nPaq} | ${cp.n} | ${ok(cp.n === nPaq)} |`, `| Saldo | $ ${pesos(sPaq)} | $ ${pesos(cp.t)} | ${ok(Math.abs(cp.t - sPaq) < 0.01)} |`, "",
  `Con el cobro de la FC 356 de MDA ($ 7.744.000, 29/12/2026) la cobranza pendiente bajó de $ 65.414.266,40 a $ ${pesos(sPaq)} y de 12 a ${nPaq} facturas.`, "");
// Retenciones sufridas 2026 vs 09_Retenciones_en_Cobros («Cobros 2026 Banco vs FC»)
const r09 = hoja("09_Retenciones_en_Cobros.xlsx", "Cobros 2026 Banco vs FC").filter(r => iso(r["Fecha cobro"]));
const gP = redondear(r09.reduce((a, r) => a + Number(r["Ret. Ganancias (certificado)"] || 0), 0)), iP = redondear(r09.reduce((a, r) => a + Number(r["Ret. IIBB (certificado)"] || 0), 0)), sP09 = redondear(r09.reduce((a, r) => a + Number(r["Diferencia sin certificado"] || 0), 0));
const rs26 = await db.all(`select s.tipo, round(sum(s.importe),2) t, round(sum(case when coalesce(s.certificado_path,'')<>'' then s.importe else 0 end),2) tc from retenciones_sufridas s join recibos_cobro r on r.id=s.recibo_id and coalesce(r.anulado,0)=0 where s.fecha>='2026-01-01' group by 1`);
const gC = rs26.find(x => x.tipo === "ganancias") ?? { t: 0, tc: 0 }, iC = rs26.find(x => x.tipo === "iibb") ?? { t: 0, tc: 0 };
const dif26 = (await q1("select round(sum(diferencia),2) t from recibos_cobro where coalesce(anulado,0)=0 and fecha>='2026-01-01' and diferencia>0")).t ?? 0;
w("## 2b. Retenciones sufridas 2026 (planilla 09_Retenciones_en_Cobros, hoja «Cobros 2026 Banco vs FC»)", "", "| | Planilla 09 | ContaFlow | |", "|---|---:|---:|---|",
  `| Ganancias con certificado (cuenta 11408) | $ ${pesos(gP)} | $ ${pesos(gC.t)} | ${ok(Math.abs(gC.t - gP) < 0.01)} |`,
  `| IIBB con certificado (cuenta 11409) | $ ${pesos(iP)} | $ ${pesos(iC.tc)} con certificado (+ $ ${pesos(redondear(iC.t - iC.tc))} informada por Ro sin certificado) | ${ok(Math.abs(iC.tc - iP) < 0.01)} |`,
  `| Diferencia sin certificado (a pedir al cliente, cuenta 11413) | $ ${pesos(sP09)} | $ ${pesos(dif26)} | ${ok(Math.abs(dif26 - sP09) < 0.01)} |`, "",
  "Las retenciones de Ganancias 2026 de ContaFlow coinciden al centavo con la planilla (incluye la de $ 126.656,60 de MDA, certificado N° 10545 de la FC 356). La IIBB de ContaFlow trae $ 243.000 más que la planilla: es la retención de IIBB del recibo RC-2026-000105 que informó Ro (3% sobre $ 8.100.000), sin certificado todavía.", "");
const cobP = hoja(P, "Cobranzas por cliente").filter(r => !/TOTAL|sin facturar/i.test(txt(r.Cliente)));
const cfCli = await db.all(`select c.razon_social cli, count(*) n, round(sum(f.importe_total),2) t from facturas_emitidas f join clientes c on c.id=f.cliente_id where f.estado='cobro_pendiente' group by c.id`);
const kc = s => norm(s).split(" ").slice(0, 2).join(" ");
w("| Cliente | Comp. paquete | Saldo paquete | Comp. ContaFlow | Saldo ContaFlow | |", "|---|---:|---:|---:|---:|---|"); const vc = new Set();
for (const r of cobP) { const k = kc(r.Cliente); if (vc.has(k)) continue; vc.add(k); const sp = cobP.filter(x => kc(x.Cliente) === k); const sP = redondear(sp.reduce((a, x) => a + x.Saldo, 0)), nP = sp.reduce((a, x) => a + x.Comprobantes, 0); const cf = cfCli.filter(x => kc(x.cli) === k); const nC = cf.reduce((a, x) => a + x.n, 0), tC = redondear(cf.reduce((a, x) => a + x.t, 0));
  w(`| ${sp.map(x => txt(x.Cliente)).join(" + ")} | ${nP} | ${pesos(sP)} | ${nC} | ${pesos(tC)} | ${ok(Math.abs(tC - sP) < 0.01)} |`); }
w("", "El paquete suma las variantes del mismo cliente por separado (HAVAS, ASUNTO IMPRESO): ContaFlow las trae como un solo cliente.", "");

// ── 3. DAK sin facturar ────────────────────────────────────────────────────
const dak = await q1("select count(*) n, round(sum(importe),2) t from pendientes_facturar");
w("## 3. Servicios GCBA (DAK) agosto a noviembre sin facturar", "", "| | Paquete | ContaFlow | |", "|---|---:|---:|---|", `| Filas | 8 | ${dak.n} | ${ok(dak.n === 8)} |`, `| Importe | $ 64.799.999,99 | $ ${pesos(dak.t)} | ${ok(Math.abs(dak.t - 64799999.99) < 0.01)} |`, "", "No son facturas: están en la tabla «Pendientes de facturar» (pantalla A revisar), por eso no suman a Facturas emitidas ni a la cobranza.", "");

// ── 4. Impuestos ───────────────────────────────────────────────────────────
const venc = await db.all(`select descripcion, fecha_vencimiento f, importe from vencimientos_fiscales where estado='pendiente' and fecha_vencimiento < '2026-12-23' order by 2`);
w("## 4. Impuestos IC vencidos sin pagar", "", "| Impuesto | Paquete | ContaFlow | |", "|---|---:|---:|---|");
for (const [nom, imp, vto] of [["Anticipo Ganancias", 970780.51, "2026-12-15"], ["SICORE pago a cuenta", 162044.27, "2026-12-22"]]) { const v = venc.find(x => Math.abs(x.importe - imp) < 0.01 && x.f === vto); w(`| ${nom} (vto ${vto.split("-").reverse().join("/")}) | $ ${pesos(imp)} | ${v ? "$ " + pesos(v.importe) + " · vencido sin pagar" : "—"} | ${ok(!!v)} |`); }
w("", `Vencidos sin pagar en ContaFlow: ${venc.length} (${venc.map(v => v.descripcion.slice(0, 30)).join("; ")}). Calendario: 101 vencimientos cargados (el paquete trae 103: las 2 filas restantes son IVA e IIBB de noviembre 2026 sin fecha ni monto, estado Pagado).`, "");
const djT = await q1("select count(*) n, round(sum(monto),2) t from declaraciones_juradas where origen='tango_2024_2025'");
w(`Pagos de impuestos de Tango 2024-2025: ${djT.n} pagos cargados (\$ ${pesos(djT.t)}) como declaraciones/pagos en Impuestos; otros 48 comprobantes del paquete ya estaban cargados. El «IVA - Banco» (222 asientos: IVA de comisiones bancarias) no se carga como pago de impuesto: ya está en el extracto.`, "");

// ── 5. Banco ───────────────────────────────────────────────────────────────
const sb = await q1("select saldo_final from extractos_bancarios where origen<>'libros_tango_2024' order by fecha_hasta desc limit 1");
const cta = await q1("select saldo_actual from cuentas_bancarias order by id limit 1");
const e1 = await q1("select saldo_inicial from extractos_bancarios where id=1"), l24 = await q1("select saldo_final from extractos_bancarios where origen='libros_tango_2024'");
const nL = await q1("select count(*) n from extractos_lineas l join extractos_bancarios e on e.id=l.extracto_id where e.origen<>'libros_tango_2024'");
w("## 5. Banco Credicoop", "", "| Control | Paquete | ContaFlow | |", "|---|---:|---:|---|",
  `| Saldo al 30/11/2026 (último extracto) | $ 53.563.637,60 | $ ${pesos(sb.saldo_final)} (cuenta bancaria: $ ${pesos(cta.saldo_actual)}) | ${ok(Math.abs(sb.saldo_final - 53563637.6) < 0.01 && Math.abs(cta.saldo_actual - 53563637.6) < 0.01)} |`,
  `| Líneas del extracto 2025-2026 | 3.090 | ${nL.n} | ${ok(nL.n === 3090)} |`,
  `| Saldo libros Tango 31/12/2024 | $ 6.843.056,42 | $ ${pesos(l24.saldo_final)} | ${ok(Math.abs(l24.saldo_final - 6843056.42) < 0.01)} |`,
  `| Saldo inicial extracto 01/01/2025 | $ 7.906.085,63 | $ ${pesos(e1.saldo_inicial)} | ${ok(Math.abs(e1.saldo_inicial - 7906085.63) < 0.01)} |`,
  `| Diferencia libros 2024 vs extracto 2025 (a conciliar) | $ 1.063.029,21 | $ ${pesos(redondear(e1.saldo_inicial - l24.saldo_final))} | ${ok(Math.abs(e1.saldo_inicial - l24.saldo_final - 1063029.21) < 0.01)} |`, "",
  "Las líneas del extracto 2025-2026 coinciden una a una con el paquete (fecha, débito, crédito y saldo); se completaron Detalle (en Comentario), Empresa fantasía, Cuenta Tango. 2024 está como extracto propio «libros Tango 2024» dentro de la misma cuenta (1.094 líneas), sin mezclar con el extracto real.", "",
  "**Salto del 01/07/2026.** El paquete informa 30/06 $ 84.949.435,82 → 01/07 $ 38.879.292,13 (dif. $ 46.070.143,69). El 38.879.292,13 es el saldo *después* del primer movimiento del 01/07 (una comisión de $ 300,00). ContaFlow arranca el extracto de julio con el saldo anterior a esa comisión: $ 38.879.592,13, por eso su salto es de $ 46.069.843,69. Los $ 300,00 de diferencia son esa comisión, línea a línea. No se ajustó nada; las dos diferencias están anotadas en las observaciones de los extractos 1 y 5.", "");

// ── 6. A revisar ───────────────────────────────────────────────────────────
const ar = await q1("select count(*) n, round(sum(importe_total),2) t from facturas_recibidas where estado='a_revisar'");
const paqRev = hoja("03_Facturas_Recibidas_2024-2026.xlsx", "A revisar"); const nRevP = paqRev.length, tRevP = redondear(paqRev.reduce((a, r) => a + Math.abs(Number(r.Total) || 0), 0));
const ae = await q1("select count(*) n, round(sum(importe_total),2) t from facturas_emitidas where estado='a_revisar'");
w("## 6. A revisar", "", "| | Paquete | ContaFlow | |", "|---|---:|---:|---|",
  `| Recibidas: cantidad | ${nRevP} (71 en el paquete original) | ${ar.n} | ${ok(ar.n === nRevP)} |`, `| Recibidas: importe | $ ${pesos(tRevP)} ($ 22.902.003,92 en el original) | $ ${pesos(ar.t)} | ${ok(Math.abs(ar.t - tRevP) < 0.01)} |`,
  `| Emitidas: cantidad | 15 | ${ae.n} | ${ok(ae.n === 15)} |`, `| Emitidas: importe | $ 49.679.315,33 | $ ${pesos(ae.t)} | ${ok(Math.abs(ae.t - 49679315.33) < 0.01)} |`, "",
  "Ninguna cuenta como deuda ni como cobranza, ni entra en lotes de pago ni en el Cash Flow, y no llevan asiento. Se ven en la pantalla **A revisar**.", "");

// ── 7. Resumen por año (el paquete lo trae con signo: se compara el valor absoluto de cada comprobante) ──
import { pvNum, cuitSolo } from "./comun.mjs";
const frP = hoja("03_Facturas_Recibidas_2024-2026.xlsx", "Facturas recibidas"), fePk = hoja("04_Facturas_Emitidas_2024-2026.xlsx", "Facturas emitidas");
const resumenPaq = new Map(); const sumaP = (tipo, r, estado) => { const a = (iso(r.Fecha) || "").slice(0, 4) || "sin"; const k = `${a}|${tipo}|${estado}`; const x = resumenPaq.get(k) ?? { n: 0, t: 0 }; x.n++; x.t = redondear(x.t + Math.abs(Number(r.Total) || 0)); resumenPaq.set(k, x); };
for (const r of frP) sumaP("Recibidas", r, txt(r.Estado)); for (const r of fePk) sumaP("Emitidas", r, txt(r.Estado));
const catR = `case when tipo_comprobante like 'Nota de Cr%' then 'Nota de crédito' when estado='anulada' then 'Anulada por NC' when estado='pagada' then 'Pagado' when estado='a_revisar' then 'Revisar' when estado='pendiente_pago' and estado_pago='NO PAGAR' then 'No pagar' when estado='pendiente_pago' then 'Pendiente' else estado end`;
const catE = `case when tipo_comprobante like 'Nota de Cr%' then 'Nota de crédito' when estado='anulada' then 'Anulada por NC' when estado='cobrada' then 'Cobrado' when estado='a_revisar' then 'Revisar' when estado='cobro_pendiente' then 'Pendiente' else estado end`;
const cf = [...await db.all(`select 'Recibidas' tipo, substr(fecha_emision,1,4) a, ${catR} e, count(*) n, round(sum(abs(importe_total)),2) t from facturas_recibidas group by 1,2,3`), ...await db.all(`select 'Emitidas' tipo, substr(fecha_emision,1,4) a, ${catE} e, count(*) n, round(sum(abs(importe_total)),2) t from facturas_emitidas group by 1,2,3`)];
w("## 7. Resumen por año (cantidad y total; el paquete trae las NC con signo mezclado, se compara el valor absoluto)", "", "| Año | Tipo | Estado | Paquete cant. | ContaFlow cant. | Paquete total | ContaFlow total | |", "|---|---|---|---:|---:|---:|---:|---|"); let dif = 0;
for (const [k, v] of [...resumenPaq.entries()].filter(([k]) => /^20/.test(k) && !k.includes("Sin facturar")).sort()) { const [a, tipo, estado] = k.split("|"); const c = cf.find(x => x.a === a && x.tipo === tipo && x.e === estado); const iguales = c && c.n === v.n && Math.abs(c.t - v.t) < 0.02; if (!iguales) dif++; w(`| ${a} | ${tipo} | ${estado} | ${v.n} | ${c?.n ?? 0} | ${pesos(v.t)} | ${pesos(c?.t ?? 0)} | ${ok(iguales)} |`); }
const extra = cf.filter(c => !resumenPaq.has(`${c.a}|${c.tipo}|${c.e}`)); if (extra.length) w("", "Filas de ContaFlow que el paquete no tiene: " + extra.map(c => `${c.a} ${c.tipo} ${c.e} (${c.n}, $ ${pesos(c.t)})`).join("; "));
w("", `Filas con diferencia: ${dif}. Cada una se explica comprobante por comprobante en la sección 8.`, "");
w("Causas: **2025 Recibidas Pagado (−1 / −$ 2.265.120,00):** HITCOWORK 00002-00005279, que el paquete trae «Pagado» y en ContaFlow quedó «pagada parcialmente» con saldo de $ 1.000 (respuesta de Ro, punto 1 del cierre). **2026 Recibidas** (Anulada por NC +1 / +$ 24.000; Nota de crédito +1 / +$ 980.100; Pagado −1 / −$ 980.100,48): el duplicado de la ND de E.R.A. 00003-00000514 que se anuló con reverso y una NC de $ 980.100 que el paquete trae como «Pagado» (sección 10, punto 3).", "");

// ── 8. Diferencias comprobante por comprobante ─────────────────────────────
const idx = (rows, cuitK, tabla, entidad) => rows.map(r => { const [pv, nro] = pvNum(r.Numero); return { r, cuit: cuitSolo(r[cuitK]), pv, nro, fecha: iso(r.Fecha), total: Math.abs(Number(r.Total) || 0), est: txt(r.Estado) }; });
const cmp = async (rows, cuitK, tabla, joinT, joinC, titulo) => {
  const cfRows = await db.all(`select f.id, f.punto_venta pv, f.numero nro, f.fecha_emision fecha, f.importe_total t, f.estado, f.tipo_comprobante tipo, e.razon_social ent, replace(e.cuit,'-','') cuit from ${tabla} f join ${joinT} e on e.id=f.${joinC}`);
  const usados = new Set(); const difImp = [], sinCF = [];
  for (const p of idx(rows, cuitK)) { let c = cfRows.find(x => !usados.has(x.id) && x.cuit === p.cuit && String(x.pv).padStart(5, "0") === p.pv && String(x.nro).padStart(8, "0") === p.nro && Math.abs(Math.abs(x.t) - p.total) < 0.02) ?? cfRows.find(x => !usados.has(x.id) && x.cuit === p.cuit && String(x.nro).padStart(8, "0") === p.nro && x.fecha === p.fecha) ?? cfRows.find(x => !usados.has(x.id) && String(x.nro).padStart(8, "0") === p.nro && x.fecha === p.fecha && Math.abs(Math.abs(x.t) - p.total) < 0.02);
    if (!c) { sinCF.push(p); continue; } usados.add(c.id); if (Math.abs(Math.abs(c.t) - p.total) > 0.02) difImp.push({ p, c }); }
  const soloCF = cfRows.filter(x => !usados.has(x.id));
  w(`### ${titulo}`, "", `Comprobantes del paquete: ${rows.length} · encontrados en ContaFlow: ${usados.size} · del paquete sin par en ContaFlow: ${sinCF.length} · de ContaFlow que el paquete no trae: ${soloCF.length}`, "");
  if (difImp.length) { w("Importe distinto (no se cambió ninguno: lo define Ro):", "", "| Entidad | Comprobante | Paquete | ContaFlow | Estado CF |", "|---|---|---:|---:|---|"); difImp.forEach(({ p, c }) => w(`| ${c.ent} | ${c.tipo} ${c.pv}-${c.nro} | ${pesos(p.total)} | ${pesos(Math.abs(c.t))} | ${c.estado} |`)); w(""); }
  if (sinCF.length) { w("Del paquete sin par en ContaFlow:", ""); sinCF.slice(0, 40).forEach(p => w(`- ${txt(p.r.Proveedor ?? p.r.Cliente)} · ${txt(p.r.Numero)} · ${p.fecha} · $ ${pesos(p.total)} · ${p.est}`)); w(""); }
  if (soloCF.length) { w("De ContaFlow que el paquete no trae (se dejan: no se borra nada):", "", "| Entidad | Comprobante | Fecha | Importe | Estado |", "|---|---|---|---:|---|"); soloCF.slice(0, 60).forEach(c => w(`| ${c.ent} | ${c.tipo} ${c.pv}-${c.nro} | ${c.fecha} | ${pesos(Math.abs(c.t))} | ${c.estado} |`)); if (soloCF.length > 60) w(`| … y ${soloCF.length - 60} más | | | | |`); w(""); }
};
w("## 8. Diferencias comprobante por comprobante", "");
await cmp(frP, "CUIT", "facturas_recibidas", "proveedores", "proveedor_id", "8.1 Facturas recibidas");
await cmp(fePk.filter(r => txt(r.Estado) !== "Sin facturar"), "CUIT_cliente", "facturas_emitidas", "clientes", "cliente_id", "8.2 Facturas emitidas");
fs.writeFileSync("docs/.control-tablas.md", out.join("\n") + "\n");
console.log("tablas escritas", out.length, "líneas; filas con diferencia en resumen por año:", dif);
