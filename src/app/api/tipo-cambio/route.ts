/**
 * GET  /api/tipo-cambio?fecha=YYYY-MM-DD&moneda=USD — tipo de cambio de la fecha (o más reciente)
 * POST /api/tipo-cambio — carga manual del tipo de cambio
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const fecha  = searchParams.get("fecha")  || new Date().toISOString().slice(0, 10);
  const moneda = searchParams.get("moneda") || "USD";
  const all    = searchParams.get("all");

  if (all) {
    return NextResponse.json(
      await db.all(`SELECT * FROM tipo_cambio WHERE moneda=? ORDER BY fecha DESC LIMIT 90`, [moneda])
    );
  }

  // Buscar el tipo de cambio de la fecha o el más reciente anterior
  const tc = await db.get(
    `SELECT * FROM tipo_cambio WHERE moneda=? AND fecha<=? ORDER BY fecha DESC LIMIT 1`,
    [moneda, fecha]
  );
  return NextResponse.json(tc || null);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const { fecha, moneda, compra, venta } = await req.json();
  if (!fecha || !compra || !venta) {
    return NextResponse.json({ error: "Faltan fecha, compra o venta" }, { status: 400 });
  }

  const username = (session.user as any).username || (session.user as any).name || "";

  await db.run(
    `INSERT INTO tipo_cambio (fecha, moneda, compra, venta, fuente, creado_por)
     VALUES (?,?,?,?,'manual',?)
     ON CONFLICT(fecha) DO UPDATE SET compra=excluded.compra, venta=excluded.venta, fuente='manual', creado_por=excluded.creado_por`,
    [fecha, moneda || "USD", Number(compra), Number(venta), username]
  );

  return NextResponse.json({ ok: true });
}
