import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { SQL_SALDO_CALCULADO } from "@/lib/fondo-fijo-saldo";

export async function GET() {
  try {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const rows = await db.all(
      `SELECT c.*,
       (SELECT COUNT(*) FROM fondo_fijo_movimientos m WHERE m.caja_id = c.id) as total_movimientos,
       ${SQL_SALDO_CALCULADO} as saldo_calculado
       FROM fondo_fijo_cajas c
       WHERE c.activa=1
       ORDER BY c.nombre`
    );
    return NextResponse.json(rows);
  } catch (e) {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const { nombre, moneda, responsable } = await req.json();
    if (!nombre) return NextResponse.json({ error: 'Nombre requerido' }, { status: 400 });
    const r = await db.run(
      `INSERT INTO fondo_fijo_cajas (nombre,moneda,responsable,saldo_actual,activa) VALUES (?,?,?,0,1)`,
      [nombre, moneda||'ARS', responsable||'']
    );
    return NextResponse.json({ id: String(r.lastInsertRowid) }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
