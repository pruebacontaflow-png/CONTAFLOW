/**
 * ContaFlow PDF — módulo base
 * Encabezado, pie y utilidades compartidas para todos los documentos.
 * Usa pdf-lib con fuentes estándar (Helvetica/Helvetica-Bold).
 */
import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb, degrees } from "pdf-lib";
import { readFile } from "fs/promises";
import path from "path";
import { raizEmpresa } from "@/lib/empresa-contexto";

// ── Paleta ContaFlow ──────────────────────────────────────────────────────────
export const AZUL   = rgb(0.094, 0.373, 0.647);  // #185fa5
export const VERDE  = rgb(0.059, 0.431, 0.337);  // #0F6E56
export const ROJO   = rgb(0.600, 0.235, 0.110);  // #993C1D
export const GRIS   = rgb(0.420, 0.447, 0.502);  // #6b7280
export const GRIS_L = rgb(0.953, 0.961, 0.969);  // #f3f4f6
export const NEGRO  = rgb(0.067, 0.082, 0.161);  // #111827
export const BLANCO = rgb(1, 1, 1);

// ── Constantes de página A4 ───────────────────────────────────────────────────
export const A4_W = 595.28;
export const A4_H = 841.89;
export const MARGIN_L = 36;
export const MARGIN_R = A4_W - 36;
export const CONTENT_W = MARGIN_R - MARGIN_L;

// ── Helpers ───────────────────────────────────────────────────────────────────
export const fmtMoneda = (n: number) =>
  "$ " + (Number(n) || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtFecha = (iso: string) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || "";
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
};

/** Trunca texto para que quepa en ancho `maxW` puntos con la fuente/tamaño dados */
export function truncar(text: string, font: PDFFont, size: number, maxW: number): string {
  if (font.widthOfTextAtSize(text, size) <= maxW) return text;
  let t = text;
  while (t.length > 1 && font.widthOfTextAtSize(t + "…", size) > maxW) {
    t = t.slice(0, -1);
  }
  return t + "…";
}

// ── PDF builder ───────────────────────────────────────────────────────────────
export interface EmpresaInfo {
  razonSocial: string;
  cuit: string;
  domicilio: string;
  localidad: string;
  firmante: string;
  cargo: string;
}

/** Firma de Lucas Jinkis (PNG transparente 199×129). `datos/` no va a GitHub: si el archivo no existe, la línea queda vacía y no hay error. */
export const rutaFirma = async () => path.join(await raizEmpresa(), "datos", "firmas", "firma-lucas-jinkis.png");

// ── Geometría común de las secciones (una sola definición para OP, retención y recibo) ──────────
export const SECCION_ALTO = 18;      // alto de la banda gris
export const SECCION_MARGEN = 6;     // aire fijo entre la banda y el primer dato
export const FILA_DATOS = 14;        // alto de cada renglón etiqueta/valor
const CAP_HELVETICA = 0.718;         // altura de las mayúsculas / tamaño de fuente

export class ContaFlowPDF {
  doc!: PDFDocument;
  font!: PDFFont;
  fontB!: PDFFont;
  pages: PDFPage[] = [];
  firma: PDFImage | null = null;

  async init() {
    this.doc = await PDFDocument.create();
    this.font  = await this.doc.embedFont(StandardFonts.Helvetica);
    this.fontB = await this.doc.embedFont(StandardFonts.HelveticaBold);
    try {
      this.firma = await this.doc.embedPng(await readFile(await rutaFirma()));
    } catch { this.firma = null; } // sin archivo de firma: línea vacía
  }

