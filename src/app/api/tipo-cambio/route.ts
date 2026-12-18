/**
 * GET  /api/tipo-cambio?fecha=YYYY-MM-DD&moneda=USD — cotización de la fecha (o la anterior más cercana)
 * GET  /api/tipo-cambio?all=1 — historial
 * POST /api/tipo-cambio — {accion:'traer'} trae la del día; si no, carga o corrige a mano
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { audit } from "@/lib/audit";
import { usuarioDe } from "@/lib/ordenes-pago";
import { actualizarCotizacion, cotizacionVigente, hoyAR } from "@/lib/cotizacion";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const hoy = hoyAR();
  const fecha = searchParams.get("fecha") || hoy;
  const moneda = searchParams.get("moneda") || "USD";

  // Por defecto, la del día: si todavía no está, se busca sola
  if (fecha === hoy && !(await db.get(`SELECT id FROM tipo_cambio WHERE fecha=? AND moneda=?`, [hoy, moneda]))) {
    await actualizarCotizacion("automático").catch(e => console.error("cotización:", e.message));
  }
  if (searchParams.get("all")) {
    return NextResponse.json(await db.all(`SELECT * FROM tipo_cambio ORDER BY fecha DESC, moneda DESC LIMIT 180`));
  }
  return NextResponse.json(await cotizacionVigente(moneda, fecha));
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const body = await req.json();
  const usuario = usuarioDe(session);

  if (body.accion === "traer") {
    try {
      return NextResponse.json(await actualizarCotizacion(usuario));
    } catch {
      return NextResponse.json({ error: "No se pudo consultar ninguna fuente. Cargá la cotización a mano." }, { status: 502 });
    }
  }

  const { fecha } = body;
  const moneda = body.moneda || "USD";
  const compra = Number(body.compra), venta = Number(body.venta);
  const usar = ["compra", "venta", "promedio"].includes(body.usar) ? body.usar : "venta";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || "") || !(compra > 0) || !(venta > 0)) {
    return NextResponse.json({ error: "Faltan fecha, compra o venta" }, { status: 400 });
  }
  const antes: any = await db.get(`SELECT * FROM tipo_cambio WHERE fecha=? AND moneda=?`, [fecha, moneda]);
  // Cambiar solo qué valor se usa no convierte la cotización en manual
  const fuente = antes && Number(antes.compra) === compra && Number(antes.venta) === venta ? antes.fuente : "manual";

  await db.run(
    `INSERT INTO tipo_cambio (fecha, moneda, compra, venta, usar, fuente, creado_por, modificado_por, modificado_en)
     VALUES (?,?,?,?,?,?,?,?,datetime('now','localtime'))
     ON CONFLICT(fecha, moneda) DO UPDATE SET compra=excluded.compra, venta=excluded.venta, usar=excluded.usar,
       fuente=excluded.fuente, modificado_por=excluded.modificado_por, modificado_en=excluded.modificado_en`,
    [fecha, moneda, compra, venta, usar, fuente, usuario, usuario]);
  const despues: any = await db.get(`SELECT * FROM tipo_cambio WHERE fecha=? AND moneda=?`, [fecha, moneda]);
  await audit(usuario, antes ? "modificar" : "crear", "tipo_cambio", Number(despues.id), antes ?? null, despues);
  return NextResponse.json({ ok: true });
}
