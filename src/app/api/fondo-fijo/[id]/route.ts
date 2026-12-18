import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  try {
    const mov: any = await db.get(`SELECT op_id FROM fondo_fijo_movimientos WHERE id=?`, [params.id]);
    if (mov?.op_id) return NextResponse.json({ error: "Este movimiento es el pago de una orden: se corrige editando o anulando la orden" }, { status: 409 });
    await db.run(`DELETE FROM fondo_fijo_movimientos WHERE id=?`, [params.id]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
