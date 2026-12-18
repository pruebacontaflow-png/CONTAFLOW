/** POST /api/asistente/cambios/:id — {accion:"confirmar"|"descartar"}. Único camino que graba un cambio del asistente. */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ErrorCambio, resolver } from "@/lib/asistente/cambios";
import { usuarioDe } from "@/lib/ordenes-pago";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "Solo un administrador puede confirmar cambios" }, { status: 403 });
  const { accion } = await req.json().catch(() => ({} as any));
  if (accion !== "confirmar" && accion !== "descartar") return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
  try {
    return NextResponse.json(await resolver(Number(params.id), accion, usuarioDe(session)));
  } catch (e) {
    if (e instanceof ErrorCambio) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("[asistente] confirmar", (e as Error).message);
    return NextResponse.json({ error: "No se pudo grabar el cambio" }, { status: 500 });
  }
}