  /** Bloque de firma centrado: imagen (si hay y `conFirma`) sobre la línea, y debajo nombre, cargo y «Por empresa».
   *  La imagen se escala proporcionalmente para entrar en `maxW × maxH`. Devuelve la Y del último renglón. */
  drawFirma(page: PDFPage, empresa: EmpresaInfo, cx: number, lineY: number, conFirma = true, anchoLinea = 170, maxW = 120, maxH = 62): number {
    if (conFirma && this.firma) {
      const esc = Math.min(maxW / this.firma.width, maxH / this.firma.height);
      const w = this.firma.width * esc, h = this.firma.height * esc;
      page.drawImage(this.firma, { x: cx - w / 2, y: lineY + 2, width: w, height: h });
    }
    page.drawLine({ start: { x: cx - anchoLinea / 2, y: lineY }, end: { x: cx + anchoLinea / 2, y: lineY }, thickness: 0.5, color: NEGRO });
    const centrado = (t: string, f: PDFFont, sz: number, y: number, color = NEGRO) => {
      const maxAncho = anchoLinea + 40;
      const txt = truncar(t, f, sz, maxAncho);
      page.drawText(txt, { x: cx - f.widthOfTextAtSize(txt, sz) / 2, y, size: sz, font: f, color });
    };
    centrado(empresa.firmante, this.font, 8.5, lineY - 12);
    centrado(empresa.cargo, this.font, 7.5, lineY - 22, GRIS);
    centrado(`Por ${empresa.razonSocial}`, this.fontB, 7.5, lineY - 33, GRIS);
    return lineY - 33;
  }

  /** «SON: …» con el importe en letras, en un recuadro que crece a dos o tres renglones si el texto no entra. Devuelve la Y de abajo. */
  drawSon(page: PDFPage, y: number, letras: string): number {
    const maxW = CONTENT_W - 50, size = 8.5;
    const lineas: string[] = []; let actual = "";
    for (const w of letras.split(" ")) {
      const t = actual ? actual + " " + w : w;
      if (this.font.widthOfTextAtSize(t, size) > maxW && actual) { lineas.push(actual); actual = w; } else actual = t;
    }
    if (actual) lineas.push(actual);
    const h = 12 + lineas.length * 11;
    page.drawRectangle({ x: MARGIN_L, y: y - h, width: CONTENT_W, height: h, color: GRIS_L });
    page.drawText("SON:", { x: MARGIN_L + 8, y: y - 14, size: 7.5, font: this.fontB, color: GRIS });
    lineas.forEach((l, i) => page.drawText(l, { x: MARGIN_L + 36, y: y - 14 - i * 11, size, font: this.font, color: NEGRO }));
    return y - h;
  }

  /** Línea separadora pareja (mismo trazo, color y largo en todos los documentos). */
  drawSeparador(page: PDFPage, y: number) {
    page.drawLine({ start: { x: MARGIN_L, y }, end: { x: MARGIN_R, y }, thickness: 0.5, color: GRIS });
  }

  /** Sección: banda gris con el título CENTRADO VERTICALMENTE en la banda (se calcula con la altura de mayúscula,
   *  no con una constante) y margen fijo debajo. Devuelve la Y donde empieza el primer dato. */
  drawSeccion(page: PDFPage, y: number, titulo: string): number {
    const size = 7.5;
    page.drawRectangle({ x: MARGIN_L, y: y - SECCION_ALTO, width: CONTENT_W, height: SECCION_ALTO, color: GRIS_L });
    page.drawText(titulo.toUpperCase(), {
      x: MARGIN_L + 6,
      y: y - SECCION_ALTO / 2 - (size * CAP_HELVETICA) / 2,
      size, font: this.fontB, color: GRIS,
    });
    return y - SECCION_ALTO - SECCION_MARGEN - 8; // 8 = ascendente del primer renglón de datos
  }

