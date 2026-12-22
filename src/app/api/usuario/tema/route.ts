/**
 * GET /api/usuario/tema — devuelve la apariencia elegida por el usuario logueado
 * PUT /api/usuario/tema — la guarda ({ tema: "claro" | "oscuro" | "auto" })
 * Cada usuario tiene la suya (columna usuarios.tema).
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { TEMAS, normalizarTema } from "@/lib/tema/tema";

export async function GET() {
  const session = await getServerSession(authOptions);
  const id = Number((session?.user as any)?.id);
  if (!session || !id) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const fila = await db.get(`SELECT tema FROM usuarios WHERE id = ?`, [id]);
  return NextResponse.json({ tema: normalizarTema(fila?.tema) });
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const id = Number((session?.user as any)?.id);
  if (!session || !id) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (!TEMAS.includes(body?.tema)) {
    return NextResponse.json({ error: "Tema inválido. Opciones: claro, oscuro, auto." }, { status: 400 });
  }
  await db.run(`UPDATE usuarios SET tema = ? WHERE id = ?`, [body.tema, id]);
  return NextResponse.json({ tema: body.tema });
}
