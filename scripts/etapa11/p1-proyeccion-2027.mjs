// Pendiente 2 (punto 18): proyección comercial 2027 de Mari → Cash Flow (cashflow_planes) y proyectado del Dashboard comercial / Clientes comerciales
// (presupuesto_comercial). Lee la planilla SOLO de lectura. Simula por defecto; --aplicar escribe; --revertir deshace (versión del plan y filas cargadas).
// Escribe docs/cashflow-proyeccion-2027.md con la comparación al peso (planilla vs lo que quedó en ContaFlow).
import fs from "fs";
import { createHash } from "crypto";
import { APLICAR, db, lib, require, norm, txt } from "../etapa10/comun.mjs";
const XLSX = require("xlsx");
const ARCHIVO = "C:/Users/rocio/Downloads/IT CLICK - Importacion ContaFlow/Proyección Económica 2027 - Comercial - LD.xlsx";
const NOMBRE = "Proyección Económica 2027 - Comercial - LD.xlsx";
const ORIGEN = "planilla-mari-2027";
const { leerPlantilla } = lib("cashflow-plantilla");
const L = (...a) => console.log(...a);
const MES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const $ = n => Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

if (process.argv.includes("--revertir")) {
  const a = await db.run("DELETE FROM cashflow_planes WHERE anio=2027 AND archivo=?", [NOMBRE]);
  const b = await db.run("DELETE FROM presupuesto_comercial WHERE origen=?", [ORIGEN]);
  L("Revertido: versiones del plan borradas", a.rowsAffected, "· filas de presupuesto comercial borradas", b.rowsAffected);
  process.exit(0);
}

const bytes = new Uint8Array(fs.readFileSync(ARCHIVO));
const plan = leerPlantilla(bytes, NOMBRE, 2027);
L("Leída por el cargador:", plan.hoja, "·", plan.anio, "· meses", plan.meses.length, "· filas de detalle", plan.detalle.length);

// ── Lectura independiente de la planilla (para la comparación): clientes por fila y totales propios ──
const ws = XLSX.readFile(ARCHIVO).Sheets["TIME OUT - Comercial"];
const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
const col0 = 2; // columna C = Enero
const fila = i => rows[i - 1];
const mv = r => Array.from({ length: 12 }, (_, m) => (typeof r[col0 + m] === "number" ? r[col0 + m] : 0));
const totalCol = r => (typeof r[col0 + 12] === "number" ? r[col0 + 12] : null);
const clientesIdx = []; for (let i = 9; i <= 25; i++) clientesIdx.push(i);
const nombreCliente = r => txt(r[1]).replace(/^Cliente\s+/i, "");
const clientes = clientesIdx.map(i => ({ fila: i, nombre: nombreCliente(fila(i)), valores: mv(fila(i)), total: totalCol(fila(i)), texto: Array.from({ length: 12 }, (_, m) => fila(i)[col0 + m]).filter(v => typeof v === "string") }));

// ── Cash Flow: versión del plan 2027 ──
const hash = createHash("sha256").update(JSON.stringify(["ARS", plan.anio, plan.meses, plan.detalle])).digest("hex");
const anterior = await db.get("SELECT id, archivo, huella FROM cashflow_planes WHERE anio=? ORDER BY id DESC LIMIT 1", [plan.anio]);
L("Plan 2027 anterior en ContaFlow:", anterior ? JSON.stringify(anterior) : "ninguno");
if (APLICAR && anterior?.huella !== hash) {
  await db.run("INSERT INTO cashflow_planes(anio,moneda,archivo,hoja,meses_json,detalle_json,huella,creado_por,nota) VALUES (?,?,?,?,?,?,?,?,?)",
    [plan.anio, "ARS", NOMBRE, plan.hoja, JSON.stringify(plan.meses), JSON.stringify(plan.detalle), hash, "etapa11_pendientes", plan.nota ?? ""]);
}

