import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { borrarExtracto } from "@/lib/extractos-borrar";

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin","contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const extracto = await db.get(
    `SELECT eb.*, cb.banco, cb.tipo as tipo_cuenta, cb.moneda
     FROM extractos_bancarios eb
     JOIN cuentas_bancarias cb ON cb.id=eb.cuenta_bancaria_id
     WHERE eb.id=?`,
    [params.id]
  );
  if (!extracto) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const lineas = await db.all(
    `SELECT el.*, pc.codigo as cuenta_codigo, pc.nombre as cuenta_nombre,
            (SELECT id FROM recibos_cobro WHERE linea_extracto_id=el.id AND COALESCE(anulado,0)=0 LIMIT 1) AS recibo_id,
            (SELECT numero FROM recibos_cobro WHERE linea_extracto_id=el.id AND COALESCE(anulado,0)=0 LIMIT 1) AS recibo_numero,
            CASE WHEN el.referencia_tipo='orden_pago' THEN (SELECT numero FROM ordenes_pago WHERE id=el.referencia_id)
                 WHEN el.referencia_tipo='recibo_cobro' THEN (SELECT numero FROM recibos_cobro WHERE id=el.referencia_id)
                 WHEN el.referencia_tipo='factura_emitida' THEN (SELECT tipo_comprobante || ' ' || punto_venta || '-' || numero FROM facturas_emitidas WHERE id=el.referencia_id) END AS ref_numero,
            CASE WHEN el.asiento_id IS NOT NULL THEN 1
                 WHEN EXISTS(SELECT 1 FROM recibos_cobro r JOIN asientos a ON a.referencia_tipo='recibo_cobro' AND a.referencia_id=r.id AND a.reversa_de IS NULL AND a.reversado_por IS NULL WHERE r.linea_extracto_id=el.id AND COALESCE(r.anulado,0)=0) THEN 1
                 WHEN el.referencia_tipo='orden_pago' THEN EXISTS(SELECT 1 FROM asientos a WHERE a.referencia_tipo='orden_pago' AND a.referencia_id=el.referencia_id AND a.reversa_de IS NULL AND a.reversado_por IS NULL)
                 WHEN el.referencia_tipo='recibo_cobro' THEN EXISTS(SELECT 1 FROM asientos a WHERE a.referencia_tipo='recibo_cobro' AND a.referencia_id=el.referencia_id AND a.reversa_de IS NULL AND a.reversado_por IS NULL)
                 WHEN el.referencia_tipo='factura_emitida' THEN EXISTS(SELECT 1 FROM asientos a WHERE a.referencia_tipo='factura_emitida' AND a.tipo='cobro' AND a.referencia_id=el.referencia_id AND a.reversa_de IS NULL AND a.reversado_por IS NULL)
                 ELSE 0 END AS tiene_asiento
     FROM extractos_lineas el
     LEFT JOIN plan_cuentas pc ON pc.id = el.cuenta_contable_id
     WHERE el.extracto_id=? ORDER BY el.fecha, el.id`,
    [params.id]
  );
  return NextResponse.json({ ...extracto, lineas });
}

export async function DELETE(_: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const r = await borrarExtracto(Number(params.id));
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
  return NextResponse.json({ ok: true });
}
