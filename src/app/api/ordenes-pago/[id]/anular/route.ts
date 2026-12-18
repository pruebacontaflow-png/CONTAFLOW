import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { anularOP, puedeEditarOP, usuarioDe } from "@/lib/ordenes-pago";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!(await puedeEditarOP(session))) return NextResponse.json({ error: "No tenés permiso para anular órdenes de pago" }, { status: 403 });
  try {
    const { motivo } = await req.json();
    const r = await anularOP(Number(params.id), String(motivo || ""), usuarioDe(session));
    return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: r.status });
  } catch (e) {
    console.error("anular OP:", e);
    return NextResponse.json({ error: "Error interno al anular la orden" }, { status: 500 });
  }
}