// ── Proyectado del Dashboard comercial y de Clientes comerciales: presupuesto_comercial 2027 ──
const totalIng = plan.meses.map(m => m.ingresos);
const gastosArea = mv(fila(33));
const filasPres = [];
for (const c of clientes) c.valores.forEach((v, m) => filasPres.push([c.nombre, `2027-${String(m + 1).padStart(2, "0")}`, v, 0]));
totalIng.forEach((v, m) => filasPres.push(["Área Comercial Total", `2027-${String(m + 1).padStart(2, "0")}`, v, gastosArea[m]]));
if (APLICAR) {
  await db.run("DELETE FROM presupuesto_comercial WHERE origen=?", [ORIGEN]);
  for (const [nom, per, p, g] of filasPres)
    await db.run("INSERT INTO presupuesto_comercial (cliente_nombre, periodo, ingresos_proyectados, ingresos_reales, gastos_comerciales, origen) VALUES (?,?,?,0,?,?)", [nom, per, p, g, ORIGEN]);
}
L(APLICAR ? "APLICADO" : "SIMULACIÓN", "· presupuesto_comercial:", filasPres.length, "filas");

// ── Comparación al peso: planilla vs lo que quedó (o quedaría) en ContaFlow ──
const guardado = APLICAR ? await db.get("SELECT meses_json, detalle_json, nota FROM cashflow_planes WHERE anio=2027 ORDER BY id DESC LIMIT 1") : null;
const cf = guardado ? JSON.parse(guardado.meses_json) : plan.meses;
const det = guardado ? JSON.parse(guardado.detalle_json) : plan.detalle;
const presMes = APLICAR ? await db.all("SELECT periodo, SUM(ingresos_proyectados) p FROM presupuesto_comercial WHERE origen=? AND cliente_nombre<>'Área Comercial Total' GROUP BY periodo ORDER BY periodo", [ORIGEN]) : null;
const presTot = APLICAR ? await db.all("SELECT periodo, SUM(ingresos_proyectados) p, SUM(gastos_comerciales) g FROM presupuesto_comercial WHERE origen=? AND cliente_nombre='Área Comercial Total' GROUP BY periodo ORDER BY periodo", [ORIGEN]) : null;
const pl = { ing: mv(fila(8)), costos: mv(fila(29)), gastos: mv(fila(33)), neto: mv(fila(38)) };
const sumClientes = MES.map((_, m) => clientes.reduce((t, c) => t + c.valores[m], 0));
const cfEg = cf.map(m => m.egresos), cfIng = cf.map(m => m.ingresos), cfNeto = cf.map(m => m.ingresos - m.egresos);
const r2 = n => Math.round(n * 100) / 100;
const dif = (a, b) => r2(a - b);
let hayDif = 0;
const linea = (tit, p, c) => { const d = p.map((x, i) => dif(c[i], x)); const dt = dif(c.reduce((a, b) => a + b, 0), p.reduce((a, b) => a + b, 0)); hayDif += d.filter(x => x !== 0).length + (dt !== 0 ? 1 : 0); return `| ${tit} | ${p.map($).join(" | ")} | ${$(p.reduce((a, b) => a + b, 0))} |\n| ↳ ContaFlow | ${c.map($).join(" | ")} | ${$(c.reduce((a, b) => a + b, 0))} |\n| ↳ diferencia | ${d.map($).join(" | ")} | ${$(dt)} |\n`; };
const cab = `| | ${MES.map(m => m.slice(0, 3)).join(" | ")} | Total |\n|---|${"---:|".repeat(13)}\n`;
let md = `# Proyección comercial 2027 de Mari — carga y comparación al peso\n\n`;
md += `*Generado el ${new Date().toISOString().slice(0, 10)} por \`scripts/etapa11/p1-proyeccion-2027.mjs\`. Archivo leído (solo lectura): \`Downloads\\IT CLICK - Importacion ContaFlow\\${NOMBRE}\` (hoja «TIME OUT - Comercial», 945 filas declaradas, 39 con contenido).*\n\n`;
md += `## Qué se cargó y dónde\n\n`;
md += `- **Cash Flow 2027** (versión nueva del plan 2027, con el cargador de Mari adaptado a esta planilla; el archivo no se tocó): ingresos = fila «Facturación» (suma de los 17 clientes); egresos = «Flujos Operativos – Costos Comerciales» + «Flujos Operativos – Gastos Área Comercial»; el resultado operativo de la planilla tiene que dar ingresos − egresos (lo verifica el cargador). La planilla **no trae saldos de caja**: el saldo inicial arranca en 0 y el saldo al cierre acumula el resultado (aviso visible en pantalla).\n`;
md += `- **Proyectado del Dashboard comercial y de Clientes comerciales** (tabla \`presupuesto_comercial\`, período 2027-01 a 2027-12, marca \`origen='${ORIGEN}'\`): una fila por cliente y mes con los ingresos proyectados de la planilla (el prefijo «Cliente » del rótulo se saca: «Cliente Mendoza» → «Mendoza») y la fila «Área Comercial Total» con ingresos = «Facturación» y gastos comerciales = «Flujos Operativos – Gastos Área Comercial» (comisiones + sueldo gerente comercial + viáticos comerciales). Los costos de proyecto (Mendoza, otros proyectos) quedan solo en el Cash Flow.\n`;
md += `- **Real:** en 2027 se ve solo la proyección; la columna Real de cada mes aparece desde el 1.º del mes siguiente (hoy no hay ningún mes de 2027 terminado).\n`;
md += `- **Deshacer:** \`node scripts/etapa11/p1-proyeccion-2027.mjs --revertir\`.\n\n`;
md += `## Comparación mes a mes (planilla vs ContaFlow, en pesos)\n\n`;
md += `**Ingresos** — la planilla (fila 8 «Facturación») contra lo guardado en el Cash Flow y contra la suma de los clientes en el proyectado comercial:\n\n${cab}`;
md += linea("Planilla · Facturación (fila 8)", pl.ing, cfIng);
md += linea("Planilla · suma de las filas de clientes (9–25)", pl.ing, sumClientes);
if (presMes) md += linea("Planilla · Facturación vs Clientes comerciales (suma de clientes en ContaFlow)", pl.ing, MES.map((_, m) => presMes[m]?.p ?? 0));
if (presTot) md += linea("Planilla · Facturación vs «Área Comercial Total» (Dashboard comercial)", pl.ing, MES.map((_, m) => presTot[m]?.p ?? 0));
md += `\n**Costos (egresos)** — filas 29 «Costos Comerciales» + 33 «Gastos Área Comercial»:\n\n${cab}`;
md += linea("Planilla · costos + gastos (29 + 33)", MES.map((_, m) => pl.costos[m] + pl.gastos[m]), cfEg);
if (presTot) md += linea("Planilla · gastos área comercial (33) vs gastos del Dashboard comercial", pl.gastos, MES.map((_, m) => presTot[m]?.g ?? 0));
md += `\n**Neto** — fila 38 «RDO OPERACIONAL NETO» de la planilla contra ingresos − egresos en ContaFlow:\n\n${cab}`;
md += linea("Planilla · RDO operacional neto (fila 38)", pl.neto, cfNeto);
const colO = { ing: totalCol(fila(8)), costos: totalCol(fila(29)), gastos: totalCol(fila(33)), neto: totalCol(fila(38)) };
md += `\n**Columna «Total» de la propia planilla** (columna O) contra la suma de los doce meses: ingresos ${$(colO.ing)} (suma de meses ${$(pl.ing.reduce((a, b) => a + b, 0))}), costos comerciales ${$(colO.costos)} (${$(pl.costos.reduce((a, b) => a + b, 0))}), gastos área comercial ${$(colO.gastos)} (${$(pl.gastos.reduce((a, b) => a + b, 0))}), neto ${$(colO.neto)} (${$(pl.neto.reduce((a, b) => a + b, 0))}).\n`;
md += `\n## Por cliente (total anual)\n\n| Fila | Cliente en la planilla | Nombre en ContaFlow | Total planilla (col. O) | Suma de meses | En ContaFlow (presupuesto comercial) | ¿Existe ya en ContaFlow? |\n|---:|---|---|---:|---:|---:|---|\n`;
const existentes = APLICAR ? new Set((await db.all("SELECT DISTINCT cliente_nombre n FROM presupuesto_comercial WHERE origen<>?", [ORIGEN])).map(r => norm(r.n))) : new Set();
const cliBase = (await db.all("SELECT razon_social FROM clientes")).map(r => norm(r.razon_social));
const enCF = APLICAR ? Object.fromEntries((await db.all("SELECT cliente_nombre n, SUM(ingresos_proyectados) p FROM presupuesto_comercial WHERE origen=? GROUP BY n", [ORIGEN])).map(r => [r.n, r.p])) : {};
for (const c of clientes) {
  const s = c.valores.reduce((a, b) => a + b, 0);
  const ex = existentes.has(norm(c.nombre)) ? "sí, en el presupuesto comercial 2025/2026" : cliBase.some(x => x && (x === norm(c.nombre))) ? "sí, en el maestro de clientes" : "no: sin match (queda con el nombre de la planilla)";
  md += `| ${c.fila} | ${txt(fila(c.fila)[1])} | ${c.nombre} | ${c.total === null ? "—" : $(c.total)} | ${$(s)} | ${APLICAR ? $(enCF[c.nombre] ?? 0) : "—"} | ${ex} |\n`;
}
md += `\n## Diferencias y cosas de la planilla que conviene saber\n\n`;
const nota = [];
const conTexto = clientes.filter(c => c.texto.length);
for (const c of conTexto) nota.push(`**Fila ${c.fila} «${c.nombre}»:** tiene el texto «${c.texto.join("», «")}» en una celda de mes (no es un importe). Excel lo ignora en la suma y ContaFlow lo toma como «sin dato»: la diferencia es $ 0,00. Si era un importe, hay que corregirlo en la planilla.`);
const sinTotal = [35].filter(i => totalCol(fila(i)) === null);
for (const i of sinTotal) nota.push(`**Fila ${i} «${txt(fila(i)[1])}»:** la columna Total de la planilla está vacía (sin fórmula), aunque la fila 33 la incluye mes a mes. El total del año de esa fila es ${$(mv(fila(i)).reduce((a, b) => a + b, 0))}; no se completó nada en el archivo.`);
nota.push(`**Fila 8 «Facturación»:** es la suma de las filas 9 a 25, que incluyen los renglones «Potenciales» y «Potenciales2». Se cargan tal cual, con ese nombre: ContaFlow no los separa de los clientes con acuerdo.`);
nota.push(`**Filas 14, 16, 21 y 25 (Adidas, Nespresso, Carpano, Volf):** proyección en cero todo el año. Se cargan con cero y no aparecen en las pantallas (que ocultan los clientes sin importes).`);
nota.push(`**Comisiones (fila 34):** es una fórmula de la planilla, (ingresos − costos comerciales) × 4 %. Se carga el valor calculado que trae el archivo, no se recalcula.`);
nota.push(`**Clientes sin match:** los nombres que figuran «no» en la tabla de arriba no coinciden con ningún cliente del presupuesto comercial 2025/2026 ni del maestro de clientes (por ejemplo «VB» y «MatchMedia»; el presupuesto de 2026 tiene «VISIT BUE» y «MACHMEDIA»: no se unificaron solos, si son el mismo cliente hay que confirmarlo). Eso significa que en «Clientes comerciales» aparecen como filas aparte hasta que se confirme.`);
md += nota.map(x => "- " + x).join("\n") + "\n";
md += `\n**Resultado:** ${APLICAR ? (hayDif === 0 ? "todas las diferencias entre la planilla y ContaFlow son **$ 0,00** (los importes se cargaron sin ajustar ningún número)." : `hay ${hayDif} diferencias distintas de cero: ver las filas «diferencia» de arriba.`) : "simulación: la comparación definitiva se genera al aplicar."}\n`;
if (APLICAR) { fs.writeFileSync("docs/cashflow-proyeccion-2027.md", md); L("Escrito docs/cashflow-proyeccion-2027.md · diferencias distintas de cero:", hayDif); }
else { L(md.split("\n").slice(14, 40).join("\n")); L("diferencias (simulación):", hayDif); }
process.exit(0);
