import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";

/** Cruza cada página con un sello "ANULADA" y deja al pie quién, cuándo y por qué. */
export async function sellarAnulada(bytes: Uint8Array, detalle: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const fuente = await doc.embedFont(StandardFonts.HelveticaBold);
  // Las fuentes estándar solo admiten caracteres Latin-1
  const texto = detalle.replace(/[^\x20-\x7E\xA0-\xFF]/g, "-").slice(0, 120);
  for (const page of doc.getPages()) {
    const { width } = page.getSize();
    page.drawText("ANULADA", { x: 110, y: 300, size: 100, font: fuente, color: rgb(0.75, 0.1, 0.1), opacity: 0.22, rotate: degrees(38) });
    page.drawText(texto, { x: 40, y: 56, size: 9, font: fuente, color: rgb(0.6, 0.23, 0.11), maxWidth: width - 80 });
  }
  return doc.save();
}
