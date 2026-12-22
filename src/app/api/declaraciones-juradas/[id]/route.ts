import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { vincularPagoDDJJ } from "@/lib/impuestos-pagos";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  try {
    const { tipo, periodo, vep, monto, fecha_pago, estado, notas } = await req.json();
    await db.run(
      `UPDATE declaraciones_juradas SET tipo=?,periodo=?,vep=?,monto=?,fecha_pago=?,estado=?,notas=? WHERE id=?`,
      [tipo, periodo, vep || "", monto, fecha_pago || null, estado || "pendiente", notas || "", params.id]
    );
    const avisos = await vincularPagoDDJJ(Number(params.id));
    return NextResponse.json({ ok: true, avisos });
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  try {
    await db.run(`DELETE FROM declaraciones_juradas WHERE id=?`, [params.id]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
