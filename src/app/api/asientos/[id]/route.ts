import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { reversarAsiento } from "@/lib/asientos-reverso";

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const asiento = await db.get(`SELECT * FROM asientos WHERE id=?`, [params.id]);
  if (!asiento) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const lineas = await db.all(
    `SELECT al.*, pc.codigo, pc.nombre as cuenta_nombre
     FROM asientos_lineas al
     JOIN plan_cuentas pc ON pc.id = al.cuenta_id
     WHERE al.asiento_id=? ORDER BY al.id`,
    [params.id]
  );
  return NextResponse.json({ ...asiento, lineas });
}

// "Eliminar" un asiento manual = anularlo con un reverso (queda el rastro de ambos)
export async function DELETE(_: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const asiento = await db.get(`SELECT tipo, reversa_de, reversado_por FROM asientos WHERE id=?`, [params.id]);
  if (!asiento) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  if (asiento.tipo !== "manual") {
    return NextResponse.json({ error: "Solo se pueden anular asientos manuales. Los automáticos se corrigen desde su comprobante." }, { status: 400 });
  }
  if (asiento.reversado_por) return NextResponse.json({ error: "El asiento ya está anulado" }, { status: 400 });
  const r = await reversarAsiento(Number(params.id), { motivo: "Asiento manual anulado", usuario: (session.user as any).username || session.user?.name || "" });
  if (!r.id) return NextResponse.json({ error: r.motivo }, { status: 400 });
  return NextResponse.json({ ok: true, reverso_id: r.id });
}
