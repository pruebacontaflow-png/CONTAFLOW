/** GET /api/asistente/cambios — últimos cambios pedidos al asistente, con quién los resolvió */
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { listarCambios } from "@/lib/asistente/cambios";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  return NextResponse.json(await listarCambios());
}
