/**
 * ContaFlow — PDF de Acuerdo comercial (diseño propio, mismo encabezado y pie que OP y recibos).
 * Es la única descarga de un acuerdo: ya no se descarga el Word original.
 * Solo se imprimen los datos cargados en el acuerdo; lo que está vacío no aparece.
 */
import { PDFFont, PDFPage } from "pdf-lib";
import { ContaFlowPDF, EmpresaInfo, AZUL, GRIS, GRIS_L, NEGRO, CONTENT_W, MARGIN_L, MARGIN_R, fmtFecha } from "./base";

export interface AcuerdoPDF {
  id: number;
  campania?: string; descripcion?: string; tipo?: string;
  cliente?: string; cliente_cuit?: string; contacto?: string;
  nro_oc?: string | number | null;
  fecha_inicio_iso?: string; fecha_inicio?: string; fecha_fin_iso?: string; fecha_fin?: string;
  importe_mensual?: number; importe_total_acuerdo?: number; importe_canje?: number; moneda?: string; precio_texto?: string;
  modalidad?: string; forma_pago?: string; plazo_pago?: string; plazo_dias?: number | null; facturado_por?: string;
  comision_pct?: number; responsable?: string; comercial?: string; estado?: string;
  detalle?: string; notas?: string;
}

const A4_BOTTOM = 52;

/** Texto compatible con las fuentes estándar del PDF: saltos de línea y caracteres fuera del juego se reemplazan. */
function limpiar(t: any, font: PDFFont): string {
  const set = new Set(font.getCharacterSet());
  let out = "";
  for (const ch of String(t ?? "").replace(/\r/g, "").replace(/\t/g, "  ")) {
    const cp = ch.codePointAt(0)!;
    if (ch === "\n") out += "\n";
    else if (cp === 0xA0) out += " ";
    else if (set.has(cp)) out += ch;
    else out += "?";
  }
  return out;
}

function partir(texto: string, font: PDFFont, size: number, maxW: number): string[] {
  const lineas: string[] = [];
  for (const parrafo of texto.split("\n")) {
    if (!parrafo.trim()) { lineas.push(""); continue; }
    let actual = "";
    for (const palabra of parrafo.split(/\s+/)) {
      const t = actual ? `${actual} ${palabra}` : palabra;
      if (font.widthOfTextAtSize(t, size) > maxW && actual) { lineas.push(actual); actual = palabra; } else actual = t;
    }
    if (actual) lineas.push(actual);
  }
  return lineas;
}

function importe(n: number, moneda?: string): string {
  const v = Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return /USD|DOL/i.test(moneda || "") ? `US$ ${v}` : `$ ${v}`;
}

function fechaDe(iso?: string, libre?: string): string {
  if (iso && /^\d{4}-\d{2}-\d{2}/.test(iso)) return fmtFecha(iso);
  return libre || "";
}

export async function generarPdfAcuerdo(a: AcuerdoPDF, empresa: EmpresaInfo): Promise<Uint8Array> {
  const pdf = new ContaFlowPDF();
  await pdf.init();
  const { font, fontB } = pdf;
  let page: PDFPage = pdf.addPage();

  const titulo = limpiar(a.campania || a.descripcion || "Acuerdo comercial", fontB);
  let y = pdf.drawHeader(page, empresa, "ACUERDO COMERCIAL", `N° ${a.id}${a.estado ? `  ·  ${a.estado}` : ""}`);

  const nuevaPagina = () => { page = pdf.addPage(); y = pdf.drawHeader(page, empresa, "ACUERDO COMERCIAL", `N° ${a.id}  ·  continuación`); };
  const asegurar = (alto: number) => { if (y - alto < A4_BOTTOM) nuevaPagina(); };

  // Título del acuerdo (puede ocupar varios renglones)
  const lineasTitulo = partir(titulo, fontB, 14, CONTENT_W - 16);
  const altoTitulo = 14 + lineasTitulo.length * 17;
  page.drawRectangle({ x: MARGIN_L, y: y - altoTitulo, width: CONTENT_W, height: altoTitulo, color: GRIS_L });
  page.drawText("ACUERDO", { x: MARGIN_L + 8, y: y - 11, size: 7.5, font: fontB, color: GRIS });
  lineasTitulo.forEach((l, i) => page.drawText(l, { x: MARGIN_L + 8, y: y - 26 - i * 17, size: 14, font: fontB, color: AZUL }));
  y -= altoTitulo + 10;

  const vigencia = `${fechaDe(a.fecha_inicio_iso, a.fecha_inicio) || "—"} a ${fechaDe(a.fecha_fin_iso, a.fecha_fin) || "sin fecha de fin"}`;
  const secciones: Array<{ titulo: string; filas: Array<[string, string]> }> = [
    { titulo: "Partes", filas: [
      ["Cliente", a.cliente || ""], ["CUIT", a.cliente_cuit || ""], ["Contacto", a.contacto || ""],
      ["Facturado por", a.facturado_por || ""], ["Comercial", a.comercial || a.responsable || ""],
      ["Orden de compra", String(a.nro_oc ?? "").replace(/\.0$/, "")],
    ] },
    { titulo: "Vigencia e importes", filas: [
      ["Vigencia", vigencia],
      ["Importe mensual", a.importe_mensual ? `${importe(a.importe_mensual, a.moneda)}${a.moneda && !/^ARS$/i.test(a.moneda) ? `  (${a.moneda})` : ""}` : ""],
      ["Importe total", a.importe_total_acuerdo ? importe(a.importe_total_acuerdo, a.moneda) : ""],
      ["Canje", a.importe_canje ? importe(a.importe_canje, a.moneda) : ""],
      ["Precio", a.precio_texto || ""], ["Modalidad", a.modalidad || ""],
    ] },
    { titulo: "Condiciones de pago y comisión", filas: [
      ["Forma de pago", a.forma_pago || ""],
      ["Plazo de pago", a.plazo_pago || (a.plazo_dias ? `${a.plazo_dias} días` : "")],
      ["Comisión", a.comision_pct ? `${a.comision_pct}%` : ""],
    ] },
  ];

  for (const s of secciones) {
    const filas = s.filas.filter(([, v]) => v).map(([k, v]) => [limpiar(k, fontB), limpiar(v, font)] as [string, string]);
    if (!filas.length) continue;
    asegurar(SECCION(filas.length));
    y = pdf.drawSeccion(page, y, s.titulo);
    y = pdf.drawDatos(page, y, filas, 2) - 6;
  }

  // Condiciones / detalle del acuerdo: texto libre, con salto de página si hace falta
  const detalle = limpiar(a.detalle || a.notas || "", font).trim();
  if (detalle) {
    asegurar(60);
    y = pdf.drawSeccion(page, y, "Condiciones del acuerdo");
    for (const l of partir(detalle, font, 8.5, CONTENT_W - 12)) {
      if (y < A4_BOTTOM) { nuevaPagina(); }
      if (l) page.drawText(l, { x: MARGIN_L + 6, y, size: 8.5, font, color: NEGRO });
      y -= 11.5;
    }
    y -= 6;
  }

  page.drawLine({ start: { x: MARGIN_L, y: Math.max(y, A4_BOTTOM) }, end: { x: MARGIN_R, y: Math.max(y, A4_BOTTOM) }, thickness: 0.3, color: GRIS });
  return pdf.build();
}

// Alto aproximado de una sección con N datos en dos columnas (banda + margen + renglones)
const SECCION = (n: number) => 18 + 14 + Math.ceil(n / 2) * 14 + 10;
