/** GET /api/retenciones/practicadas?anio=&mes=&quincena=  — solo lectura (admin y contador). */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { retencionesPracticadas } from "@/lib/retenciones-excel";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const sp = new URL(req.url).searchParams;
  const q = Number(sp.get("quincena"));
  const filas = await retencionesPracticadas({
    anio: Number(sp.get("anio") || new Date().getFullYear()),
    mes: sp.get("mes") ? Number(sp.get("mes")) : null,
    quincena: q === 1 || q === 2 ? q : null,
  });
  const porRegimen: Record<string, { base: number; importe: number; cantidad: number }> = {};
  for (const f of filas) {
    const k = `${f.codigo_regimen || "—"} · ${f.regimen}`;
    const t = (porRegimen[k] = porRegimen[k] || { base: 0, importe: 0, cantidad: 0 });
    t.base += Number(f.base); t.importe += Number(f.importe); t.cantidad++;
  }
  return NextResponse.json({ filas, totales: { cantidad: filas.length, base: filas.reduce((s, f) => s + Number(f.base), 0), importe: filas.reduce((s, f) => s + Number(f.importe), 0), por_regimen: porRegimen } });
}
