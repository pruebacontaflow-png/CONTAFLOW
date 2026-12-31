/**
 * Documentos del Drive que esperan confirmación en la Bandeja (ventas sin factura, impuestos, legal).
 * GET                       → pendientes
 * GET ?candidatas=<id>[&q=] → destinos posibles (facturas emitidas, DDJJ, vencimientos)
 * PUT { id, accion: "confirmar", destino_tipo?, destino_id?, tipo?, fecha?, descripcion? } | { id, accion: "descartar", motivo }
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { candidatosDe, confirmarDocumento, descartarDocumento } from "@/lib/drive-documentos";
import { TIPOS_DOCUMENTO_EMPRESA } from "@/lib/legajo-empresa";
import { audit } from "@/lib/audit";

async function admin() {
  const s = await getServerSession(authOptions);
  return s && (s.user as any).role === "admin" ? s : null;
}

export async function GET(req: NextRequest) {
  if (!(await admin())) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const cand = req.nextUrl.searchParams.get("candidatas");
  if (cand) return NextResponse.json(await candidatosDe(Number(cand), req.nextUrl.searchParams.get("q") || ""));
  const rows = await db.all(`SELECT id, categoria, anio, nombre, carpeta, drive_url, modificado, motivo, propuesta FROM drive_documentos WHERE estado='pendiente' ORDER BY categoria, id DESC LIMIT 300`);
  return NextResponse.json({ items: rows, tipos_legajo: TIPOS_DOCUMENTO_EMPRESA });
}

export async function PUT(req: NextRequest) {
  const s = await admin();
  if (!s) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const usuario = (s.user as any).name || (s.user as any).email || "";
  const id = Number(b.id);
  if (!id) return NextResponse.json({ error: "Falta el documento" }, { status: 400 });
  if (b.accion === "descartar") {
    await descartarDocumento(id, usuario, String(b.motivo || ""));
    await audit(usuario, "DESCARTAR_DOCUMENTO_DRIVE", `drive_documento:${id}`, id, null, { motivo: b.motivo || "" });
    return NextResponse.json({ ok: true });
  }
  if (b.accion === "confirmar") {
    try {
      const r = await confirmarDocumento(id, { destino_tipo: b.destino_tipo, destino_id: b.destino_id ? Number(b.destino_id) : undefined, tipo: b.tipo, fecha: b.fecha, descripcion: b.descripcion, usuario });
      if (!r.ok) return NextResponse.json({ error: r.mensaje }, { status: 400 });
      await audit(usuario, "CONFIRMAR_DOCUMENTO_DRIVE", `drive_documento:${id}`, id, null, { destino_tipo: b.destino_tipo || "", destino_id: b.destino_id || null });
      return NextResponse.json({ ok: true, aviso: r.mensaje });
    } catch (e: any) { return NextResponse.json({ error: String(e?.message || e).slice(0, 250) }, { status: 500 }); }
  }
  return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
}
