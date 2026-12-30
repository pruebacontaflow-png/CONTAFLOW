/**
 * Lectura de facturas (PDF o imagen) con la API de Claude.
 * - La clave va en ANTHROPIC_API_KEY (.env.local). Nunca se escribe en archivos versionados.
 * - El modelo sale de parametros.claude_modelo_extraccion (no está fijo en el código).
 */
import Anthropic from "@anthropic-ai/sdk";
import { param } from "@/lib/automatizaciones";

export interface LecturaFactura {
  clase: "factura" | "nota_credito" | "nota_debito" | "recibo" | "liquidacion" | "invoice_exterior" | "otro";
  letra: string;                 // A, B, C, E, M
  punto_venta: string;
  numero: string;
  fecha_emision: string;         // YYYY-MM-DD
  fecha_vencimiento: string;     // YYYY-MM-DD o ""
  cuit_emisor: string;           // solo dígitos
  razon_social_emisor: string;
  cuit_receptor: string;         // solo dígitos
  razon_social_receptor: string;
  neto_gravado: number;
  neto_no_gravado: number;
  exento: number;
  iva_21: number;
  iva_10_5: number;
  iva_27: number;
  iva_otros: number;
  percepcion_iva: number;
  percepcion_iibb: number;
  percepcion_otras: number;
  total: number;                 // siempre positivo
  moneda: string;
  tipo_cambio: number;
  cae: string;
  vencimiento_cae: string;
  concepto: string;
  periodo: string;               // "Diciembre" o ""
  comprobante_asociado: { clase: string; letra: string; punto_venta: string; numero: string } | null; // en una NC: la factura que anula
  confianza: number;             // 0-1
}

export class ClaudeNoDisponibleError extends Error {}

const SISTEMA = `Sos un experto en comprobantes argentinos (ARCA / ex AFIP). Leés una factura o nota (PDF o imagen) y devolvés SOLO un JSON válido, sin markdown ni texto extra.
Reglas:
- No inventes nada. Si un dato no se lee con claridad, devolvé "" (texto) o 0 (número) y bajá la confianza.
- Fechas en YYYY-MM-DD. CUIT solo con dígitos (11). Importes como número, sin símbolo ni separador de miles, siempre positivos (aunque sea una nota de crédito).
- "clase": factura | nota_credito | nota_debito | recibo | liquidacion | invoice_exterior | otro. "letra": A, B, C, E o M.
- "punto_venta" y "numero" tal como figuran (sin ceros de más ni de menos es indistinto: se normalizan después).
- "fecha_vencimiento": la fecha de vencimiento DE PAGO que figura en el comprobante. No confundas con el vencimiento del CAE.
- "concepto": el detalle del servicio o producto, resumido en una línea. "periodo": el mes en texto (ej. "Diciembre") si el detalle lo menciona, si no "".
- En una nota de crédito o débito, "comprobante_asociado" es la factura a la que hace referencia ("Comprobantes asociados" o el texto del detalle); si no menciona ninguna, null.
- "confianza" de 0 a 1: 1 si todos los datos clave (CUIT emisor, número, fecha, importes, CAE) se leen con certeza.
- "cuit_emisor" es quien EMITE el comprobante; "cuit_receptor" es el cliente al que se le factura.`;

const ESQUEMA = `{
  "clase": "factura", "letra": "C", "punto_venta": "00002", "numero": "00000024",
  "fecha_emision": "2026-12-22", "fecha_vencimiento": "2027-01-21",
  "cuit_emisor": "20123456789", "razon_social_emisor": "", "cuit_receptor": "30000000000", "razon_social_receptor": "",
  "neto_gravado": 0, "neto_no_gravado": 0, "exento": 0, "iva_21": 0, "iva_10_5": 0, "iva_27": 0, "iva_otros": 0,
  "percepcion_iva": 0, "percepcion_iibb": 0, "percepcion_otras": 0, "total": 0,
  "moneda": "ARS", "tipo_cambio": 1, "cae": "", "vencimiento_cae": "",
  "concepto": "", "periodo": "", "comprobante_asociado": null, "confianza": 0.95
}`;

const num = (v: any) => { const n = Number(String(v ?? 0).replace(/[^0-9.\-]/g, "")); return Number.isFinite(n) ? n : 0; };
const dig = (v: any) => String(v ?? "").replace(/\D/g, "");
const ceros = (v: any, n: number) => { const d = dig(v); return d ? d.replace(/^0+(?=\d)/, "").padStart(n, "0") : ""; };

