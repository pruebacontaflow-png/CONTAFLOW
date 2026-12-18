/**
 * PUT /api/liquidacion-impuestos/jurisdiccion
 *   { ids: number[], jurisdiccion: "CABA"|"BA"|"" }                         → asigna esas facturas emitidas
 *   { periodo: "AAAA-MM", jurisdiccion: "CABA"|"BA", solo_sin_asignar: true } → asigna las del período que no tienen jurisdicción
 * Solo admin. La jurisdicción de cada venta es un dato que decide la persona; el sistema no la deduce.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { validarPeriodo } from "@/lib/liquidacion-impuestos";

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const { ids, periodo, jurisdiccion, solo_sin_asignar } = await req.json();
  if (!["CABA", "BA", ""].includes(jurisdiccion)) return NextResponse.json({ error: "Jurisdicción inválida" }, { status: 400 });

  if (Array.isArray(ids) && ids.length > 0) {
    const nums = ids.map(Number).filter(Number.isInteger);
    const r = await db.run(`UPDATE facturas_emitidas SET jurisdiccion=? WHERE id IN (${nums.map(() => "?").join(",")})`, [jurisdiccion, ...nums]);
    return NextResponse.json({ actualizadas: Number(r.rowsAffected) });
  }
  const p = validarPeriodo(periodo);
  if (!p || !jurisdiccion) return NextResponse.json({ error: "Indicá ids, o período y jurisdicción" }, { status: 400 });
  const r = await db.run(
    `UPDATE facturas_emitidas SET jurisdiccion=?
     WHERE COALESCE(NULLIF(periodo_contable,''), strftime('%Y-%m', fecha_emision)) = ?
       AND estado NOT IN ('rechazada','anulada') ${solo_sin_asignar ? "AND COALESCE(jurisdiccion,'') = ''" : ""}`,
    [jurisdiccion, p]
  );
  return NextResponse.json({ actualizadas: Number(r.rowsAffected) });
}
