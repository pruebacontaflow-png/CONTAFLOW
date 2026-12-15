import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

// Carga o corrige el saldo inicial de una caja y la fecha desde la que rige.
// No toca saldo_actual ni los movimientos: solo define de dónde parte el control de cuadre.
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    if ((session.user as any)?.role !== "admin") {
      return NextResponse.json({ error: "Solo un administrador puede cargar el saldo inicial" }, { status: 403 });
    }

    const body = await req.json();
    const saldo = Number(body.saldo_inicial);
    if (body.saldo_inicial === "" || body.saldo_inicial == null || !Number.isFinite(saldo)) {
      return NextResponse.json({ error: "El saldo inicial tiene que ser un número" }, { status: 400 });
    }
    const fecha = String(body.fecha_saldo_inicial || "").trim();
    if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      return NextResponse.json({ error: "La fecha del saldo inicial no es válida" }, { status: 400 });
    }

    const caja = await db.get(`SELECT id FROM fondo_fijo_cajas WHERE id = ?`, [params.id]);
    if (!caja) return NextResponse.json({ error: "Caja no encontrada" }, { status: 404 });

    await db.run(`UPDATE fondo_fijo_cajas SET saldo_inicial = ?, fecha_saldo_inicial = ? WHERE id = ?`, [saldo, fecha, params.id]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