/** Normaliza lo que devolvió el modelo a la estructura que usa el sistema */
export function normalizarLectura(p: any): LecturaFactura {
  const clases = ["factura", "nota_credito", "nota_debito", "recibo", "liquidacion", "invoice_exterior", "otro"];
  const clase = clases.includes(p?.clase) ? p.clase : "otro";
  const asoc = p?.comprobante_asociado && (p.comprobante_asociado.numero || p.comprobante_asociado.punto_venta)
    ? { clase: String(p.comprobante_asociado.clase || ""), letra: String(p.comprobante_asociado.letra || "").toUpperCase(), punto_venta: ceros(p.comprobante_asociado.punto_venta, 5), numero: ceros(p.comprobante_asociado.numero, 8) }
    : null;
  return {
    clase, letra: String(p?.letra || "").toUpperCase().slice(0, 1),
    punto_venta: ceros(p?.punto_venta, 5), numero: ceros(p?.numero, 8),
    fecha_emision: String(p?.fecha_emision || ""), fecha_vencimiento: String(p?.fecha_vencimiento || ""),
    cuit_emisor: dig(p?.cuit_emisor), razon_social_emisor: String(p?.razon_social_emisor || ""),
    cuit_receptor: dig(p?.cuit_receptor), razon_social_receptor: String(p?.razon_social_receptor || ""),
    neto_gravado: Math.abs(num(p?.neto_gravado)), neto_no_gravado: Math.abs(num(p?.neto_no_gravado)), exento: Math.abs(num(p?.exento)),
    iva_21: Math.abs(num(p?.iva_21)), iva_10_5: Math.abs(num(p?.iva_10_5)), iva_27: Math.abs(num(p?.iva_27)), iva_otros: Math.abs(num(p?.iva_otros)),
    percepcion_iva: Math.abs(num(p?.percepcion_iva)), percepcion_iibb: Math.abs(num(p?.percepcion_iibb)), percepcion_otras: Math.abs(num(p?.percepcion_otras)),
    total: Math.abs(num(p?.total)), moneda: String(p?.moneda || "ARS").toUpperCase(), tipo_cambio: num(p?.tipo_cambio) || 1,
    cae: dig(p?.cae), vencimiento_cae: String(p?.vencimiento_cae || ""),
    concepto: String(p?.concepto || "").slice(0, 300), periodo: String(p?.periodo || ""),
    comprobante_asociado: asoc,
    confianza: Math.min(1, Math.max(0, Number(p?.confianza) || 0)),
  };
}

export function extraerJson(texto: string): any {
  const limpio = texto.replace(/```json/gi, "").replace(/```/g, "");
  const a = limpio.indexOf("{"), b = limpio.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error(`El modelo no devolvió un JSON: ${texto.slice(0, 160)}`);
  return JSON.parse(limpio.slice(a, b + 1));
}

function cliente(): Anthropic {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new ClaudeNoDisponibleError("Falta la clave de la API de Claude (ANTHROPIC_API_KEY en .env.local).");
  return new Anthropic({ apiKey: key });
}

/** Chequeo liviano y sin costo: ¿la clave y el modelo configurados funcionan? */
export async function probarClaude(): Promise<{ ok: boolean; modelo: string; error?: string }> {
  const modelo = await param("claude_modelo_extraccion", "claude-sonnet-5-5");
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, modelo, error: "No hay clave cargada (ANTHROPIC_API_KEY en .env.local)." };
  try {
    await cliente().models.retrieve(modelo);
    return { ok: true, modelo };
  } catch (e: any) {
    const st = e?.status;
    const msg = st === 401 || st === 403 ? "La clave de la API de Claude no es válida." : st === 404 ? `El modelo "${modelo}" no existe: cambialo en Configuración → Google Drive.` : String(e?.message || e).slice(0, 160);
    return { ok: false, modelo, error: msg };
  }
}

