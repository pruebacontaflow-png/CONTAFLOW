/**
 * ContaFlow — PDF de Recibo de cobro
 */
import { ContaFlowPDF, EmpresaInfo, AZUL, GRIS, GRIS_L, NEGRO, CONTENT_W,
         MARGIN_L, MARGIN_R, fmtMoneda, fmtFecha, truncar } from "./base";
import { rgb } from "pdf-lib";
import { numeroALetras } from "@/lib/pdf-simple";

export interface ReciboPDF {
  numero: string;
  fecha: string;
  importe: number;
  concepto?: string;
  medio_cobro?: string;
  cliente_nombre: string;
  cliente_cuit?: string;
  banco_nombre?: string;
  asiento_numero?: string;
}

export interface ItemReciboPDF {
  tipo_comprobante?: string;
  factura_numero?: string;
  fecha_emision?: string;
  factura_total?: number;
  importe: number;
}

export async function generarPdfRecibo(
  rec: ReciboPDF,
  items: ItemReciboPDF[],
  empresa: EmpresaInfo,
): Promise<Uint8Array> {
  const pdf = new ContaFlowPDF();
  await pdf.init();
  const page = pdf.addPage();
  const { font, fontB } = pdf;

  let y = pdf.drawHeader(page, empresa, "RECIBO DE COBRO", "Documento no válido como factura");

  // Número y fecha destacados
  page.drawRectangle({ x: MARGIN_L, y: y - 28, width: CONTENT_W, height: 28, color: rgb(0.93, 0.95, 0.98) });
  page.drawText("N° DE RECIBO", { x: MARGIN_L + 8, y: y - 10, size: 7.5, font: fontB, color: GRIS });
  page.drawText(rec.numero, { x: MARGIN_L + 8, y: y - 22, size: 13, font: fontB, color: AZUL });
  page.drawText("FECHA", { x: MARGIN_R - 120, y: y - 10, size: 7.5, font: fontB, color: GRIS });
  page.drawText(fmtFecha(rec.fecha), { x: MARGIN_R - 120, y: y - 22, size: 11, font: fontB, color: NEGRO });
  y -= 36;

  // Cliente
  y = pdf.drawSectionLabel(page, y, "Recibimos de");
  y -= 10;
  y = pdf.drawKV(page, MARGIN_L, y, "Razón Social:", truncar(rec.cliente_nombre || "", font, 8.5, CONTENT_W - 100), 85);
  y = pdf.drawKV(page, MARGIN_L, y, "CUIT:", rec.cliente_cuit || "—", 85);
  y = pdf.drawKV(page, MARGIN_L, y, "Medio de cobro:", rec.medio_cobro || "—", 85);
  if (rec.banco_nombre) y = pdf.drawKV(page, MARGIN_L, y, "Cuenta:", truncar(rec.banco_nombre, font, 8.5, CONTENT_W - 100), 85);
  if (rec.concepto) y = pdf.drawKV(page, MARGIN_L, y, "Concepto:", truncar(rec.concepto, font, 8.5, CONTENT_W - 100), 85);
  y -= 6;

  // Facturas canceladas
  y = pdf.drawSectionLabel(page, y, "Comprobantes cancelados");
  const COL_TIPO  = { x: MARGIN_L,       w: 120, label: "TIPO",        align: "left"   as const };
  const COL_NRO   = { x: MARGIN_L + 120, w: 110, label: "NÚMERO",      align: "left"   as const };
  const COL_FEMIS = { x: MARGIN_L + 230, w: 90,  label: "F. EMISIÓN",  align: "center" as const };
  const COL_TOT   = { x: MARGIN_L + 320, w: 100, label: "TOTAL FACT.", align: "right"  as const };
  const COL_IMP   = { x: MARGIN_L + 420, w: CONTENT_W - 420, label: "COBRADO", align: "right" as const };
  y = pdf.drawTableHeader(page, y, 18, [COL_TIPO, COL_NRO, COL_FEMIS, COL_TOT, COL_IMP]);

  let total = 0;
  items.forEach((it, i) => {
    const imp = Number(it.importe) || 0;
    total += imp;
    pdf.drawTableRow(page, y, 16, [
      { x: COL_TIPO.x,  w: COL_TIPO.w,  text: truncar(it.tipo_comprobante || "", font, 8, 112) },
      { x: COL_NRO.x,   w: COL_NRO.w,   text: String(it.factura_numero || "") },
      { x: COL_FEMIS.x, w: COL_FEMIS.w, text: fmtFecha(it.fecha_emision || ""), align: "center" },
      { x: COL_TOT.x,   w: COL_TOT.w,   text: fmtMoneda(Number(it.factura_total) || 0), align: "right" },
      { x: COL_IMP.x,   w: COL_IMP.w,   text: fmtMoneda(imp), align: "right" },
    ], i % 2 === 1 ? GRIS_L : undefined);
    y -= 16;
  });
  page.drawLine({ start: { x: MARGIN_L, y }, end: { x: MARGIN_R, y }, thickness: 0.5, color: GRIS });
  y -= 10;

  y = pdf.drawResumenRow(page, y, "TOTAL COBRADO", fmtMoneda(Number(rec.importe) || total), 22, true, rgb(0.90, 0.96, 0.94));
  y -= 8;
  const son = `SON: ${numeroALetras(Number(rec.importe) || total)}`;
  page.drawText(truncar(son, font, 8.5, CONTENT_W), { x: MARGIN_L, y: y - 8, size: 8.5, font, color: NEGRO });
  y -= 40;

  // Firma
  const lineY = Math.min(y - 20, 150);
  page.drawLine({ start: { x: MARGIN_R - 160, y: lineY }, end: { x: MARGIN_R, y: lineY }, thickness: 0.5, color: NEGRO });
  const fnW = font.widthOfTextAtSize(empresa.firmante, 8.5);
  page.drawText(empresa.firmante, { x: MARGIN_R - fnW, y: lineY - 12, size: 8.5, font, color: NEGRO });
  const cgW = font.widthOfTextAtSize(empresa.cargo, 7.5);
  page.drawText(empresa.cargo, { x: MARGIN_R - cgW, y: lineY - 22, size: 7.5, font, color: GRIS });

  return pdf.build();
}
