// Etapa 11, bloque 2: corrige el vencimiento de las facturas emitidas ya cargadas.
//  1) Si el PDF de la factura trae "Fecha de Vto. para el pago", ese es el vencimiento (origen "documento").
//  2) Si no hay PDF con fecha, queda el que ya tenía (se había calculado con el plazo al importar) y se marca "calculado".
//  3) Si estaba vacío, se calcula con el plazo del acuerdo activo o del cliente (origen "calculado").
//  4) Si no hay plazo, queda vacío: no se inventa nada.
// Por defecto SIMULA; con --aplicar escribe en la base. Hacer backup antes (node scripts/backup-rapido.mjs <etiqueta>).
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import { APLICAR, db, lib } from "../etapa10/comun.mjs";
const { vencimientoCalculado, vencimientoDeTextoFactura } = lib("vencimiento-emitidas");

function textoPdf(ruta) {
  try { return execFileSync("pdftotext", ["-layout", ruta, "-"], { encoding: "latin1", maxBuffer: 20 * 1024 * 1024 }); } catch { return ""; }
}
const filas = await db.all(`SELECT id, cliente_id, numero, tipo_comprobante, fecha_emision, fecha_vencimiento, COALESCE(vencimiento_origen,'') AS origen, pdf_path FROM facturas_emitidas`);
const R = { total: filas.length, desdePdf: 0, desdePdfCambia: 0, pdfSinFecha: 0, sinPdf: 0, calculadoConserva: 0, calculadoNuevo: 0, distintoAlPlazoActual: 0, sinPlazo: 0, yaOk: 0 };
const cambios = []; const distintos = [];
for (const f of filas) {
  let vtoDoc = "";
  const rutas = String(f.pdf_path || "").split("|").filter(Boolean);
  for (const r of rutas) {
    const abs = path.resolve(r);
    if (!fs.existsSync(abs)) continue;
    vtoDoc = vencimientoDeTextoFactura(textoPdf(abs));
    if (vtoDoc) break;
  }
  if (!rutas.length) R.sinPdf++; else if (!vtoDoc) R.pdfSinFecha++;
  if (vtoDoc) {
    R.desdePdf++;
    if (f.fecha_vencimiento !== vtoDoc) { R.desdePdfCambia++; cambios.push({ id: f.id, vto: vtoDoc, origen: "documento", antes: f.fecha_vencimiento }); }
    else if (f.origen !== "documento") cambios.push({ id: f.id, vto: vtoDoc, origen: "documento", antes: f.fecha_vencimiento });
    else R.yaOk++;
    continue;
  }
  const calc = await vencimientoCalculado(Number(f.cliente_id), f.fecha_emision);
  if (f.fecha_vencimiento) {
    if (calc !== f.fecha_vencimiento) { R.distintoAlPlazoActual++; distintos.push([f.id, f.numero, f.fecha_emision, f.fecha_vencimiento, calc]); }
    R.calculadoConserva++;
    if (f.origen !== "calculado") cambios.push({ id: f.id, vto: f.fecha_vencimiento, origen: "calculado", antes: f.fecha_vencimiento }); else R.yaOk++;
  } else if (calc) { R.calculadoNuevo++; cambios.push({ id: f.id, vto: calc, origen: "calculado", antes: "" }); }
  else R.sinPlazo++;
}
if (APLICAR) for (const c of cambios) await db.run(`UPDATE facturas_emitidas SET fecha_vencimiento=?, vencimiento_origen=? WHERE id=?`, [c.vto, c.origen, c.id]);
console.log(JSON.stringify({ ...R, filasACambiar: cambios.length }, null, 1));
if (distintos.length) console.log("Calculados al importar con un plazo distinto al actual del cliente (se conserva la fecha, se marca calculado):", JSON.stringify(distintos.slice(0, 12)));
console.log(APLICAR ? "APLICADO" : "SIMULACIÓN (usar --aplicar)");
process.exit(0);
