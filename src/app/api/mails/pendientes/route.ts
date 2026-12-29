/**
 * GET /api/mails/pendientes — lo único que lee n8n.
 * Encabezado x-api-key = MAILS_API_KEY (en .env.local, no se escribe en ningún archivo versionado).
 * Devuelve los mails listos para crear el borrador o enviar desde rocio@itclickmedia.com.
 */
import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";

export async function GET(req: NextRequest) {
  const clave = process.env.MAILS_API_KEY;
  if (!clave || req.headers.get("x-api-key") !== clave) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const rows = await db.all(
    `SELECT id, tipo, destinatario, cc, asunto, cuerpo_html, adjuntos, modo FROM mails_a_enviar WHERE estado='pendiente' ORDER BY id LIMIT 50`);
  return NextResponse.json(rows.map(r => ({ ...r, adjuntos: (() => { try { return JSON.parse(String(r.adjuntos || "[]")); } catch { return []; } })() })));
}
