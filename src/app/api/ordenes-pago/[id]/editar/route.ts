import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { editarOP, puedeEditarOP, usuarioDe } from "@/lib/ordenes-pago";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!(await puedeEditarOP(session))) return NextResponse.json({ error: "No tenés permiso para editar órdenes de pago" }, { status: 403 });
  try {
    const r = await editarOP(Number(params.id), await req.json(), usuarioDe(session));
    return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: r.status });
  } catch (e) {
    console.error("editar OP:", e);
    return NextResponse.json({ error: "Error interno al editar la orden" }, { status: 500 });
  }
}
