import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { crearNota, aprobarNota, anularNota } from "@/lib/notas-internas";
import { usuarioDe } from "@/lib/ordenes-pago";

/** POST {accion:'crear', clase:'ndi'|'nci', ...} | {accion:'aprobar', id} | {accion:'anular', id, motivo}. Solo admin. */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  try {
    const body = await req.json();
    const usuario = usuarioDe(session);
    const r = body.accion === "aprobar" ? await aprobarNota(Number(body.id), usuario)
      : body.accion === "anular" ? await anularNota(Number(body.id), String(body.motivo || ""), usuario)
      : await crearNota(body, usuario);
    return r.ok ? NextResponse.json(r, { status: body.accion ? 200 : 201 }) : NextResponse.json({ error: r.error }, { status: r.status });
  } catch (e) {
    console.error("nota interna:", e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
