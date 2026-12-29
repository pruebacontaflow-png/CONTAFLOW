/**
 * POST /api/mails/{id}/estado — n8n avisa qué hizo con el mail.
 * Body: { estado: "borrador_creado" | "enviado" | "error", detalle?: string }  ·  x-api-key = MAILS_API_KEY
 */
import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const clave = process.env.MAILS_API_KEY;
  if (!clave || req.headers.get("x-api-key") !== clave) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { estado, detalle } = await req.json().catch(() => ({}));
  if (!["borrador_creado", "enviado", "error"].includes(estado)) return NextResponse.json({ error: "estado inválido" }, { status: 400 });
  const m = await db.get(`SELECT id FROM mails_a_enviar WHERE id=?`, [params.id]);
  if (!m) return NextResponse.json({ error: "No existe ese mail" }, { status: 404 });
  await db.run(`UPDATE mails_a_enviar SET estado=?, detalle=?, actualizado_en=datetime('now','localtime') WHERE id=?`, [estado, String(detalle || "").slice(0, 500), params.id]);
  return NextResponse.json({ ok: true });
}
