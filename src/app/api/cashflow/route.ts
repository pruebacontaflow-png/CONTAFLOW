import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hoyAR, valorAplicado } from "@/lib/cotizacion";
import { mesesDelRango, proyectarFlujo, type MovimientoFlujo } from "@/lib/cashflow-proyeccion";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const q = new URL(req.url).searchParams;
    const year = q.get("year") || hoyAR().slice(0, 4);
    const moneda = q.get("moneda") ?? "ARS";
    const legacy = !["desde", "hasta", "moneda", "tc"].some(k => q.has(k));
    const manual = q.has("tc") ? Number(q.get("tc")) : undefined;
    const desde = q.get("desde") ?? (legacy ? year + "-01-01" : "");
    const hasta = q.get("hasta") ?? (legacy ? year + "-12-31" : "");
    if (!mesesDelRango(desde, hasta)) {
      return NextResponse.json({ error: "Elegí un período válido de hasta 120 meses. Desde no puede ser posterior a Hasta." }, { status: 400 });
    }
    if (moneda !== "ARS" && moneda !== "USD") {
      return NextResponse.json({ error: "La moneda debe ser ARS o USD." }, { status: 400 });
    }
    if (manual !== undefined && (!Number.isFinite(manual) || manual < 0.000001 || manual > 1e9)) {
      return NextResponse.json({ error: "Ingresá un tipo de cambio válido y mayor que cero." }, { status: 400 });
    }
    const rows = await db.all(
      "SELECT fecha_vencimiento AS fecha, moneda, importe_total AS importe, 'ingresos' AS rubro " +
      "FROM facturas_emitidas WHERE estado IN ('cobro_pendiente','cobrada') AND fecha_vencimiento BETWEEN ? AND ? " +
      "UNION ALL SELECT fecha_vencimiento, moneda, importe_total, 'egresos_facturas' " +
      "FROM facturas_recibidas WHERE estado = 'pendiente_pago' AND fecha_vencimiento BETWEEN ? AND ? " +
      "UNION ALL SELECT fecha_vencimiento, 'ARS', importe, 'egresos_fiscales' FROM vencimientos_fiscales " +
      "WHERE estado = 'pendiente' AND fecha_vencimiento BETWEEN ? AND ?",
      [desde, hasta, desde, hasta, desde, hasta]
    );
    const movimientos: MovimientoFlujo[] = rows.map(r => ({
      fecha: String(r.fecha), moneda: String(r.moneda ?? ""), importe: Number(r.importe ?? 0), rubro: r.rubro,
    }));
    const necesitaCotizaciones = manual === undefined && movimientos.some(m =>
      m.importe !== 0 && (m.moneda.trim().toUpperCase() || "ARS") !== moneda
    );
    const tasas = necesitaCotizaciones ? await db.all(
      "SELECT fecha, compra, venta, usar FROM tipo_cambio WHERE moneda='USD' AND fecha <= ? AND " +
      "(fecha >= ? OR fecha = (SELECT MAX(fecha) FROM tipo_cambio WHERE moneda='USD' AND fecha < ?)) ORDER BY fecha",
      [hasta, desde, desde]
    ) : [];
    const reporte = proyectarFlujo(desde, hasta, moneda, movimientos, tasas.map(t => ({ fecha: String(t.fecha), valor: valorAplicado(t) })), manual);
    return NextResponse.json(legacy ? reporte.meses : reporte);
  } catch (error) {
    console.error("Cash flow projection:", error);
    return NextResponse.json({ error: "No se pudo calcular el flujo de caja." }, { status: 500 });
  }
}
