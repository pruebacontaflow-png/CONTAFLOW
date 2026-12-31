/**
 * GET /api/drive/folders?parent_id=X
 * Lista subcarpetas del Drive (para que el admin elija la carpeta de facturas).
 * POST /api/drive/folders — guarda la carpeta seleccionada.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { listFolders, tokenExists } from "@/lib/drive-service";
import db from "@/lib/db";
import { setParam, param } from "@/lib/automatizaciones";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  if (!(await tokenExists()) && !(await param("drive_modo_prueba_ruta"))) {
    return NextResponse.json({ error: "Drive no conectado" }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  const parentId = searchParams.get("parent_id") || undefined;

  try {
    const folders = await listFolders(parentId);
    return NextResponse.json(folders);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const { carpeta_id, carpeta_nombre, tipo } = await req.json();
  if (!carpeta_id) return NextResponse.json({ error: "carpeta_id requerida" }, { status: 400 });
  // tipo: "proveedores" (raíz de las carpetas de facturas) o "comprobantes" (raíz de Comprobantes → mes)
  // "madre" (la carpeta única de la empresa) es lo que se usa ahora; las dos raíces viejas quedan solo por compatibilidad
  if (tipo === "madre") {
    await setParam("drive_madre_id", String(carpeta_id));
    await setParam("drive_madre_nombre", String(carpeta_nombre || carpeta_id));
    return NextResponse.json({ ok: true });
  }
  const t = tipo === "comprobantes" ? "comprobantes" : "proveedores";
  await db.run(`UPDATE parametros SET valor=? WHERE clave=?`, [carpeta_id, `drive_raiz_${t}_id`]);
  await db.run(`UPDATE parametros SET valor=? WHERE clave=?`, [carpeta_nombre || carpeta_id, `drive_raiz_${t}_nombre`]);
  return NextResponse.json({ ok: true });
}
