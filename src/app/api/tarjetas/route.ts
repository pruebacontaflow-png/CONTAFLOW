import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const tarjetas = await db.all(`
    SELECT tc.*,
           COUNT(tg.id) as cant_gastos,
           COALESCE(SUM(CASE WHEN strftime('%Y-%m', tg.fecha) = strftime('%Y-%m', 'now') THEN tg.importe ELSE 0 END), 0) as gasto_mes_actual
    FROM tarjetas_corporativas tc
    LEFT JOIN tarjetas_gastos tg ON tg.tarjeta_id = tc.id
    WHERE tc.activa = 1
    GROUP BY tc.id
    ORDER BY tc.titular
  `);
  return NextResponse.json(tarjetas);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const { titular, numero_ultimos4, banco_emisor, limite_mensual, notas } = await req.json();
  if (!titular) return NextResponse.json({ error: "Titular es obligatorio" }, { status: 400 });
  const r = await db.run(
    `INSERT INTO tarjetas_corporativas (titular, numero_ultimos4, banco_emisor, limite_mensual, notas)
     VALUES (?,?,?,?,?)`,
    [titular, numero_ultimos4 || "", banco_emisor || "", Number(limite_mensual) || 0, notas || ""]
  );
  return NextResponse.json({ id: String(r.lastInsertRowid) }, { status: 201 });
}
