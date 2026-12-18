/**
 * GET  /api/resultados?anio=2026 — ingresos y egresos por cuenta y mes (desde los asientos) y su presupuesto
 * POST /api/resultados — {cuenta_id, anio, mes, importe} graba el presupuesto de una cuenta en un mes
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { audit } from "@/lib/audit";
import { usuarioDe } from "@/lib/ordenes-pago";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const anio = Number(new URL(req.url).searchParams.get("anio")) || new Date().getFullYear();

  // Se incluyen reversados y reversos: se anulan entre sí cada uno en su fecha
  const real: any[] = await db.all(
    `SELECT p.id, p.codigo, p.nombre, p.tipo, CAST(substr(a.fecha,6,2) AS INTEGER) AS mes,
            SUM(CASE WHEN p.tipo='ingreso' THEN l.haber - l.debe ELSE l.debe - l.haber END) AS importe
     FROM asientos_lineas l JOIN asientos a ON a.id=l.asiento_id JOIN plan_cuentas p ON p.id=l.cuenta_id
     WHERE p.tipo IN ('ingreso','egreso') AND substr(a.fecha,1,4)=?
     GROUP BY p.id, mes`, [String(anio)]);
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
  for (const r of presu) fila(r).presupuesto[Number(r.mes) - 1] = Number(r.importe);

  const borradores: any = await db.get(`SELECT COUNT(*) AS n FROM asientos WHERE substr(fecha,1,4)=? AND estado='borrador'`, [String(anio)]);
  const anios: any[] = await db.all(`SELECT DISTINCT substr(fecha,1,4) AS a FROM asientos ORDER BY a DESC`);
  return NextResponse.json({
    anio,
    anios: anios.map(x => Number(x.a)),
    borradores: Number(borradores.n),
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

  const usuario = usuarioDe(session);
  const antes: any = await db.get(`SELECT importe FROM presupuesto_cuentas WHERE cuenta_id=? AND anio=? AND mes=?`, [cuentaId, anio, mes]);
  if (importe === 0) await db.run(`DELETE FROM presupuesto_cuentas WHERE cuenta_id=? AND anio=? AND mes=?`, [cuentaId, anio, mes]);
  else {
    await db.run(
      `INSERT INTO presupuesto_cuentas (cuenta_id, anio, mes, importe, modificado_por) VALUES (?,?,?,?,?)
       ON CONFLICT(cuenta_id, anio, mes) DO UPDATE SET importe=excluded.importe, modificado_por=excluded.modificado_por, modificado_en=datetime('now','localtime')`,
      [cuentaId, anio, mes, importe, usuario]);
  }
  await audit(usuario, "modificar", "presupuesto", cuentaId, antes ?? null, { anio, mes, importe });
  return NextResponse.json({ ok: true });
}
