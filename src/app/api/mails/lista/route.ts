/**
 * Pantalla "Mails a enviar" (usuarios de la app).
 * GET ?estado=&tipo=      → lista
 * PUT { id, accion }      → "descartar" | "reintentar" | "modo_borrador" | "modo_envio" | { destinatario } (completar el email que falta)
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const estado = req.nextUrl.searchParams.get("estado") || "", tipo = req.nextUrl.searchParams.get("tipo") || "";
  const rows = await db.all(
    `SELECT m.*, p.razon_social AS proveedor FROM mails_a_enviar m LEFT JOIN proveedores p ON p.id=m.proveedor_id
     WHERE (?='' OR m.estado=?) AND (?='' OR m.tipo=?) ORDER BY m.id DESC LIMIT 300`, [estado, estado, tipo, tipo]);
  const resumen = await db.all(`SELECT estado, COUNT(*) AS n FROM mails_a_enviar GROUP BY estado`);
  return NextResponse.json({ mails: rows.map(r => ({ ...r, adjuntos: (() => { try { return JSON.parse(String(r.adjuntos || "[]")); } catch { return []; } })() })), resumen });
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const { id, accion, destinatario } = await req.json();
  const m = await db.get(`SELECT id, estado FROM mails_a_enviar WHERE id=?`, [id]);
  if (!m) return NextResponse.json({ error: "No existe ese mail" }, { status: 404 });
  if (accion === "descartar") await db.run(`UPDATE mails_a_enviar SET estado='descartado', actualizado_en=datetime('now','localtime') WHERE id=? AND estado IN ('pendiente','falta_email','error')`, [id]);
  else if (accion === "reintentar") await db.run(`UPDATE mails_a_enviar SET estado='pendiente', detalle='', actualizado_en=datetime('now','localtime') WHERE id=? AND estado IN ('error','descartado')`, [id]);
  else if (accion === "modo_borrador" || accion === "modo_envio") await db.run(`UPDATE mails_a_enviar SET modo=? WHERE id=? AND estado IN ('pendiente','falta_email')`, [accion === "modo_envio" ? "envio" : "borrador", id]);
  else if (accion === "destinatario") {
    const d = String(destinatario || "").trim();
    if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(d)) return NextResponse.json({ error: "El email no es válido" }, { status: 400 });
    await db.run(`UPDATE mails_a_enviar SET destinatario=?, estado='pendiente', detalle='' WHERE id=? AND estado IN ('falta_email','pendiente')`, [d, id]);
  } else return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
  return NextResponse.json({ ok: true });
}
