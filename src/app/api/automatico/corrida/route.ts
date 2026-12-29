import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

/** GET /api/automatico/corrida?id=N — el detalle archivo por archivo de una corrida */
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const r = await db.get(`SELECT * FROM corridas_automaticas WHERE id=?`, [req.nextUrl.searchParams.get("id")]);
  if (!r) return NextResponse.json({ error: "No existe" }, { status: 404 });
  let detalle: unknown[] = [];
  try { detalle = JSON.parse(String(r.detalle || "[]")); } catch {}
  return NextResponse.json({ ...r, detalle });
}
