/**
 * GET /api/resultados/linea?anio=2026 — budget de la línea Time Out por rubro, con el real de la planilla de gestión
 * y el real de las facturas: emitidas de la línea TIME OUT y recibidas de las áreas Comercial y Editorial (neto).
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

const NETO = `(CASE WHEN tipo_comprobante LIKE 'Nota de Cr%' THEN -1 ELSE 1 END) * ABS(COALESCE(NULLIF(importe_neto,0), importe_total))`;

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const anio = Number(new URL(req.url).searchParams.get("anio")) || new Date().getFullYear();

  const rubros = await db.all(
    `SELECT tipo, grupo, rubro, mes, presupuesto, real_planilla FROM presupuesto_linea
     WHERE linea_negocio='TIME OUT' AND anio=? ORDER BY orden, mes`, [anio]);
  const ingresos = await db.all(
    `SELECT CAST(substr(fecha_emision,6,2) AS INTEGER) AS mes, SUM(${NETO}) AS importe FROM facturas_emitidas
     WHERE linea_negocio='TIME OUT' AND estado<>'anulada' AND substr(fecha_emision,1,4)=? GROUP BY mes`, [String(anio)]);
  const egresos = await db.all(
    `SELECT CAST(substr(fecha_emision,6,2) AS INTEGER) AS mes, SUM(${NETO}) AS importe FROM facturas_recibidas
     WHERE area IN ('Comercial','Editorial') AND estado NOT IN ('anulada','anulada_nc','rechazada') AND substr(fecha_emision,1,4)=? GROUP BY mes`, [String(anio)]);

  const porMes = (filas: any[]) => {
    const a = Array(12).fill(0);
    for (const f of filas) a[Number(f.mes) - 1] = Math.round(Number(f.importe) * 100) / 100;
    return a;
  };
  return NextResponse.json({ anio, rubros, real: { ingreso: porMes(ingresos), egreso: porMes(egresos) } });
}
