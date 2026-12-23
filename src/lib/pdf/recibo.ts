/**
 * ContaFlow — PDF de Recibo de cobro (mismo modelo que la Orden de Pago)
 * Encabezado azul de la empresa, RC-AAAA-NNNNNN y fecha, cliente (CUIT e IVA), comprobantes cancelados,
 * medio de cobro, retenciones sufridas (solo las que tienen certificado), total en números y letras y firma.
 */
import { ContaFlowPDF, EmpresaInfo, AZUL, ROJO, GRIS, GRIS_L, NEGRO, CONTENT_W,
         MARGIN_L, MARGIN_R, fmtMoneda, fmtFecha, truncar } from "./base";
import { rgb, degrees } from "pdf-lib";
import { numeroALetras } from "@/lib/pdf-simple";

export interface ReciboPDF {
  numero: string;
  fecha: string;
  importe: number;               // lo que efectivamente ingresó
  concepto?: string;
  medio_cobro?: string;
  cliente_nombre: string;
  cliente_cuit?: string;
  cliente_condicion_iva?: string;
  banco_nombre?: string;
  referencia_banco?: string;     // fecha y descripción de la línea del extracto
  numero_tango?: string;
  diferencia?: number;           // parte de lo facturado que no ingresó y no tiene certificado de retención: saldo a revisar
  asiento_numero?: string;
  anulado?: number;
}

export interface ItemReciboPDF {
  tipo_comprobante?: string;
  punto_venta?: string | number;
  factura_numero?: string;
  fecha_emision?: string;
  factura_total?: number;
  importe: number;               // importe de la factura que cancela este cobro
}

export interface RetencionSufridaPDF {
  tipo: string;
  certificado_numero?: string;
  fecha?: string;
  importe: number;
}

const MEDIOS: Record<string, string> = { transferencia: "Transferencia bancaria", efectivo: "Efectivo", cheque: "Cheque", echeq: "E-Cheq", deposito: "Depósito" };