export async function leerFactura(buffer: Buffer, mimeType: string): Promise<LecturaFactura> {
  const modelo = await param("claude_modelo_extraccion", "claude-sonnet-5-5");
  const data = buffer.toString("base64");
  const bloque: any = mimeType === "application/pdf"
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
    : { type: "image", source: { type: "base64", media_type: mimeType, data } };
  let msg;
  try {
    msg = await cliente().messages.create({
      model: modelo, max_tokens: 16000, system: SISTEMA,
      messages: [{ role: "user", content: [bloque, { type: "text", text: `Leé este comprobante y devolvé SOLO un JSON con esta estructura:\n${ESQUEMA}` }] }],
    });
  } catch (e: any) {
    if (e?.status === 401 || e?.status === 403) throw new ClaudeNoDisponibleError("La clave de la API de Claude no es válida: cargá una nueva en .env.local.");
    if (e?.status === 404) throw new ClaudeNoDisponibleError(`El modelo "${modelo}" no existe: cambialo en Configuración → Google Drive.`);
    throw e;
  }
  if ((msg as any).stop_reason === "refusal") throw new Error("El modelo se negó a leer este archivo.");
  const texto = (msg.content as any[]).find(b => b.type === "text")?.text || "";
  return normalizarLectura(extraerJson(texto));
}

// ───────────────────────────── Comprobantes de pago, OP y certificados ─────────────────────────────

export interface LecturaComprobante {
  tipo: "transferencia" | "orden_pago" | "certificado_retencion" | "otro";
  importe: number;
  fecha: string;               // YYYY-MM-DD
  cbu: string;                 // 22 dígitos si figura
  cuit_beneficiario: string;
  beneficiario: string;
  nro_op: string;              // en una OP o un certificado: el número de la orden de pago
  facturas: string[];          // números de factura que mencione (solo dígitos)
  confianza: number;
}

const SISTEMA_COMP = `Sos un asistente administrativo argentino. Leés un comprobante de pago bancario (transferencia), una orden de pago (OP) o un certificado de retención y devolvés SOLO un JSON válido, sin markdown.
- "tipo": transferencia | orden_pago | certificado_retencion | otro.
- "importe": el importe transferido (transferencia) o el NETO A ABONAR (orden de pago). Número sin símbolos, positivo.
- "fecha": fecha del pago en YYYY-MM-DD. "cbu": los 22 dígitos del CBU destino si figuran. "cuit_beneficiario": solo dígitos. "beneficiario": nombre del destinatario.
- "nro_op": número de la orden de pago (en una OP o en un certificado de retención, campo "O/P" o "Orden de Pago"), solo dígitos.
- "facturas": números de las facturas que mencione, solo dígitos (vacío si no hay).
- No inventes: lo que no se lea va "" o 0 y baja la "confianza" (0 a 1).`;

export async function leerComprobante(buffer: Buffer, mimeType: string): Promise<LecturaComprobante> {
  const modelo = await param("claude_modelo_extraccion", "claude-sonnet-5-5");
  const data = buffer.toString("base64");
  const bloque: any = mimeType === "application/pdf"
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
    : { type: "image", source: { type: "base64", media_type: mimeType, data } };
  let msg;
  try {
    msg = await cliente().messages.create({
      model: modelo, max_tokens: 8000, system: SISTEMA_COMP,
      messages: [{ role: "user", content: [bloque, { type: "text", text: `Devolvé SOLO este JSON:\n{"tipo":"transferencia","importe":0,"fecha":"2026-12-22","cbu":"","cuit_beneficiario":"","beneficiario":"","nro_op":"","facturas":[],"confianza":0.9}` }] }],
    });
  } catch (e: any) {
    if (e?.status === 401 || e?.status === 403) throw new ClaudeNoDisponibleError("La clave de la API de Claude no es válida: cargá una nueva en .env.local.");
    throw e;
  }
  const texto = (msg.content as any[]).find(b => b.type === "text")?.text || "";
  return normalizarComprobante(extraerJson(texto));
}

export function normalizarComprobante(p: any): LecturaComprobante {
  const tipos = ["transferencia", "orden_pago", "certificado_retencion", "otro"];
  return {
    tipo: tipos.includes(p?.tipo) ? p.tipo : "otro",
    importe: Math.abs(num(p?.importe)), fecha: String(p?.fecha || ""), cbu: dig(p?.cbu), cuit_beneficiario: dig(p?.cuit_beneficiario),
    beneficiario: String(p?.beneficiario || ""), nro_op: dig(p?.nro_op),
    facturas: (Array.isArray(p?.facturas) ? p.facturas : []).map((x: any) => dig(x)).filter(Boolean),
    confianza: Math.min(1, Math.max(0, Number(p?.confianza) || 0)),
  };
}
