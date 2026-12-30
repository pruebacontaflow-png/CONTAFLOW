import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import fs from "fs";
import path from "path";
import { audit } from "@/lib/audit";
import { usuarioDe } from "@/lib/ordenes-pago";
import { EXTENSIONES } from "@/lib/legajo-proveedor";
import { carpetaLegajo } from "@/lib/legajo-carpetas";

type P = { params: { id: string; docId: string } };
const buscar = (p: P["params"]) =>
  db.get(`SELECT * FROM proveedor_documentos WHERE id=? AND proveedor_id=? AND anulado=0`, [Number(p.docId), Number(p.id)]);

export async function GET(_req: NextRequest, { params }: P) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) return new NextResponse("No autorizado", { status: 403 });
  const d: any = await buscar(params);
  const ruta = d && path.join(await carpetaLegajo(Number(params.id)), path.basename(String(d.archivo)));
  if (!ruta || !fs.existsSync(ruta)) return new NextResponse("Archivo no encontrado", { status: 404 });
  return new NextResponse(fs.readFileSync(ruta), {
    headers: {
      "Content-Type": EXTENSIONES[path.extname(ruta)] ?? "application/octet-stream",
      "Content-Disposition": `inline; filename="${encodeURIComponent(String(d.nombre_archivo))}"`,
    },
  });
}

/** Baja lógica: el archivo queda guardado. */
export async function DELETE(_req: NextRequest, { params }: P) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const d: any = await buscar(params);
  if (!d) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  await db.run(`UPDATE proveedor_documentos SET anulado=1 WHERE id=?`, [d.id]);
  await audit(usuarioDe(session), "eliminar", "documento_proveedor", Number(d.id), { tipo: d.tipo, nombre: d.nombre_archivo }, null);
  return NextResponse.json({ ok: true });
}
