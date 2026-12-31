/**
 * Resumen diario para el dashboard: cuántas facturas se cargaron, cuántas quedaron en la bandeja y por qué.
 * GET  → la última corrida que todavía no se marcó como vista.
 * POST → { id } la marca como vista.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { param } from "@/lib/automatizaciones";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const rows = await db.all(
    `SELECT id, clave, inicio, fin, disparo, estado, cargadas, a_bandeja, duplicados, errores, resumen FROM corridas_automaticas
     WHERE avisado=0 AND estado <> 'en_curso' AND (cargadas+a_bandeja+duplicados+errores > 0 OR estado='error') ORDER BY id DESC LIMIT 5`);
  const bandeja = await db.get(`SELECT COUNT(*) AS n FROM facturas_recibidas WHERE estado IN ('pendiente_revision','requiere_revision')`);
  const compr = await db.get(`SELECT COUNT(*) AS n FROM comprobantes_pago_drive WHERE estado='sin_vincular'`);
  const sinRevisar = await db.all(
    `SELECT fr.id, fr.tipo_comprobante, fr.punto_venta, fr.numero, fr.fecha_emision, fr.importe_total, fr.pdf_path, p.razon_social AS proveedor
     FROM facturas_recibidas fr LEFT JOIN proveedores p ON p.id=fr.proveedor_id WHERE fr.revision_auto='sin_revisar' ORDER BY fr.id DESC LIMIT 50`);
  const avisoAnio = await param("drive_aviso_anio");
  const docs = await db.get(`SELECT COUNT(*) AS n FROM drive_documentos WHERE estado='pendiente'`);
  return NextResponse.json({ avisos_drive: avisoAnio ? [avisoAnio] : [], documentos_drive: Number(docs?.n || 0), corridas: rows, bandeja: Number(bandeja?.n || 0), comprobantes_sin_vincular: Number(compr?.n || 0), sin_revisar: sinRevisar });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { id, revisada } = await req.json();
  if (revisada !== undefined) {
    // Una persona confirma que miró lo que se cargó solo
    if (revisada === "todas") await db.run(`UPDATE facturas_recibidas SET revision_auto='revisada' WHERE revision_auto='sin_revisar'`);
    else await db.run(`UPDATE facturas_recibidas SET revision_auto='revisada' WHERE id=? AND revision_auto='sin_revisar'`, [revisada]);
    return NextResponse.json({ ok: true });
  }
  if (id === "todas") await db.run(`UPDATE corridas_automaticas SET avisado=1 WHERE estado<>'en_curso'`);
  else await db.run(`UPDATE corridas_automaticas SET avisado=1 WHERE id=?`, [id]);
  return NextResponse.json({ ok: true });
}
