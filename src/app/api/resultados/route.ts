/**
 * GET  /api/resultados?anio=2026 — ingresos y egresos por cuenta y mes (desde los asientos) y su presupuesto
 * POST /api/resultados — {cuenta_id, anio, mes, importe} graba el presupuesto de una cuenta en un mes
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { grabarPresupuesto, realPorCuentaMes, egresosPorCentro } from "@/lib/resultados";
import { usuarioDe } from "@/lib/ordenes-pago";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const q = new URL(req.url).searchParams;
  const anio = Number(q.get("anio")) || new Date().getFullYear();
  const centro = q.get("centro_costo") || "";

  const real = await realPorCuentaMes(anio, centro);
  const presu: any[] = await db.all(
    `SELECT p.id, p.codigo, p.nombre, p.tipo, x.mes, x.importe
     FROM presupuesto_cuentas x JOIN plan_cuentas p ON p.id=x.cuenta_id WHERE x.anio=?`, [anio]);

  const cuentas = new Map<number, any>();
  const fila = (r: any) => {
    let c = cuentas.get(Number(r.id));
    if (!c) cuentas.set(Number(r.id), (c = { id: Number(r.id), codigo: r.codigo, nombre: r.nombre, tipo: r.tipo, real: Array(12).fill(0), presupuesto: Array(12).fill(0) }));
    return c;
  };
  for (const r of real) fila(r).real[Number(r.mes) - 1] = Math.round(Number(r.importe) * 100) / 100;
  // El presupuesto se carga por cuenta (no por centro de costo): con un centro elegido se muestra solo el real
  if (!centro) for (const r of presu) fila(r).presupuesto[Number(r.mes) - 1] = Number(r.importe);

  const borradores: any = await db.get(`SELECT COUNT(*) AS n FROM asientos WHERE substr(fecha,1,4)=? AND estado='borrador'`, [String(anio)]);
  const anios: any[] = await db.all(`SELECT DISTINCT substr(fecha,1,4) AS a FROM asientos ORDER BY a DESC`);
  return NextResponse.json({
    anio,
    anios: anios.map(x => Number(x.a)),
    borradores: Number(borradores.n),
    centro_costo: centro,
    porCentro: q.get("por_centro") === "1" ? await egresosPorCentro(anio) : undefined,
    cuentas: Array.from(cuentas.values()).sort((a, b) => String(a.codigo).localeCompare(String(b.codigo))),
  });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  const b = await req.json();
  const cuentaId = Number(b.cuenta_id), anio = Number(b.anio), mes = Number(b.mes), importe = Number(b.importe);
  if (!(anio > 2000) || !(mes >= 1 && mes <= 12) || !Number.isFinite(importe) || importe < 0) {
    return NextResponse.json({ error: "Datos de presupuesto inválidos" }, { status: 400 });
  }
  const cuenta = await db.get(`SELECT id FROM plan_cuentas WHERE id=? AND tipo IN ('ingreso','egreso')`, [cuentaId]);
  if (!cuenta) return NextResponse.json({ error: "Elegí una cuenta de ingresos o egresos" }, { status: 400 });

  await grabarPresupuesto(cuentaId, anio, mes, importe, usuarioDe(session));
  return NextResponse.json({ ok: true });
}
