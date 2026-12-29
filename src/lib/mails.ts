/**
 * Bandeja "Mails a enviar". ContaFlow decide y escribe el texto de cada mail; n8n solo lo lee por la API
 * (GET /api/mails/pendientes) y crea el borrador o lo envía desde rocio@itclickmedia.com.
 * Los textos replican los mails que Ro ya mandó, con su firma (nunca la de Time Out).
 */
import db from "@/lib/db";
import type { ClaveAuto } from "@/lib/automatizaciones";
import { modoDe } from "@/lib/automatizaciones";

export type TipoMail = "aviso_pago" | "solicitud_factura" | "reclamo" | "retenciones_sole" | "respuesta_colaborador";
export const TIPOS_MAIL: Record<TipoMail, { nombre: string; automatizacion: ClaveAuto }> = {
  aviso_pago: { nombre: "Aviso de pago", automatizacion: "drive_comprobantes" },
  solicitud_factura: { nombre: "Solicitud de factura", automatizacion: "mail_solicitud_factura" },
  reclamo: { nombre: "Reclamo", automatizacion: "mail_reclamos" },
  retenciones_sole: { nombre: "Retenciones a Sole", automatizacion: "mail_retenciones_sole" },
  respuesta_colaborador: { nombre: "Respuesta a colaborador", automatizacion: "colaborador_sofi" },
};

export const ESTADOS_MAIL = ["pendiente", "borrador_creado", "enviado", "error", "falta_email", "descartado"] as const;

export const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Estilos del mail de Ro (los de sus mails de solicitud y de respuesta a colaboradores)
const ESTILO = "font-family: Aptos, Calibri, Helvetica, sans-serif; font-size: 12pt; color: #000000;";
const ESTILO_GRIS = "font-family: Aptos, Calibri, Helvetica, sans-serif; font-size: 12pt; color: #666666;";
export const linea = (html: string) => `<div style="${ESTILO}">${html}</div>`;
export const salto = () => linea("<br>");
export const rojo = (t: string) => `<span style="background-color: red;"><b>${esc(t)}</b></span>`;
export const amarillo = (t: string) => `<span style="background-color: yellow;">${esc(t)}</span>`;
export const firmaDiv = () => `<div style="${ESTILO_GRIS}">Rocio Spina</div><div style="${ESTILO_GRIS}"><i>Asistente de Administración</i></div>`;
/** Firma de los avisos de pago y de los mails a Sole (misma que ya usa n8n) */
export const firmaP = () => `<p>Rocio Spina<br>Asistente de Administración</p>`;

export interface NuevoMail {
  tipo: TipoMail; asunto: string; cuerpo_html: string;
  destinatario?: string; cc?: string; adjuntos?: string[];
  clave_unica?: string; referencia_tipo?: string; referencia_id?: number | null; proveedor_id?: number | null;
  modo?: "borrador" | "envio"; creado_por?: string;
  /** El borrador de n8n puede quedar sin destinatario (Ro lo completa en Gmail), como el flujo de retenciones a Sole */
  permitirSinDestinatario?: boolean;
}

/** Deja el mail en la bandeja. Si ya existe uno con la misma clave_unica, no lo duplica. */
export async function encolarMail(m: NuevoMail): Promise<{ id: number; creado: boolean; estado: string }> {
  if (m.clave_unica) {
    const ya = await db.get(`SELECT id, estado FROM mails_a_enviar WHERE clave_unica=?`, [m.clave_unica]);
    if (ya) return { id: Number(ya.id), creado: false, estado: String(ya.estado) };
  }
  const modo = m.modo || await modoDe(TIPOS_MAIL[m.tipo].automatizacion);
  const dest = (m.destinatario || "").trim();
  const valido = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+(\s*[,;]\s*[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+)*$/.test(dest);
  const sinDestOk = !!m.permitirSinDestinatario && !dest && modo === "borrador";
  const estado = valido || sinDestOk ? "pendiente" : "falta_email";
  const detalle = valido || sinDestOk ? "" : dest ? `El email del maestro no es válido: "${dest}"` : "El proveedor no tiene email en el maestro";
  const r = await db.run(
    `INSERT INTO mails_a_enviar (tipo, clave_unica, destinatario, cc, asunto, cuerpo_html, adjuntos, modo, estado, detalle, referencia_tipo, referencia_id, proveedor_id, creado_por)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [m.tipo, m.clave_unica || "", valido ? dest : "", m.cc || "", m.asunto, m.cuerpo_html, JSON.stringify(m.adjuntos || []), modo, estado, detalle,
     m.referencia_tipo || "", m.referencia_id ?? null, m.proveedor_id ?? null, m.creado_por || "automático"]
  );
  return { id: Number(r.lastInsertRowid), creado: true, estado };
}

/** Aviso de pago: sin importes (salvo el saldo de un pago parcial), ni números de OP ni de retención */
export function htmlAvisoPago(o: { hora: number; facturas: string[]; parcial?: boolean; saldo?: string; conRetencion?: boolean }): { asunto: string; html: string } {
  const lista = o.facturas.length <= 1 ? o.facturas.join("") : o.facturas.slice(0, -1).join(", ") + " y " + o.facturas[o.facturas.length - 1];
  const saludo = o.hora < 13 ? "Hola, buenos días." : "Hola, buenas tardes.";
  const l = o.parcial
    ? `Informamos que en el día de la fecha hemos realizado un pago parcial de la FC Nro ${esc(lista)}${o.saldo ? `, quedando un saldo pendiente de ${esc(o.saldo)}` : ""}.`
    : `Informamos que en el día de la fecha hemos realizado el pago de ${o.facturas.length > 1 ? "las" : "la"} FC Nro ${esc(lista)}.`;
  const adj = o.conRetencion ? "Adjuntamos comprobante bancario y retención." : "Adjuntamos comprobante bancario.";
  return { asunto: "Aviso de Pago", html: `<p>${saludo}</p><p>${l}</p><p>${adj}</p><p>Cualquier duda o inquietud, a disposición</p><p>Saludos,</p>${firmaP()}` };
}