  /** Datos en columnas etiqueta/valor: `cols` = 1 o 2. Cada valor se trunca a su columna para que un nombre largo
   *  no pise a la etiqueta de la columna siguiente. Devuelve la Y siguiente. */
  drawDatos(page: PDFPage, y: number, filas: Array<[string, string]>, cols: 1 | 2 = 2, labelW = 92): number {
    const colW = CONTENT_W / cols;
    const n = Math.ceil(filas.length / cols);
    for (let i = 0; i < filas.length; i++) {
      const col = cols === 1 ? 0 : Math.floor(i / n), fila = cols === 1 ? i : i % n;
      const x = MARGIN_L + col * colW + (col ? 6 : 0);
      const yy = y - fila * FILA_DATOS;
      page.drawText(truncar(filas[i][0], this.fontB, 8, labelW - 4), { x, y: yy, size: 8, font: this.fontB, color: GRIS });
      const maxV = colW - labelW - 10;
      page.drawText(truncar(filas[i][1] || "—", this.font, 8.5, maxV), { x: x + labelW, y: yy, size: 8.5, font: this.font, color: NEGRO });
    }
    return y - n * FILA_DATOS - 4;
  }

  addPage(): PDFPage {
    const page = this.doc.addPage([A4_W, A4_H]);
    this.pages.push(page);
    return page;
  }

  /** Dibuja el encabezado de la empresa y el título del documento.
   * Retorna la Y disponible después del encabezado. */
  drawHeader(page: PDFPage, empresa: EmpresaInfo, titulo: string, subtitulo?: string): number {
    const { width, height } = page.getSize();

    // Barra azul superior
    page.drawRectangle({
      x: 0, y: height - 68,
      width, height: 68,
      color: AZUL,
    });

    // Nombre empresa — blanco, negrita
    page.drawText(empresa.razonSocial.toUpperCase(), {
      x: MARGIN_L, y: height - 28,
      size: 13, font: this.fontB, color: BLANCO,
    });
    page.drawText(`CUIT ${empresa.cuit}`, {
      x: MARGIN_L, y: height - 44,
      size: 9, font: this.font, color: rgb(0.85, 0.90, 0.96),
    });
    page.drawText(`${empresa.domicilio}  ·  ${empresa.localidad}`, {
      x: MARGIN_L, y: height - 56,
      size: 8, font: this.font, color: rgb(0.78, 0.84, 0.92),
    });

    // Título del documento — a la derecha en blanco
    const tW = this.fontB.widthOfTextAtSize(titulo, 14);
    page.drawText(titulo, {
      x: MARGIN_R - tW, y: height - 32,
      size: 14, font: this.fontB, color: BLANCO,
    });
    if (subtitulo) {
      const sW = this.font.widthOfTextAtSize(subtitulo, 9);
      page.drawText(subtitulo, {
        x: MARGIN_R - sW, y: height - 48,
        size: 9, font: this.font, color: rgb(0.85, 0.90, 0.96),
      });
    }

    // Línea divisoria
    page.drawLine({
      start: { x: MARGIN_L, y: height - 76 },
      end:   { x: MARGIN_R, y: height - 76 },
      thickness: 0.5, color: GRIS,
    });

    return height - 90; // Y disponible
  }

  /** Dibuja el pie de página */
  drawFooter(page: PDFPage, pageNum: number, totalPages: number) {
    const ahora = new Date();
    const fechaHora = `${String(ahora.getDate()).padStart(2,"0")}/${String(ahora.getMonth()+1).padStart(2,"0")}/${ahora.getFullYear()} ${String(ahora.getHours()).padStart(2,"0")}:${String(ahora.getMinutes()).padStart(2,"0")}`;

    page.drawLine({
      start: { x: MARGIN_L, y: 36 },
      end:   { x: MARGIN_R, y: 36 },
      thickness: 0.5, color: GRIS,
    });
    page.drawText(`Generado por ContaFlow  ·  ${fechaHora}`, {
      x: MARGIN_L, y: 24,
      size: 7, font: this.font, color: GRIS,
    });
    const pText = `Pág. ${pageNum} de ${totalPages}`;
    const pW = this.font.widthOfTextAtSize(pText, 7);
    page.drawText(pText, {
      x: MARGIN_R - pW, y: 24,
      size: 7, font: this.font, color: GRIS,
    });
  }

