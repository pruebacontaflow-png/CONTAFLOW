/**
 * Carga automática de una factura recibida ya leída (desde el Drive o desde cualquier otro origen).
 * Regla de Ro: o queda cargada completa (con asiento de compra, PDF adjunto, cuenta corriente y candidata al lote)
 * o va a la Bandeja de revisión con el motivo. Nada se carga a medias.
 */
import { completarCentroCosto } from "@/lib/centros-costo";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import db from "@/lib/db";
import { asientoCompra } from "@/lib/asientos-auto";
import { checkPeriodoCerrado } from "@/lib/periodos";
import { param } from "@/lib/automatizaciones";
import type { LecturaFactura } from "@/lib/drive-extractor";
import { raizEmpresa } from "@/lib/empresa-contexto";
import { paramEmpresa } from "@/lib/empresa-info";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const r2 = (x: number) => Math.round(x * 100) / 100;
const soloDig = (s: any) => String(s ?? "").replace(/\D/g, "");
const fechaOk = (f: string) => /^\d{4}-\d{2}-\d{2}$/.test(f) && !isNaN(new Date(f + "T00:00:00Z").getTime());

export function tipoComprobanteTexto(l: LecturaFactura): string {
  const letra = l.letra || "";
  switch (l.clase) {
    case "factura": return `Factura ${letra}`.trim();
    case "nota_credito": return `Nota de Crédito ${letra}`.trim();
    case "nota_debito": return `Nota de Débito ${letra}`.trim();
    case "recibo": return `Recibo ${letra}`.trim();
    case "liquidacion": return `Liquidación ${letra}`.trim();
    case "invoice_exterior": return "Invoice (exterior)";
    default: return "";
  }
}
export const esNCTexto = (t: string) => /nota\s+de\s+cr[eé]dito/i.test(t || "");

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(fecha + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export interface ProveedorMin { id: number; razon_social: string; cuit: string; cuenta_contable_id: number | null }

export async function proveedorPorCuit(cuit: string): Promise<ProveedorMin | null> {
  const c = soloDig(cuit);
  if (c.length !== 11) return null;
  const r = await db.get(`SELECT id, razon_social, cuit, cuenta_contable_id FROM proveedores WHERE replace(replace(cuit,'-',''),' ','') = ? ORDER BY activo DESC, id LIMIT 1`, [c]);
  return r ? { id: Number(r.id), razon_social: String(r.razon_social), cuit: String(r.cuit), cuenta_contable_id: r.cuenta_contable_id ? Number(r.cuenta_contable_id) : null } : null;
}

/** Misma CUIT (o mismo proveedor) + tipo + punto de venta + número: duplicado */
export async function buscarDuplicado(provId: number | null, cuit: string, tipo: string, pv: string, numero: string): Promise<{ id: number; estado: string } | null> {
  const r = await db.get(
    `SELECT id, estado FROM facturas_recibidas
     WHERE tipo_comprobante = ? AND CAST(punto_venta AS INTEGER) = CAST(? AS INTEGER) AND CAST(numero AS INTEGER) = CAST(? AS INTEGER)
       AND (proveedor_id = ? OR replace(cuit_emisor,'-','') = ?) AND estado <> 'rechazada' ORDER BY id LIMIT 1`,
    [tipo, pv || "0", numero || "0", provId ?? -1, soloDig(cuit)]
  );
  return r ? { id: Number(r.id), estado: String(r.estado) } : null;
}

export interface ResultadoCarga {
  resultado: "cargada" | "bandeja" | "duplicado";
  factura_id?: number;
  motivos: string[];
  nc_imputada_a?: number;
}

export interface ArchivoOrigen {
  driveFileId: string; driveUrl?: string; carpeta: string; nombreOriginal: string; mimeType: string; buffer: Buffer;
  corridaId?: number; proveedorDeCarpeta?: number | null;
}

/** Revisa todo lo que Ro pidió validar. Devuelve los motivos por los que NO se puede cargar sola ([] = todo bien). */
export async function validar(l: LecturaFactura, prov: ProveedorMin | null, proveedorCarpeta: number | null | undefined): Promise<string[]> {
  const motivos: string[] = [];
  const minima = Number(await param("claude_confianza_minima", "0.85")) || 0.85;
  const cuitEmpresa = soloDig(await paramEmpresa("empresa_cuit"));
  if (!["factura", "nota_credito", "nota_debito", "liquidacion"].includes(l.clase)) motivos.push(`El archivo no parece una factura o nota (se leyó como "${l.clase}")`);
  if (!l.numero || !l.punto_venta) motivos.push("No se pudo leer el punto de venta o el número del comprobante");
  if (!fechaOk(l.fecha_emision)) motivos.push("No se pudo leer la fecha de emisión");
  if (!(l.total > 0)) motivos.push("No se pudo leer el importe total");
  if (l.confianza < minima) motivos.push(`Confianza de lectura baja (${Math.round(l.confianza * 100)}%, mínimo ${Math.round(minima * 100)}%)`);
  if (!l.cuit_receptor) motivos.push("No se pudo leer el CUIT del receptor");
  else if (l.cuit_receptor !== cuitEmpresa) motivos.push(`El receptor es el CUIT ${l.cuit_receptor}${l.razon_social_receptor ? ` (${l.razon_social_receptor})` : ""}, no IT Click (${cuitEmpresa})`);
  if (l.cuit_emisor.length !== 11) motivos.push("No se pudo leer el CUIT del emisor");
  else if (!prov) motivos.push(`Proveedor nuevo: el CUIT ${l.cuit_emisor}${l.razon_social_emisor ? ` (${l.razon_social_emisor})` : ""} no está en el maestro — se propone darlo de alta`);
  else {
    if (!prov.cuenta_contable_id) motivos.push(`El proveedor ${prov.razon_social} no tiene cuenta contable: no se puede armar el asiento de compra`);
    if (proveedorCarpeta && proveedorCarpeta !== prov.id) motivos.push("El CUIT de la factura no coincide con el proveedor dueño de esa carpeta del Drive");
  }
  if (l.moneda !== "ARS") motivos.push(`Moneda ${l.moneda}: revisar el tipo de cambio antes de cargar`);
  const iva = l.iva_21 + l.iva_10_5 + l.iva_27 + l.iva_otros;
  const suma = l.neto_gravado + l.neto_no_gravado + l.exento + iva + l.percepcion_iva + l.percepcion_iibb + l.percepcion_otras;
  if (l.total > 0 && Math.abs(suma - l.total) > 1) motivos.push(`Los importes no suman: componentes ${suma.toFixed(2)} contra total ${l.total.toFixed(2)}`);
  if (fechaOk(l.fecha_emision)) {
    const cerrado = await checkPeriodoCerrado(l.fecha_emision);
    if (cerrado) motivos.push(cerrado);
  }
  return motivos;
}

async function guardarPdf(a: ArchivoOrigen, l: LecturaFactura, provNombre: string): Promise<string> {
  const ext = (path.extname(a.nombreOriginal) || (a.mimeType === "application/pdf" ? ".pdf" : ".jpg")).toLowerCase();
  const anio = (l.fecha_emision || "").slice(0, 4) || "sin-fecha";
  const limpio = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "SIN PROVEEDOR";
  const rel = path.posix.join("facturas-pdf", "drive", anio, limpio(provNombre));
  const raiz = await raizEmpresa();
  fs.mkdirSync(path.join(raiz, rel), { recursive: true });
  const nombre = `${l.cuit_emisor || "sin-cuit"}_${(l.letra || "X")}_${l.punto_venta || "0"}_${l.numero || a.driveFileId.slice(-8)}${ext}`;
  fs.writeFileSync(path.join(raiz, rel, nombre), a.buffer);
  return path.posix.join(rel, nombre);
}

/** Nota de crédito que menciona la factura que anula: la imputa sola. Devuelve el id de la factura o un motivo. */
async function buscarFacturaDeNC(provId: number, l: LecturaFactura): Promise<{ id?: number; motivo?: string }> {
  const a = l.comprobante_asociado;
  if (!a || !a.numero) return { motivo: "La nota de crédito no menciona la factura que anula: imputarla a mano" };
  const f = await db.get(
    `SELECT id, estado, tipo_comprobante, importe_total FROM facturas_recibidas
     WHERE proveedor_id=? AND tipo_comprobante NOT LIKE 'Nota de Cr%' AND CAST(punto_venta AS INTEGER)=CAST(? AS INTEGER) AND CAST(numero AS INTEGER)=CAST(? AS INTEGER) AND estado <> 'rechazada' LIMIT 1`,
    [provId, a.punto_venta || "0", a.numero]
  );
  if (!f) return { motivo: `La nota de crédito menciona la factura ${a.punto_venta}-${a.numero}, que no está cargada` };
  if (["pagada", "anulada", "anulada_nc", "rechazada", "nc_aplicada"].includes(String(f.estado))) return { motivo: `La factura ${a.punto_venta}-${a.numero} está en estado "${f.estado}" y no admite una nota de crédito` };
  // Solo se imputa sola una NC que anula la factura entera. Una NC parcial la revisa una persona.
  if (Math.abs(Math.abs(Number(l.total)) - Math.abs(Number(f.importe_total))) > 1)
    return { motivo: `La nota de crédito es parcial (${r2(l.total)} contra una factura de ${r2(Number(f.importe_total))}): imputarla a mano` };
  return { id: Number(f.id) };
}

/**
 * Procesa una factura leída. Si valida todo, la carga completa; si no, la deja en la Bandeja con el motivo.
 * No renombra nada en el Drive: eso lo hace quien llama solo cuando el resultado es "cargada".
 */
export async function cargarFacturaAuto(l: LecturaFactura, a: ArchivoOrigen): Promise<ResultadoCarga> {
  const tipo = tipoComprobanteTexto(l) || "Factura";
  const esNC = esNCTexto(tipo);
  const prov = await proveedorPorCuit(l.cuit_emisor);
  const hashPdf = crypto.createHash("sha256").update(a.buffer).digest("hex");

  // Duplicados: mismo archivo, mismo PDF o mismo CUIT + tipo + punto de venta + número
  const porHash = await db.get(`SELECT id FROM facturas_recibidas WHERE hash_pdf = ? AND estado <> 'rechazada'`, [hashPdf]);
  if (porHash) return { resultado: "duplicado", factura_id: Number(porHash.id), motivos: ["El mismo PDF ya está cargado"] };
  if (l.numero && l.punto_venta && l.cuit_emisor) {
    const dup = await buscarDuplicado(prov?.id ?? null, l.cuit_emisor, tipo, l.punto_venta, l.numero);
    if (dup) return { resultado: "duplicado", factura_id: dup.id, motivos: [`Ya está cargada (CUIT + tipo + punto de venta + número): factura ${dup.id}`] };
  }

  const motivos = await validar(l, prov, a.proveedorDeCarpeta);
  let imputaId: number | undefined;
  if (esNC && prov) {
    const nc = await buscarFacturaDeNC(prov.id, l);
    if (nc.motivo) motivos.push(nc.motivo); else imputaId = nc.id;
  }

  // Vencimiento: el que figura en la factura; si no, 30 días desde la emisión (marcado como calculado)
  let vencimiento = fechaOk(l.fecha_vencimiento) && l.fecha_vencimiento >= l.fecha_emision ? l.fecha_vencimiento : "";
  const calculado = !vencimiento && fechaOk(l.fecha_emision);
  if (calculado) vencimiento = sumarDias(l.fecha_emision, 30);

  const signo = esNC ? -1 : 1;
  const iva = r2(l.iva_21 + l.iva_10_5 + l.iva_27 + l.iva_otros);
  const total = r2(l.total * signo);
  const ivaFirmado = r2(iva * signo);
  const neto = r2(total - ivaFirmado); // neto + IVA = total: el asiento de compra cierra siempre
  const periodo = l.periodo || (fechaOk(l.fecha_emision) ? MESES[Number(l.fecha_emision.slice(5, 7)) - 1] : "");
  const tipoIvaCompat = [l.iva_21, l.iva_10_5, l.iva_27, l.iva_otros].filter(x => x > 0).length > 1 ? "multiple"
    : l.iva_21 > 0 ? "21%" : l.iva_10_5 > 0 ? "10.5%" : l.iva_27 > 0 ? "27%" : l.neto_no_gravado > 0 ? "no_gravado" : "exento";

  const cargaDirecta = motivos.length === 0;
  const estado = cargaDirecta ? (esNC ? "nc_aplicada" : "pendiente_pago") : "requiere_revision";
  const pdfPath = await guardarPdf(a, l, prov?.razon_social || l.razon_social_emisor || a.carpeta);

  const ins = await db.run(
    `INSERT INTO facturas_recibidas
       (proveedor_id, tipo_comprobante, punto_venta, numero, fecha_emision, fecha_vencimiento,
        importe_neto, tipo_iva, importe_iva, importe_total, concepto, estado, pdf_path, comentario_admin,
        neto_gravado, neto_no_gravado, exento, percepcion_iva, percepcion_iibb, percepcion_otras,
        moneda, tipo_cambio, cuit_emisor, cae, vencimiento_cae, hash_pdf, confianza_extraccion, origen, motivo_revision,
        drive_file_id, drive_url, drive_carpeta, periodo, carga_auto, revision_auto, corrida_id, archivo_drive_original,
        lectura_json, vencimiento_calculado, nc_imputa_id)
     VALUES (?,?,?,?,?,?, ?,?,?,?,?,?,?,?, ?,?,?,?,?,?, ?,?,?,?,?,?,?,?,?, ?,?,?,?,?,?,?,?, ?,?,?)`,
    [
      prov?.id ?? 0, tipo, l.punto_venta, l.numero, l.fecha_emision || "", vencimiento,
      neto, tipoIvaCompat, ivaFirmado, total, l.concepto,
      estado, pdfPath, calculado ? "Vencimiento calculado: 30 días desde la emisión (la factura no trae vencimiento)." : "",
      r2(l.neto_gravado * signo), r2(l.neto_no_gravado * signo), r2(l.exento * signo), r2(l.percepcion_iva * signo), r2(l.percepcion_iibb * signo), r2(l.percepcion_otras * signo),
      l.moneda, l.tipo_cambio, l.cuit_emisor, l.cae, l.vencimiento_cae, hashPdf, l.confianza, "drive", motivos.join(" · "),
      a.driveFileId, a.driveUrl || "", a.carpeta, periodo, cargaDirecta ? 1 : 0, cargaDirecta ? "sin_revisar" : "", a.corridaId ?? null, a.nombreOriginal,
      JSON.stringify(l), calculado ? 1 : 0, imputaId ?? null,
    ]
  );
  const id = Number(ins.lastInsertRowid);
  await completarCentroCosto(id); // centro de costo por defecto del proveedor

  // Detalle de IVA por alícuota (para el Libro IVA)
  const alic: [string, number][] = [["21%", l.iva_21], ["10.5%", l.iva_10_5], ["27%", l.iva_27], ["otras", l.iva_otros]];
  for (const [al, imp] of alic) if (imp > 0) await db.run(`INSERT INTO facturas_iva_detalle (factura_id,tabla,alicuota,base_imponible,importe) VALUES (?,?,?,?,?)`, [id, "recibidas", al, r2(l.neto_gravado * signo), r2(imp * signo)]);

  if (!cargaDirecta) return { resultado: "bandeja", factura_id: id, motivos };

  // Si es una NC que anula una factura: queda aplicada y la factura original, anulada por NC
  if (esNC && imputaId) await db.run(`UPDATE facturas_recibidas SET estado='anulada_nc', nc_imputa_id=? WHERE id=? AND estado NOT IN ('pagada','anulada','rechazada')`, [id, imputaId]);

  await asientoCompra(id);
  const asiento = await db.get(`SELECT id FROM asientos WHERE referencia_id=? AND referencia_tipo='factura_recibida' LIMIT 1`, [id]);
  if (!asiento) {
    // No quedó el asiento: no se deja a medias. Va a la Bandeja (la factura no se borra).
    const m = "No se pudo generar el asiento de compra";
    await db.run(`UPDATE facturas_recibidas SET estado='requiere_revision', carga_auto=0, revision_auto='', motivo_revision=? WHERE id=?`, [m, id]);
    if (esNC && imputaId) await db.run(`UPDATE facturas_recibidas SET estado='pendiente_pago', nc_imputa_id=NULL WHERE id=? AND estado='anulada_nc'`, [imputaId]);
    return { resultado: "bandeja", factura_id: id, motivos: [m] };
  }
  return { resultado: "cargada", factura_id: id, motivos: [], nc_imputada_a: imputaId };
}
