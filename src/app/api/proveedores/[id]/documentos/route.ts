import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import fs from "fs";
import path from "path";
import { audit } from "@/lib/audit";
import { usuarioDe } from "@/lib/ordenes-pago";
import { TIPOS_DOCUMENTO, EXTENSIONES, MAX_BYTES } from "@/lib/legajo-proveedor";
import { carpetaLegajo } from "@/lib/legajo-carpetas";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  return NextResponse.json(await db.all(
    `SELECT id, tipo, descripcion, fecha, vencimiento, nombre_archivo, subido_por, created_at
     FROM proveedor_documentos WHERE proveedor_id=? AND anulado=0 ORDER BY fecha DESC, id DESC`, [Number(params.id)]));
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const error = (e: string, status = 400) => NextResponse.json({ error: e }, { status });

  const id = Number(params.id);
  if (!(await db.get(`SELECT id FROM proveedores WHERE id=?`, [id]))) return error("El proveedor no existe", 404);
  const form = await req.formData();
  const archivo = form.get("archivo") as File | null;
  const tipo = String(form.get("tipo") || "");
  const fecha = String(form.get("fecha") || "");
  const vencimiento = String(form.get("vencimiento") || "");
  if (!TIPOS_DOCUMENTO.includes(tipo)) return error("Elegí el tipo de documento");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return error("Indicá la fecha del documento");
  if (vencimiento && vencimiento < fecha) return error("El vencimiento es anterior a la fecha del documento");
  if (!archivo || !archivo.size) return error("Adjuntá el archivo");
  if (archivo.size > MAX_BYTES) return error("El archivo supera los 10 MB");
  const ext = path.extname(archivo.name).toLowerCase();
  if (!EXTENSIONES[ext]) return error("Formato no admitido (PDF, imagen, Word o Excel)");

  const carpeta = await carpetaLegajo(id);
  fs.mkdirSync(carpeta, { recursive: true });
  const enDisco = `${Date.now()}${ext}`;
  fs.writeFileSync(path.join(carpeta, enDisco), Buffer.from(await archivo.arrayBuffer()));
  const usuario = usuarioDe(session);
  const r = await db.run(
    `INSERT INTO proveedor_documentos (proveedor_id, tipo, descripcion, fecha, vencimiento, archivo, nombre_archivo, subido_por) VALUES (?,?,?,?,?,?,?,?)`,
    [id, tipo, String(form.get("descripcion") || "").trim(), fecha, vencimiento, enDisco, archivo.name, usuario]);
  await audit(usuario, "subir", "documento_proveedor", Number(r.lastInsertRowid), null, { proveedor_id: id, tipo });
  return NextResponse.json({ id: Number(r.lastInsertRowid) }, { status: 201 });
}
