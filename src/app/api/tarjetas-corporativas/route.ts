import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  try {
    return NextResponse.json(await db.all(`SELECT tc.*, COALESCE(NULLIF(tc.banco, ''), tc.banco_emisor) AS banco,
      CASE WHEN COALESCE(tc.limite, 0) > 0 THEN tc.limite ELSE COALESCE(tc.limite_mensual, 0) END AS limite
      FROM tarjetas_corporativas tc ORDER BY 3, tc.numero_ultimos4`));
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  try {
    const { banco, numero_ultimos4, titular, limite, moneda } = await req.json();
    if (!banco || !numero_ultimos4 || !titular) return NextResponse.json({ error: "Faltan campos requeridos" }, { status: 400 });
    const result = await db.run(
      `INSERT INTO tarjetas_corporativas (banco, numero_ultimos4, titular, limite, moneda, banco_emisor, limite_mensual) VALUES (?,?,?,?,?,?,?)`,
      [banco, numero_ultimos4, titular, limite || 0, moneda || "ARS", banco, limite || 0]
    );
    return NextResponse.json({ id: String(result.lastInsertRowid) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
