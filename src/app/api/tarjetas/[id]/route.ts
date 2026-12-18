import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const { titular, numero_ultimos4, banco_emisor, limite_mensual, notas, activa } = await req.json();
  await db.run(
    `UPDATE tarjetas_corporativas SET titular=?, numero_ultimos4=?, banco_emisor=?, limite_mensual=?, banco=?, limite=?, notas=?, activa=? WHERE id=?`,
    [titular, numero_ultimos4 || "", banco_emisor || "", Number(limite_mensual) || 0, banco_emisor || "", Number(limite_mensual) || 0, notas || "", activa ? 1 : 0, params.id]
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  await db.run(`UPDATE tarjetas_corporativas SET activa=0 WHERE id=?`, [params.id]);
  return NextResponse.json({ ok: true });
}
