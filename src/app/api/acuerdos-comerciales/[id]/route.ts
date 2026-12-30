import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  try {
    const { cliente_id, descripcion, tipo, fecha_inicio, fecha_fin, importe_mensual, importe_total_acuerdo, moneda, comision_pct, responsable, estado, notas } = await req.json();
    const previo: any = await db.get(`SELECT fecha_inicio_iso, fecha_fin_iso, importe_total_acuerdo FROM acuerdos_comerciales WHERE id=?`, [params.id]);
    // Las fechas ISO (las que usan Clientes comerciales y el Dashboard) siguen a las del formulario cuando son fechas válidas
    const iso = (v: any, previoIso: any) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : String(previoIso ?? ""));
    await db.run(
      `UPDATE acuerdos_comerciales SET cliente_id=?,descripcion=?,tipo=?,fecha_inicio=?,fecha_fin=?,importe_mensual=?,importe_total_acuerdo=?,fecha_inicio_iso=?,fecha_fin_iso=?,moneda=?,comision_pct=?,responsable=?,estado=?,notas=? WHERE id=?`,
      [cliente_id || null, descripcion, tipo || "servicio", fecha_inicio || null, fecha_fin || null, parseFloat(importe_mensual) || 0, importe_total_acuerdo === undefined ? Number(previo?.importe_total_acuerdo || 0) : parseFloat(importe_total_acuerdo) || 0, iso(fecha_inicio, previo?.fecha_inicio_iso), iso(fecha_fin, previo?.fecha_fin_iso), moneda || "ARS", parseFloat(comision_pct) || 0, responsable || "", estado || "activo", notas || "", params.id]
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  try {
    await db.run(`DELETE FROM acuerdos_comerciales WHERE id=?`, [params.id]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
