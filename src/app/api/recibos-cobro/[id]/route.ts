import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { anularRecibo, ErrorCobro } from "@/lib/cobros";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const recibo = await db.get(
    `SELECT rc.*, c.razon_social as cliente_nombre, c.cuit as cliente_cuit
     FROM recibos_cobro rc JOIN clientes c ON c.id = rc.cliente_id WHERE rc.id=?`,
    [Number(params.id)]
  );
  if (!recibo) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const items = await db.all(
    `SELECT ri.*, fe.numero as factura_numero, fe.tipo_comprobante, fe.fecha_emision,
            fe.importe_total as factura_total, fe.concepto as factura_concepto
     FROM recibos_cobro_items ri
     JOIN facturas_emitidas fe ON fe.id = ri.factura_id
     WHERE ri.recibo_id=?`,
    [Number(params.id)]
  );

  return NextResponse.json({ ...recibo, items });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  try {
    await anularRecibo(Number(params.id), (session.user as any).username || session.user?.name || "");
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ErrorCobro) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
