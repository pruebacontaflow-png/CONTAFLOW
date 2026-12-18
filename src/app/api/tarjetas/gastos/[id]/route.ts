import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = await req.json();
  const { fecha, descripcion, importe, categoria, comprobante_path, sin_comprobante, factura_id, proveedor_id } = body;
  if (!descripcion || !importe) return NextResponse.json({ error: "descripcion e importe son obligatorios" }, { status: 400 });
  await db.run(
    `UPDATE tarjetas_gastos SET fecha=COALESCE(?, fecha), mes=COALESCE(?, mes), descripcion=?, importe=?, categoria=?, comprobante_path=?, sin_comprobante=?, factura_id=?, proveedor_id=? WHERE id=?`,
    [fecha || null, fecha ? String(fecha).slice(0, 7) : null, descripcion, Number(importe), categoria || "", comprobante_path || "", sin_comprobante ? 1 : 0, factura_id || null, proveedor_id || null, params.id]
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  await db.run(`DELETE FROM tarjetas_gastos WHERE id=?`, [params.id]);
  return NextResponse.json({ ok: true });
}
