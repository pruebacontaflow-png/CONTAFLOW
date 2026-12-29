/**
 * Resumen diario para el dashboard: cuántas facturas se cargaron, cuántas quedaron en la bandeja y por qué.
 * GET  → la última corrida que todavía no se marcó como vista.
 * POST → { id } la marca como vista.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const rows = await db.all(
    `SELECT id, clave, inicio, fin, disparo, estado, cargadas, a_bandeja, duplicados, errores, resumen FROM corridas_automaticas
     WHERE avisado=0 AND estado <> 'en_curso' AND (cargadas+a_bandeja+duplicados+errores > 0 OR estado='error') ORDER BY id DESC LIMIT 5`);
  const bandeja = await db.get(`SELECT COUNT(*) AS n FROM facturas_recibidas WHERE estado IN ('pendiente_revision','requiere_revision')`);
  const compr = await db.get(`SELECT COUNT(*) AS n FROM comprobantes_pago_drive WHERE estado='sin_vincular'`);
  const sinRevisar = await db.get(`SELECT COUNT(*) AS n FROM facturas_recibidas WHERE revision_auto='sin_revisar'`);
  return NextResponse.json({ corridas: rows, bandeja: Number(bandeja?.n || 0), comprobantes_sin_vincular: Number(compr?.n || 0), cargadas_sin_revisar: Number(sinRevisar?.n || 0) });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { id } = await req.json();
  if (id === "todas") await db.run(`UPDATE corridas_automaticas SET avisado=1 WHERE estado<>'en_curso'`);
  else await db.run(`UPDATE corridas_automaticas SET avisado=1 WHERE id=?`, [id]);
  return NextResponse.json({ ok: true });
}
