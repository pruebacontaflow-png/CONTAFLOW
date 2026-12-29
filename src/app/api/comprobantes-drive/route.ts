/**
 * Comprobantes de pago del Drive que no se pudieron vincular solos (sección de la Bandeja).
 * GET                        → lista los sin vincular (con el motivo)
 * GET ?candidatas=<id>       → órdenes de pago candidatas para ese comprobante
 * PUT { id, accion: "vincular", op_id } | { id, accion: "descartar", motivo }
 * Nunca se marca pagada una factura desde acá: solo se adjunta el comprobante a una OP elegida por una persona.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { opsCandidatas, vincularManual } from "@/lib/comprobantes-pago";
import { audit } from "@/lib/audit";

async function admin() {
  const s = await getServerSession(authOptions);
  return s && (s.user as any).role === "admin" ? s : null;
}

export async function GET(req: NextRequest) {
  if (!(await admin())) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const cand = req.nextUrl.searchParams.get("candidatas");
  if (cand) return NextResponse.json(await opsCandidatas(Number(cand)));
  const rows = await db.all(
    `SELECT c.id, c.nombre_original, c.carpeta_mes, c.tipo, c.estado, c.motivo, c.monto, c.fecha, c.cbu, c.procesado_en, p.razon_social AS proveedor
     FROM comprobantes_pago_drive c LEFT JOIN proveedores p ON p.id=c.proveedor_id
     WHERE c.estado='sin_vincular' ORDER BY c.tipo='comprobante' DESC, c.id DESC LIMIT 200`);
  return NextResponse.json(rows);
}

export async function PUT(req: NextRequest) {
  const s = await admin();
  if (!s) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const quien = (s.user as any).name || "";
  const { id, accion, op_id, motivo } = await req.json();
  if (accion === "vincular") {
    const r = await vincularManual(Number(id), Number(op_id), quien);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
    await audit(quien, "VINCULAR_COMPROBANTE_PAGO", "comprobante_pago_drive", Number(id), null, { op_id: Number(op_id) });
    return NextResponse.json(r);
  }
  if (accion === "descartar") {
    if (!String(motivo || "").trim()) return NextResponse.json({ error: "El motivo es obligatorio" }, { status: 400 });
    await db.run(`UPDATE comprobantes_pago_drive SET estado='descartado', motivo=?, resuelto_por=? WHERE id=? AND estado='sin_vincular'`, [String(motivo).trim(), quien, id]);
    await audit(quien, "DESCARTAR_COMPROBANTE_PAGO", "comprobante_pago_drive", Number(id), null, { motivo });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
}