  /** Dibuja una fila de tabla con fondo opcional */
  drawTableRow(
    page: PDFPage,
    y: number,
    rowH: number,
    cols: Array<{ x: number; w: number; text: string; align?: "left" | "right" | "center"; bold?: boolean; size?: number; color?: ReturnType<typeof rgb> }>,
    bg?: ReturnType<typeof rgb>,
  ) {
    if (bg) page.drawRectangle({ x: MARGIN_L, y: y - rowH, width: CONTENT_W, height: rowH, color: bg });
    for (const col of cols) {
      const f = col.bold ? this.fontB : this.font;
      const sz = col.size ?? 8.5;
      const cl = col.color ?? NEGRO;
      const tw = f.widthOfTextAtSize(col.text, sz);
      let tx: number;
      if (col.align === "right") tx = col.x + col.w - tw - 4;
      else if (col.align === "center") tx = col.x + (col.w - tw) / 2;
      else tx = col.x + 4;
      page.drawText(col.text, { x: tx, y: y - rowH + (rowH - sz) / 2 + 1, size: sz, font: f, color: cl });
    }
  }

  /** Cabecera de tabla con fondo azul */
  drawTableHeader(
    page: PDFPage,
    y: number,
    rowH: number,
    cols: Array<{ x: number; w: number; label: string; align?: "left" | "right" | "center" }>,
  ) {
    page.drawRectangle({ x: MARGIN_L, y: y - rowH, width: CONTENT_W, height: rowH, color: AZUL });
    for (const col of cols) {
      const tw = this.fontB.widthOfTextAtSize(col.label, 8);
      let tx: number;
      if (col.align === "right") tx = col.x + col.w - tw - 4;
      else if (col.align === "center") tx = col.x + (col.w - tw) / 2;
      else tx = col.x + 4;
      page.drawText(col.label, { x: tx, y: y - rowH + (rowH - 8) / 2 + 1, size: 8, font: this.fontB, color: BLANCO });
    }
    return y - rowH;
  }

  /** Compatibilidad: devuelve el Y de abajo de la banda (la banda se dibuja centrada igual que `drawSeccion`). */
  drawSectionLabel(page: PDFPage, y: number, label: string): number {
    this.drawSeccion(page, y, label);
    return y - SECCION_ALTO;
  }

  /** Dibuja una línea de datos (label: valor) */
  drawKV(page: PDFPage, x: number, y: number, label: string, value: string, labelW = 100): number {
    page.drawText(label, { x, y, size: 8, font: this.fontB, color: GRIS });
    page.drawText(value, { x: x + labelW, y, size: 8.5, font: this.font, color: NEGRO });
    return y - 13;
  }

  /** Dibuja una caja de resumen con dos columnas (etiqueta / importe) */
  drawResumenRow(page: PDFPage, y: number, label: string, value: string, h = 18, bold = false, bgColor?: ReturnType<typeof rgb>) {
    if (bgColor) page.drawRectangle({ x: MARGIN_L, y: y - h, width: CONTENT_W, height: h, color: bgColor });
    const f = bold ? this.fontB : this.font;
    page.drawText(label, { x: MARGIN_L + 8, y: y - h + (h - 9) / 2 + 1, size: 9, font: f, color: bold ? NEGRO : GRIS });
    const vw = (bold ? this.fontB : this.font).widthOfTextAtSize(value, 10);
    page.drawText(value, { x: MARGIN_R - vw - 8, y: y - h + (h - 10) / 2 + 1, size: 10, font: bold ? this.fontB : this.font, color: bold ? VERDE : NEGRO });
    return y - h;
  }

  async build(): Promise<Uint8Array> {
    const totalPages = this.pages.length;
    this.pages.forEach((p, i) => this.drawFooter(p, i + 1, totalPages));
    return this.doc.save();
  }
}
