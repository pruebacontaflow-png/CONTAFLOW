/** POST: "Buscar comprobantes ahora" — busca en Drive → Comprobantes → mes los comprobantes de las OP de este lote ejecutado. */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { correrComprobantesDrive, estadoComprobantesLote } from "@/lib/comprobantes-pago";

export const maxDuration = 300;

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const u = session.user as any;
  const userRow: any = u.id ? await db.get("SELECT permisos FROM usuarios WHERE id=?", [u.id]) : null;
  let permisos: string[] = [];
  try { permisos = JSON.parse(userRow?.permisos || "[]"); } catch { permisos = []; }
  if (u.role !== "admin" && !permisos.includes("aprobar_lotes") && !permisos.includes("armar_lotes"))
    return NextResponse.json({ error: "Tu usuario es de solo lectura" }, { status: 403 });

  const lote: any = await db.get(`SELECT id, estado FROM lotes_pago WHERE id=?`, [params.id]);
  if (!lote) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  if (lote.estado !== "ejecutado") return NextResponse.json({ error: "Los comprobantes se buscan cuando el lote está ejecutado" }, { status: 400 });

  const r = await correrComprobantesDrive({ disparo: "manual (lote)", usuario: u.email || u.name || "usuario", forzar: true, loteId: Number(params.id) });
  return NextResponse.json({ ok: r.ok, resumen: r.resumen, detalle: r.detalle, comprobantes: await estadoComprobantesLote(Number(params.id)) });
}
