import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { puedeEditarOP } from "@/lib/ordenes-pago";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (!["admin", "contador"].includes((session.user as any).role) && !(await puedeEditarOP(session)))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  // LEFT JOIN: las OP de rendiciones no tienen proveedor
  const orden = await db.get(
    `SELECT op.*, COALESCE(p.razon_social, op.nombre_en_banco) AS razon_social, p.cuit, cj.nombre AS caja_nombre
     FROM ordenes_pago op
     LEFT JOIN proveedores p ON p.id = op.proveedor_id
     LEFT JOIN fondo_fijo_cajas cj ON cj.id = op.caja_id
     WHERE op.id = ?`,
    [params.id]
  );
  if (!orden) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const items = await db.all(
    `SELECT opi.id, opi.orden_pago_id, opi.factura_id,
            CASE WHEN opi.importe=0 THEN fr.importe_total ELSE opi.importe END AS importe, fr.tipo_comprobante, fr.numero, fr.fecha_emision, fr.importe_total, fr.concepto
     FROM ordenes_pago_items opi
     JOIN facturas_recibidas fr ON fr.id = opi.factura_id
     WHERE opi.orden_pago_id = ?`,
    [params.id]
  );
  // Las retenciones anuladas solo se muestran en una orden anulada
  const retenciones = await db.all(
    `SELECT * FROM retenciones_aplicadas WHERE orden_pago_id = ? AND (COALESCE(anulada,0)=0 OR ?='anulada')`,
    [params.id, orden.estado]
  );
  return NextResponse.json({ ...orden, items, retenciones });
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  // El estado y los importes se cambian por pagar / editar / anular (que corrigen asientos); acá solo datos sueltos
  const { observaciones, comprobante_path } = await req.json();
  await db.run(
    `UPDATE ordenes_pago SET observaciones=COALESCE(?,observaciones), comprobante_path=COALESCE(?,comprobante_path) WHERE id=?`,
    [observaciones ?? null, comprobante_path ?? null, params.id]
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const orden = await db.get(`SELECT estado FROM ordenes_pago WHERE id=?`, [params.id]);
  if (!orden) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  if (orden.estado !== "borrador") {
    return NextResponse.json({ error: "Solo se puede eliminar un borrador. Una orden emitida o pagada se anula." }, { status: 400 });
  }
  await db.run(`DELETE FROM retenciones_aplicadas WHERE orden_pago_id=?`, [params.id]);
  await db.run(`DELETE FROM ordenes_pago_items WHERE orden_pago_id=?`, [params.id]);
  await db.run(`DELETE FROM ordenes_pago WHERE id=?`, [params.id]);
  return NextResponse.json({ ok: true });
}
