// Pendientes etapa 11, punto 4: banco de cada proveedor.
//  1) Re-lee 01_Maestro_Proveedores.xlsx del paquete (solo lectura) y actualiza los CBU que el paquete trae completados o corregidos
//     (Cubic Post, Villarreal, Dalceggio). Nunca se borra un CBU que ya está en la base: si el paquete no trae CBU, queda el de la base.
//  2) Completa proveedores.banco con los tres primeros dígitos del CBU según la tabla del BCRA (src/lib/bancos-bcra.ts):
//     000 → Billetera virtual (CVU); alias en lugar de CBU → Alias (sin CBU); código que no está en la tabla → queda vacío.
//  3) Compara el cálculo propio con la columna «Banco» del paquete y escribe docs/bancos-proveedores.md.
// Simula por defecto; --aplicar escribe (backup antes); --revertir restaura banco/CBU/CUIT de lo que tocó.
import fs from "fs";
import { APLICAR, db, lib, require, txt } from "../etapa10/comun.mjs";
import { PAQUETE } from "../etapa10/paquete.mjs";
const XLSX = require("xlsx");
const { bancoPorCbu, FUENTE_BANCOS_BCRA, BANCOS_BCRA } = lib("bancos-bcra");
const L = (...a) => console.log(...a);
const MARCA = "p4_bancos_antes";
const dig = s => String(s ?? "").replace(/\D/g, "");

if (process.argv.includes("--revertir")) {
  const snap = await db.get("SELECT valor FROM parametros WHERE clave=?", [MARCA]);
  if (!snap) { L("No hay nada para revertir."); process.exit(0); }
  const o = JSON.parse(snap.valor);
  for (const p of o.proveedores) await db.run("UPDATE proveedores SET banco=?, cbu=?, cuit=? WHERE id=?", [p.banco, p.cbu, p.cuit, p.id]);
  for (const f of o.facturas) await db.run("UPDATE facturas_recibidas SET cuit_emisor=? WHERE id=?", [f.cuit_emisor, f.id]);
  await db.run("DELETE FROM parametros WHERE clave=?", [MARCA]);
  L("Revertido:", o.proveedores.length, "proveedores"); process.exit(0);
}

const wb = XLSX.readFile(PAQUETE + "01_Maestro_Proveedores.xlsx");
const paq = XLSX.utils.sheet_to_json(wb.Sheets["Proveedores"], { defval: null });
const ps = await db.all("SELECT id, razon_social, cuit, cbu, alias_cbu, banco, activo FROM proveedores");
const antes = ps.map(p => ({ id: p.id, banco: p.banco, cbu: p.cbu, cuit: p.cuit }));
const factsAntes = [];

