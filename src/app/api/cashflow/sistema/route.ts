import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { hoyAR } from "@/lib/cotizacion";
import { mesesDelRango } from "@/lib/cashflow-proyeccion";
import { calcularSistema, resumir, movimientoNetoBancoYCajas, mesesEntre } from "@/lib/cashflow-sistema";
import { entraEnFlujo, rangoDeMeses } from "@/lib/cashflow-diseno";
import type { RefDetalle } from "@/lib/cashflow-grupos";

export const runtime = "nodejs";

/**
 * Cash Flow armado con los datos del sistema (no necesita Excel).
 * GET ?desde&hasta&moneda[&tc]           → resumen por mes y rubro
 * GET ?...&detalle=1&mes&sentido&rubro[&sub][&flujo=real|proyectado|ambos] → comprobantes que forman un importe
 */
export async function GET(req: NextRequest) {
  try {
    if (!(await getServerSession(authOptions))) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    const q = req.nextUrl.searchParams;
    const desde = q.get("desde") ?? "", hasta = q.get("hasta") ?? "", moneda = q.get("moneda") ?? "ARS";
    const tc = q.has("tc") ? Number(q.get("tc")) : undefined;
    if (!mesesDelRango(desde, hasta) || (moneda !== "ARS" && moneda !== "USD") || (tc !== undefined && (!Number.isFinite(tc) || tc < 0.000001 || tc > 1e9))) {
      return NextResponse.json({ error: "Filtros inválidos." }, { status: 400 });
    }
    const hoy = hoyAR();

    // Detalle desde la pantalla de Cash Flow (estructura de la plantilla): ?detalle=1&mes&ref={sentido,rubros,sub?,medio?}
    if (q.get("detalle") && q.get("ref")) {
      let ref: RefDetalle;
      try { ref = JSON.parse(q.get("ref") ?? ""); } catch { return NextResponse.json({ error: "Filtros inválidos." }, { status: 400 }); }
      const mes = q.get("mes") ?? "";
      // real = lo que pasó (comprobantes); proyectado = lo que se espera; sin dato = como antes
      const fp = q.get("flujo");
      const flujoPedido = fp === "real" || fp === "proyectado" ? fp : null;
      if (!/^\d{4}-\d{2}$/.test(mes) || !Array.isArray(ref.rubros) || (ref.sentido !== "ingreso" && ref.sentido !== "egreso")) return NextResponse.json({ error: "Filtros inválidos." }, { status: 400 });
      const rango = rangoDeMeses(mes + "-01", mes + "-01");
      const r = await calcularSistema(db, { ...rango, moneda, tc, hoy });
      const items = r.items
        .filter(i => i.mes === mes && i.sentido === ref.sentido && (flujoPedido ? i.flujo === flujoPedido : entraEnFlujo(i, hoy))
          && (ref.rubros.length === 0 || ref.rubros.includes(i.rubro)) && (ref.sub === undefined || i.sub === ref.sub) && (ref.medio === undefined || (i.medio || "Banco sin asignar") === ref.medio))
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || b.importe - a.importe);
      return NextResponse.json({ items, total: Math.round(items.reduce((a, i) => a + i.importe, 0) * 100) / 100, moneda });
    }

    const r = await calcularSistema(db, { desde, hasta, moneda, tc, hoy });

    if (q.get("detalle")) {
      const mes = q.get("mes") ?? "", sentido = q.get("sentido") ?? "", rubro = q.get("rubro") ?? "", sub = q.get("sub");
      const flujo = q.get("flujo") ?? "ambos";
      const items = r.items
        .filter(i => i.mes === mes && i.sentido === sentido && i.rubro === rubro && (sub === null || i.sub === sub) && (flujo === "ambos" || i.flujo === flujo))
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || b.importe - a.importe);
      return NextResponse.json({ items, total: Math.round(items.reduce((a, i) => a + i.importe, 0) * 100) / 100, moneda });
    }

    const meses = mesesEntre(desde, hasta);
    const res = resumir(r.items, meses, r.saldoInicial.total, hoy, r.anclas);
    // Control independiente: el real de cada mes (sin lo "sin conciliar") debe coincidir con el movimiento neto de bancos + cajas
    const control: Record<string, number> = {};
    for (const m of res.meses) {
      if (m.tipo === "futuro") continue;
      const indep = await movimientoNetoBancoYCajas(db, m.id, moneda, tc);
      control[m.id] = Math.round((m.real.neto - m.real.sinConciliar - indep) * 100) / 100;
    }
    return NextResponse.json({ moneda, hoy, avisos: r.avisos, saldoInicial: r.saldoInicial, control, ...res });
  } catch (error) {
    console.error("Cash flow del sistema:", error);
    return NextResponse.json({ error: "No se pudo calcular el Cash Flow del sistema." }, { status: 500 });
  }
}
