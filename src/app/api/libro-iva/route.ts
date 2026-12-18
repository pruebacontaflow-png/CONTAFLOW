/**
 * GET /api/libro-iva?tipo=compras|ventas&anio=YYYY&mes=MM
 * Retorna facturas en formato Libro IVA con desglose por alícuota.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { calcularLibroIva } from "@/lib/libro-iva";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const tipo = searchParams.get("tipo") || "compras";
  const anio = searchParams.get("anio") || new Date().getFullYear().toString();
  const mes  = searchParams.get("mes")  || (new Date().getMonth() + 1).toString().padStart(2, "0");
  const mesPad = mes.padStart(2, "0");
  const periodo = `${anio}-${mesPad}`;

  const { facturas: rows, totales } = await calcularLibroIva(tipo === "ventas" ? "ventas" : "compras", periodo);

  return NextResponse.json({ periodo, tipo, facturas: rows, totales });
}