export async function generarPdfRecibo(
  rec: ReciboPDF,
  items: ItemReciboPDF[],
  empresa: EmpresaInfo,
  retenciones: RetencionSufridaPDF[] = [],
): Promise<Uint8Array> {
  const pdf = new ContaFlowPDF();
  await pdf.init();
  const page = pdf.addPage();
  const { font, fontB } = pdf;

  let y = pdf.drawHeader(page, empresa, "RECIBO DE COBRO", rec.numero_tango ? `Tango: ${rec.numero_tango}` : "Documento no válido como factura");

  // ── Número y fecha destacados ──────────────────────────────────────────────
  page.drawRectangle({ x: MARGIN_L, y: y - 28, width: CONTENT_W, height: 28, color: rgb(0.93, 0.95, 0.98) });
  page.drawText("N° DE RECIBO", { x: MARGIN_L + 8, y: y - 10, size: 7.5, font: fontB, color: GRIS });
  page.drawText(rec.numero, { x: MARGIN_L + 8, y: y - 22, size: 13, font: fontB, color: AZUL });
  page.drawText("FECHA", { x: MARGIN_R - 120, y: y - 10, size: 7.5, font: fontB, color: GRIS });
  page.drawText(fmtFecha(rec.fecha), { x: MARGIN_R - 120, y: y - 22, size: 11, font: fontB, color: NEGRO });
  y -= 36;

  // ── Cliente ────────────────────────────────────────────────────────────────
  y = pdf.drawSeccion(page, y, "Recibimos de");
  y = pdf.drawDatos(page, y, [["Razón social", rec.cliente_nombre]], 1);
  y = pdf.drawDatos(page, y, [["CUIT", rec.cliente_cuit || "—"], ["Condición IVA", rec.cliente_condicion_iva || "—"]], 2);
  y -= 4;

  // ── Comprobantes cancelados ────────────────────────────────────────────────
  y = pdf.drawSectionLabel(page, y, "Comprobantes cancelados");
  y -= 3;
  const COL_TIPO  = { x: MARGIN_L,       w: 120, label: "TIPO",        align: "left"   as const };
  const COL_NRO   = { x: MARGIN_L + 120, w: 110, label: "NÚMERO",      align: "left"   as const };
  const COL_FEMIS = { x: MARGIN_L + 230, w: 90,  label: "F. EMISIÓN",  align: "center" as const };
  const COL_TOT   = { x: MARGIN_L + 320, w: 100, label: "TOTAL FACT.", align: "right"  as const };
  const COL_IMP   = { x: MARGIN_L + 420, w: CONTENT_W - 420, label: "IMPORTE", align: "right" as const };
  y = pdf.drawTableHeader(page, y, 18, [COL_TIPO, COL_NRO, COL_FEMIS, COL_TOT, COL_IMP]);

  let totalFacturas = 0;
  items.forEach((it, i) => {
    const imp = Number(it.importe) || 0;
    totalFacturas += imp;
    const pv = it.punto_venta ? `${String(it.punto_venta).padStart(5, "0")}-` : "";
    pdf.drawTableRow(page, y, 16, [
      { x: COL_TIPO.x,  w: COL_TIPO.w,  text: truncar(it.tipo_comprobante || "", font, 8, 112) },
      { x: COL_NRO.x,   w: COL_NRO.w,   text: truncar(`${pv}${String(it.factura_numero || "")}`, font, 8.5, 104) },
      { x: COL_FEMIS.x, w: COL_FEMIS.w, text: fmtFecha(it.fecha_emision || ""), align: "center" },
      { x: COL_TOT.x,   w: COL_TOT.w,   text: fmtMoneda(Number(it.factura_total) || 0), align: "right" },
      { x: COL_IMP.x,   w: COL_IMP.w,   text: fmtMoneda(imp), align: "right" },
    ], i % 2 === 1 ? GRIS_L : undefined);
    y -= 16;
  });
  pdf.drawSeparador(page, y);
  y -= 10;

  // ── Medio de cobro ─────────────────────────────────────────────────────────
  y = pdf.drawSeccion(page, y, "Medio de cobro");
  const medio: Array<[string, string]> = [["Medio", MEDIOS[String(rec.medio_cobro || "")] || rec.medio_cobro || "—"]];
  if (rec.banco_nombre) medio.push(["Banco / cuenta", rec.banco_nombre]);
  if (rec.referencia_banco) medio.push(["Referencia", rec.referencia_banco]);
  if (rec.concepto) medio.push(["Concepto", rec.concepto]);
  y = pdf.drawDatos(page, y, medio, 1, 92);
  y -= 4;

  // ── Retenciones sufridas (solo con certificado) ────────────────────────────
  const totalRet = retenciones.reduce((a, r) => a + (Number(r.importe) || 0), 0);
  if (retenciones.length) {
    y = pdf.drawSectionLabel(page, y, "Retenciones sufridas");
    y -= 3;
    const RC_TIPO = { x: MARGIN_L,       w: 200, label: "IMPUESTO",        align: "left"   as const };
    const RC_CERT = { x: MARGIN_L + 200, w: 130, label: "N° CERTIFICADO",  align: "center" as const };
    const RC_FEC  = { x: MARGIN_L + 330, w: 90,  label: "FECHA",           align: "center" as const };
    const RC_IMP  = { x: MARGIN_L + 420, w: CONTENT_W - 420, label: "IMPORTE", align: "right" as const };
    y = pdf.drawTableHeader(page, y, 18, [RC_TIPO, RC_CERT, RC_FEC, RC_IMP]);
    retenciones.forEach((r, i) => {
      pdf.drawTableRow(page, y, 15, [
        { x: RC_TIPO.x, w: RC_TIPO.w, text: truncar(r.tipo || "", font, 8, 192) },
        { x: RC_CERT.x, w: RC_CERT.w, text: r.certificado_numero || "—", align: "center" },
        { x: RC_FEC.x,  w: RC_FEC.w,  text: fmtFecha(r.fecha || ""), align: "center" },
        { x: RC_IMP.x,  w: RC_IMP.w,  text: fmtMoneda(r.importe), align: "right", color: ROJO },
      ], i % 2 === 1 ? GRIS_L : undefined);
      y -= 15;
    });
    pdf.drawSeparador(page, y);
    y -= 10;
  }

  // ── Resumen ────────────────────────────────────────────────────────────────
  const dif = Number(rec.diferencia) || 0;
  const cobrado = Number(rec.importe);
  y -= 2;
  if (totalRet > 0 || dif !== 0) {
    y = pdf.drawResumenRow(page, y, "Total de comprobantes cancelados", fmtMoneda(totalFacturas), 16);
    if (totalRet > 0) y = pdf.drawResumenRow(page, y, `Retenciones sufridas (${retenciones.length})`, `- ${fmtMoneda(totalRet)}`, 16, false, rgb(0.99, 0.95, 0.94));
    if (dif !== 0) y = pdf.drawResumenRow(page, y, "Diferencia sin certificado (saldo a revisar)", `- ${fmtMoneda(dif)}`, 16, false, rgb(0.99, 0.97, 0.90));
  }
  y = pdf.drawResumenRow(page, y, "TOTAL COBRADO", fmtMoneda(cobrado), 24, true, rgb(0.90, 0.96, 0.94));
  y -= 8;

  // ── Total en letras ────────────────────────────────────────────────────────
  y = pdf.drawSon(page, y, numeroALetras(cobrado)) - 8;

  // ── Firma de Lucas ─────────────────────────────────────────────────────────
  const lineY = Math.max(Math.min(y - 72, 150), 82);
  pdf.drawFirma(page, empresa, MARGIN_R - 95, lineY, true);

  if (rec.anulado) {
    page.drawText("ANULADO", { x: 120, y: 300, size: 90, font: fontB, color: rgb(0.75, 0.1, 0.1), opacity: 0.2, rotate: degrees(38) });
  }
  return pdf.build();
}
