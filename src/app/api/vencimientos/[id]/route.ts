import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { validarConcepto } from "@/lib/vencimientos-concepto";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const { descripcion, fecha_vencimiento, importe, estado, concepto, proveedor_id } = await req.json();
    // Sin concepto en el pedido (por ejemplo "marcar como pagado") se conserva el que ya tenía
    const actual: any = await db.get(`SELECT concepto, proveedor_id FROM vencimientos_fiscales WHERE id=?`, [params.id]);
    if (!actual) return NextResponse.json({ error: 'No existe' }, { status: 404 });
    const c = await validarConcepto(concepto === undefined ? actual.concepto : concepto, concepto === undefined ? actual.proveedor_id : proveedor_id);
    if (c.error) return NextResponse.json({ error: c.error }, { status: 400 });
    await db.run(
      `UPDATE vencimientos_fiscales SET descripcion=?, fecha_vencimiento=?, importe=?, estado=?, concepto=?, proveedor_id=? WHERE id=?`,
      [descripcion, fecha_vencimiento, importe||0, estado, c.concepto, c.proveedor_id, params.id]
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    await db.run(`DELETE FROM vencimientos_fiscales WHERE id=?`, [params.id]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
