/**
 * ContaFlow — Comprobante de Retención
 * Cubre los campos SICORE (RG 2233 y concordantes):
 * agente, sujeto, impuesto, régimen, comprobante, base, alícuota, importe, nº certificado.
 * Se genera en dos copias (original + duplicado) por retención.
 */
import { ContaFlowPDF, EmpresaInfo, AZUL, VERDE, ROJO, GRIS, GRIS_L, NEGRO, BLANCO,
         CONTENT_W, MARGIN_L, MARGIN_R, A4_H, fmtMoneda, fmtFecha, truncar } from "./base";
import { rgb } from "pdf-lib";
import db from "@/lib/db";

interface RetencionData {
  tipo: string;
  descripcion: string;
  codigo_regimen: string;
  base_calculo: number;
  alicuota: number;
  importe: number;
  certificado_numero?: string;
  fecha?: string;
  cuit_retenido?: string;
  retenido?: string;
  comprobante_origen?: string;
  monto_comprobante?: number;
}

export async function generarPdfRetencion(
  op: { id: number; numero: string; op_nro_tango?: string; fecha: string; proveedor: string; cuit: string; direccion?: string },
  rets: RetencionData[],
  empresa: EmpresaInfo,
): Promise<Uint8Array> {
  const pdf = new ContaFlowPDF();
  await pdf.init();
  const { font, fontB } = pdf;
  // El comprobante de retención NO lleva la firma de Lucas, salvo que se active el parámetro `retencion_firma_lucas` = 1
  const conFirma = String((await db.get(`SELECT valor FROM parametros WHERE clave='retencion_firma_lucas'`) as any)?.valor || "") === "1";

  for (const ret of rets) {
    for (let copia = 0; copia < 2; copia++) {
      const page = pdf.addPage();
      const { height } = page.getSize();
      let y = pdf.drawHeader(page, empresa, "COMPROBANTE DE RETENCIÓN");

      // Copia (original / duplicado): en la barra azul, DEBAJO del título, para no tapar «COMPROBANTE DE RETENCIÓN»
      const copiaLabel = copia === 0 ? "ORIGINAL" : "DUPLICADO";
      const copiaColor = copia === 0 ? VERDE : GRIS;
      const cwTxt = fontB.widthOfTextAtSize(copiaLabel, 7.5);
      const pillW = Math.max(72, cwTxt + 20), pillH = 15;
      page.drawRectangle({ x: MARGIN_R - pillW, y: height - 62, width: pillW, height: pillH, color: copiaColor });
      page.drawText(copiaLabel, { x: MARGIN_R - pillW + (pillW - cwTxt) / 2, y: height - 62 + (pillH - 7.5 * 0.718) / 2, size: 7.5, font: fontB, color: BLANCO });

      // ── Datos del certificado ─────────────────────────────────────────────
      page.drawRectangle({ x: MARGIN_L, y: y - 32, width: CONTENT_W, height: 32, color: rgb(0.93, 0.95, 0.98) });
      page.drawText("N° CERTIFICADO", { x: MARGIN_L + 8, y: y - 11, size: 7.5, font: fontB, color: GRIS });
      page.drawText(ret.certificado_numero || "—", { x: MARGIN_L + 8, y: y - 23, size: 13, font: fontB, color: AZUL });
      page.drawText("FECHA", { x: MARGIN_R - 120, y: y - 11, size: 7.5, font: fontB, color: GRIS });
      page.drawText(fmtFecha(ret.fecha || op.fecha), { x: MARGIN_R - 120, y: y - 23, size: 11, font: fontB, color: NEGRO });
      page.drawText("OP N°", { x: MARGIN_L + CONTENT_W / 2, y: y - 11, size: 7.5, font: fontB, color: GRIS });
      page.drawText(op.op_nro_tango || op.numero, { x: MARGIN_L + CONTENT_W / 2, y: y - 23, size: 9, font: font, color: NEGRO });
      y -= 40;

      // ── Agente de retención (la empresa) ─────────────────────────────────
      y = pdf.drawSeccion(page, y, "Agente de retención");
      y = pdf.drawDatos(page, y, [["Razón social", empresa.razonSocial], ["CUIT", empresa.cuit], ["Domicilio", `${empresa.domicilio}, ${empresa.localidad}`]], 1, 92);
      y -= 4;

      // ── Sujeto retenido (el proveedor) ─────────────────────────────────────
      y = pdf.drawSeccion(page, y, "Sujeto retenido");
      const sujeto: Array<[string, string]> = [["Razón social", ret.retenido || op.proveedor], ["CUIT", ret.cuit_retenido || op.cuit || "—"]];
      if (op.direccion) sujeto.push(["Domicilio", op.direccion]);
      y = pdf.drawDatos(page, y, sujeto, 1, 92);
      y -= 4;

      // ── Datos de la retención ─────────────────────────────────────────────
      y = pdf.drawSeccion(page, y, "Datos de la retención");
      const impuestoLabel = ret.tipo === "ganancias_sicore" || ret.tipo === "ganancias"
        ? "Impuesto a las Ganancias"
        : ret.tipo === "iibb_agip" || ret.tipo === "iibb_arba" || ret.tipo === "iibb"
        ? "Ingresos Brutos"
        : (ret.tipo || "—");
      const datosRet: Array<[string, string]> = [["Impuesto", impuestoLabel], ["Código de régimen", ret.codigo_regimen || "—"], ["Concepto", ret.descripcion || "—"]];
      if (ret.comprobante_origen) datosRet.push(["Comprobante origen", String(ret.comprobante_origen)]);
      y = pdf.drawDatos(page, y, datosRet, 1, 92);
      y -= 4;

      // ── Importes ─────────────────────────────────────────────────────────
      pdf.drawSeparador(page, y);
      y -= 4;

      const IMP_LABEL_W = 240;
      const IMP_VAL_X   = MARGIN_L + IMP_LABEL_W;
      const IMP_VAL_W   = CONTENT_W - IMP_LABEL_W;

      const drawImpRow = (label: string, value: string, bold = false, bg?: ReturnType<typeof rgb>) => {
        if (bg) page.drawRectangle({ x: MARGIN_L, y: y - 18, width: CONTENT_W, height: 18, color: bg });
        const f = bold ? fontB : font;
        page.drawText(label, { x: MARGIN_L + 8, y: y - 13, size: 9, font: f, color: bold ? NEGRO : GRIS });
        const vw = f.widthOfTextAtSize(value, bold ? 10 : 9);
        page.drawText(value, { x: MARGIN_R - vw - 8, y: y - 13, size: bold ? 10 : 9, font: f, color: bold ? ROJO : NEGRO });
        y -= 18;
      };

      if (ret.monto_comprobante) drawImpRow("Importe del comprobante que origina la retención", fmtMoneda(ret.monto_comprobante));
      drawImpRow("Base de cálculo sujeta a retención", fmtMoneda(ret.base_calculo));
      if (ret.alicuota) drawImpRow(`Alícuota aplicada (${(Number(ret.alicuota) * 100).toFixed(2)} %)`, fmtMoneda(ret.base_calculo * ret.alicuota));
      drawImpRow("IMPORTE RETENIDO", fmtMoneda(ret.importe), true, rgb(0.99, 0.94, 0.93));

      // ── Declaración y firma ───────────────────────────────────────────────
      y -= 16;
      page.drawText("Declaro que los datos consignados son correctos y completos, sin omitir ni falsear dato alguno", {
        x: MARGIN_L, y, size: 7.5, font, color: GRIS,
      });
      y -= 11;
      page.drawText("que deba contener, siendo fiel expresión de la verdad.", {
        x: MARGIN_L, y, size: 7.5, font, color: GRIS,
      });
      y -= 24;

      pdf.drawFirma(page, empresa, MARGIN_R - 95, conFirma ? y - 56 : y, conFirma);
    }
  }

  return pdf.build();
}
