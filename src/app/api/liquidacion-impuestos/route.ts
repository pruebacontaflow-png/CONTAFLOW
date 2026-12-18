/**
 * GET  /api/liquidacion-impuestos?periodo=AAAA-MM            → liquidación borrador de IVA, SICORE e IIBB del período
 * GET  /api/liquidacion-impuestos?periodo=AAAA-MM&impuesto=iva|sicore|iibb
 * GET  /api/liquidacion-impuestos?anio=2025                  → comparativo mensual contra las DDJJ cargadas
 * GET  /api/liquidacion-impuestos?guardadas=1                → borradores guardados
 * POST /api/liquidacion-impuestos { impuesto, periodo }      → guarda una copia en estado borrador (solo admin)
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { liquidar, comparativoAnual, validarPeriodo, type Impuesto } from "@/lib/liquidacion-impuestos";

const IMPUESTOS: Impuesto[] = ["iva", "sicore", "iibb"];

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  try {
    const sp = new URL(req.url).searchParams;

    if (sp.get("guardadas")) {
      return NextResponse.json(await db.all(
        `SELECT id, impuesto, periodo, estado, resultado, creado_por, created_at FROM liquidaciones_impuestos ORDER BY id DESC LIMIT 100`));
    }

    const anio = Number(sp.get("anio"));
    if (anio) {
      if (anio < 2000 || anio > 2100) return NextResponse.json({ error: "Año inválido" }, { status: 400 });
      return NextResponse.json(await comparativoAnual(anio));
    }

    const periodo = validarPeriodo(sp.get("periodo"));
    if (!periodo) return NextResponse.json({ error: "Período inválido (use AAAA-MM)" }, { status: 400 });
    const imp = sp.get("impuesto");
    if (imp) {
      if (!IMPUESTOS.includes(imp as Impuesto)) return NextResponse.json({ error: "Impuesto inválido" }, { status: 400 });
      return NextResponse.json(await liquidar(imp as Impuesto, periodo));
    }
    const [iva, sicore, iibb] = await Promise.all(IMPUESTOS.map(i => liquidar(i, periodo)));
    return NextResponse.json({ periodo, estado: "borrador", iva, sicore, iibb });
  } catch (e) {
    console.error("liquidacion-impuestos:", e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  try {
    const { impuesto, periodo: p } = await req.json();
    const periodo = validarPeriodo(p);
    if (!periodo || !IMPUESTOS.includes(impuesto)) return NextResponse.json({ error: "Impuesto o período inválido" }, { status: 400 });
    const liq = await liquidar(impuesto, periodo);
    const usuario = (session.user as any).username || (session.user as any).name || "";
    const r = await db.run(
      `INSERT INTO liquidaciones_impuestos (impuesto, periodo, estado, resultado, datos, creado_por) VALUES (?,?,'borrador',?,?,?)`,
      [impuesto, periodo, liq.resultado ?? 0, JSON.stringify(liq), usuario]
    );
    return NextResponse.json({ id: Number(r.lastInsertRowid), estado: "borrador" }, { status: 201 });
  } catch (e) {
    console.error("liquidacion-impuestos POST:", e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