// ── 1) CBU del paquete ──
const camposCbu = [];
for (const r of paq) {
  const cbuP = txt(r.CBU).replace(/\s/g, "");
  if (!cbuP) continue;
  let p = ps.find(x => dig(x.cuit) && dig(x.cuit) === dig(r.CUIT));
  if (!p) p = ps.find(x => /^SIN-CUIT/i.test(x.cuit ?? "") && x.razon_social.trim().toUpperCase() === txt(r.Razon_social).toUpperCase());   // p. ej. Cubic Post: en la base tiene un CUIT provisorio
  if (!p) { L("  (el paquete trae un proveedor que no está en la base:", r.Razon_social, ")"); continue; }
  const cbuBase = txt(p.cbu).replace(/\s/g, "");
  if (cbuBase === cbuP && !/^SIN-CUIT/i.test(p.cuit ?? "")) continue;
  camposCbu.push({ p, r, cbuP, cbuBase });
}
L("CBU a actualizar desde el paquete:", camposCbu.length);
for (const c of camposCbu) L(`  ${c.p.razon_social}: base «${c.cbuBase || "—"}» → paquete «${c.cbuP}»` + (/^SIN-CUIT/i.test(c.p.cuit ?? "") ? ` · CUIT provisorio «${c.p.cuit}» → ${dig(c.r.CUIT)}` : ""));
if (APLICAR) {
  if (!(await db.get("SELECT 1 FROM parametros WHERE clave=?", [MARCA]))) {
    const idsF = camposCbu.filter(c => /^SIN-CUIT/i.test(c.p.cuit ?? "")).map(c => c.p.id);
    const fs_ = idsF.length ? await db.all(`SELECT id, cuit_emisor FROM facturas_recibidas WHERE proveedor_id IN (${idsF.join(",")})`) : [];
    await db.run("INSERT INTO parametros (clave, valor, descripcion) VALUES (?,?,?)", [MARCA, JSON.stringify({ proveedores: antes, facturas: fs_ }), "Banco, CBU y CUIT de los proveedores antes del punto 4 (permite deshacer)"]);
  }
  for (const c of camposCbu) {
    const cuitFmt = d => `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;
    if (/^SIN-CUIT/i.test(c.p.cuit ?? "") && dig(c.r.CUIT).length === 11 && !ps.some(x => x.id !== c.p.id && dig(x.cuit) === dig(c.r.CUIT))) {
      await db.run("UPDATE facturas_recibidas SET cuit_emisor=? WHERE proveedor_id=? AND cuit_emisor=?", [cuitFmt(dig(c.r.CUIT)), c.p.id, c.p.cuit]);
      await db.run("UPDATE proveedores SET cuit=? WHERE id=?", [cuitFmt(dig(c.r.CUIT)), c.p.id]);
    }
    await db.run("UPDATE proveedores SET cbu=? WHERE id=?", [c.cbuP, c.p.id]);
    c.p.cbu = c.cbuP;
  }
}
// ── 2) Banco por CBU ──
const filas = [];
for (const p of ps) {
  const cbu = camposCbu.find(c => c.p.id === p.id)?.cbuP ?? p.cbu;
  const calc = bancoPorCbu(cbu);
  filas.push({ p, cbu, calc, yaTenia: txt(p.banco) });
}
const aCompletar = filas.filter(f => f.calc && !f.yaTenia);
const sinCalc = filas.filter(f => txt(f.cbu) && !f.calc);
L("Proveedores con CBU:", filas.filter(f => txt(f.cbu)).length, "· banco a completar:", aCompletar.length, "· con CBU y sin banco en la tabla del BCRA (quedan vacíos):", sinCalc.length);
sinCalc.forEach(f => L("   vacío:", f.p.razon_social, "·", f.cbu));
const porBanco = new Map(); for (const f of aCompletar) porBanco.set(f.calc, (porBanco.get(f.calc) ?? 0) + 1);
[...porBanco.entries()].sort((a, b) => b[1] - a[1]).forEach(([b, n]) => L("  ", String(n).padStart(3), b));
if (APLICAR) for (const f of aCompletar) await db.run("UPDATE proveedores SET banco=? WHERE id=?", [f.calc, f.p.id]);

// ── 3) Comparación con la columna «Banco» del paquete ──
const norm = s => txt(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
// «Banco Galicia» (paquete) y «Banco de Galicia y Buenos Aires» (BCRA) son el mismo banco: las palabras del nombre corto están en el oficial, o es una sigla (ICBC).
const palabras = s => norm(s).split(" ").filter(w => !["BANCO", "DE", "LA", "DEL", "Y", "ARGENTINA", "S", "A"].includes(w));
const equivalente = (oficial, corto) => {
  const o = norm(oficial), pc = palabras(corto);
  if (!pc.length) return false;
  const siglas = o.split(" ").filter(w => !["AND", "OF", "DE", "DEL", "LA", "Y"].includes(w)).map(w => w[0]).join("");
  return pc.every(w => o.split(" ").includes(w)) || pc.some(w => w.length > 2 && siglas.includes(w));
};
const dif = [], mismoCodigoDistintoNombre = new Map(), conteo = { igual: 0, soloNombre: 0, difieren: 0, paqueteSinDatos: 0 };
for (const r of paq) {
  const cbuP = txt(r.CBU).replace(/\s/g, "");
  const calc = bancoPorCbu(cbuP);
  const bp = txt(r.Banco);
  if (!cbuP) { conteo.paqueteSinDatos++; continue; }
  const cod = /^\d{22}$/.test(cbuP) ? cbuP.slice(0, 3) : "(alias)";
  if (calc === bp) conteo.igual++;
  else if (calc && equivalente(calc, bp)) { conteo.soloNombre++; const k = `${cod}|${calc}|${bp}`; mismoCodigoDistintoNombre.set(k, (mismoCodigoDistintoNombre.get(k) ?? 0) + 1); }
  else { conteo.difieren++; dif.push(`${r.Razon_social} · CBU ${cbuP} · BCRA «${calc || "(vacío)"}» · paquete «${bp}»`); }
}
L("Comparación con el paquete (", paq.length, "filas ):", JSON.stringify(conteo)); dif.forEach(x => L("  DIFIERE:", x));
if (APLICAR) {
  const fin = await db.all("SELECT razon_social, cbu, banco FROM proveedores WHERE activo=1");
  const conCbu = fin.filter(f => txt(f.cbu)), sinBanco = conCbu.filter(f => !txt(f.banco));
  let md = `# Banco de cada proveedor — carga y comparación con el paquete\n\n*Generado el ${new Date().toISOString().slice(0, 10)} por \`scripts/etapa11/p4-bancos-proveedores.mjs\`.*\n\n`;
  md += `**Regla:** el banco sale de los tres primeros dígitos del CBU, según la tabla oficial del BCRA (${FUENTE_BANCOS_BCRA}; ${Object.keys(BANCOS_BCRA).length} entidades, en \`src/lib/bancos-bcra.ts\`). Empieza con 000 → «Billetera virtual (CVU)»; un alias en lugar de CBU → «Alias (sin CBU)»; un código que no está en la tabla → se deja vacío (no se carga a mano). Los proveedores nuevos o con el CBU cambiado se completan solos al guardar (y el formulario de Proveedores lo propone al escribir el CBU).\n\n`;
  md += `## Resultado en la base\n\n- Proveedores activos: ${fin.length} · con CBU o alias: ${conCbu.length} · con banco: ${conCbu.length - sinBanco.length} · **con CBU y sin banco: ${sinBanco.length}**${sinBanco.length ? " (" + sinBanco.map(x => x.razon_social).join(", ") + ")" : ""}.\n- Banco completado en esta carga: ${aCompletar.length}.\n`;
  md += `\n| Banco | Proveedores completados |\n|---|---:|\n` + [...porBanco.entries()].sort((a, b) => b[1] - a[1]).map(([b, n]) => `| ${b} | ${n} |`).join("\n") + "\n";
  md += `\n## CBU actualizados desde el maestro del paquete (\`01_Maestro_Proveedores.xlsx\`)\n\n` + (camposCbu.length ? camposCbu.map(c => `- **${c.p.razon_social}**: ${c.cbuBase ? `CBU de la base ${c.cbuBase} → ` : "sin CBU en la base → "}${c.cbuP}${/^SIN-CUIT/i.test(c.p.cuit ?? "") ? `; el CUIT provisorio (${c.p.cuit}) pasó a ${dig(c.r.CUIT)}` : ""}.`).join("\n") : "- Ninguno.") + "\n";
  md += `\nEn el resto, el CBU de la base y el del paquete son iguales; los proveedores donde el paquete no trae CBU (figuran «SIN DATOS») conservan el de la base.\n`;
  md += `\n## Comparación con la columna «Banco» del paquete\n\n- Mismo banco con el mismo nombre: ${conteo.igual}. Mismo banco con otro nombre (el paquete usa nombres cortos, el BCRA la denominación oficial): ${conteo.soloNombre}. **Banco distinto: ${conteo.difieren}.** Filas del paquete sin CBU (no se calcula): ${conteo.paqueteSinDatos}.\n`;
  md += `\n| Código | Nombre BCRA (ContaFlow) | Nombre en el paquete | Filas |\n|---|---|---|---:|\n` + [...mismoCodigoDistintoNombre.entries()].sort().map(([k, n]) => { const [c, a, b] = k.split("|"); return `| ${c} | ${a} | ${b} | ${n} |`; }).join("\n") + "\n";
  md += dif.length ? `\n### Diferencias de banco (no solo de nombre)\n\n` + dif.map(x => "- " + x).join("\n") + "\n" : `\nNo hay ninguna fila en la que el paquete y la tabla del BCRA indiquen bancos distintos.\n`;
  fs.writeFileSync("docs/bancos-proveedores.md", md);
  L("Escrito docs/bancos-proveedores.md · con CBU y sin banco:", sinBanco.length);
} else L("SIMULACIÓN (usar --aplicar).");
process.exit(0);
