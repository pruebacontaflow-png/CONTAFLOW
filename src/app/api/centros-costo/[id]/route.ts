/**
 * PUT    /api/centros-costo/[id] — cambia el nombre (se actualiza en facturas y proveedores) o lo da de baja/alta ({activo})
 * DELETE /api/centros-costo/[id] — borra solo si ninguna factura ni proveedor lo usa; si se usa, queda dado de baja
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { nombreValido } from "@/lib/centros-costo";
import { audit } from "@/lib/audit";

const usuario = (s: any) => s.user?.username || s.user?.name || "";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const id = Number(params.id);
  const actual: any = await db.get(`SELECT * FROM centros_costo WHERE id=?`, [id]);
  if (!actual) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const b = await req.json();

  if (b.nombre !== undefined) {
    const malo = nombreValido(b.nombre);
    if (malo) return NextResponse.json({ error: malo }, { status: 400 });
    const nuevo = String(b.nombre).trim().replace(/\s+/g, " ");
    const otro: any = await db.get(`SELECT id FROM centros_costo WHERE nombre=? COLLATE NOCASE AND id<>?`, [nuevo, id]);
    if (otro) return NextResponse.json({ error: "Ya existe otro centro de costo con ese nombre" }, { status: 409 });
    if (nuevo !== actual.nombre) {
      await db.run(`UPDATE centros_costo SET nombre=? WHERE id=?`, [nuevo, id]);
      // El texto del centro viaja en las facturas y en el proveedor: se actualiza en ambos
      await db.run(`UPDATE facturas_recibidas SET centro_costo=? WHERE TRIM(centro_costo)=? COLLATE NOCASE`, [nuevo, actual.nombre]);
      await db.run(`UPDATE proveedores SET centro_costo_defecto=? WHERE TRIM(centro_costo_defecto)=? COLLATE NOCASE`, [nuevo, actual.nombre]);
      await audit(usuario(session), "modificar", "centro_costo", id, { nombre: actual.nombre }, { nombre: nuevo });
    }
  }
  if (b.activo !== undefined) {
    await db.run(`UPDATE centros_costo SET activo=? WHERE id=?`, [b.activo ? 1 : 0, id]);
    await audit(usuario(session), b.activo ? "alta" : "baja", "centro_costo", id, { activo: actual.activo }, { activo: b.activo ? 1 : 0 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const id = Number(params.id);
  const actual: any = await db.get(`SELECT * FROM centros_costo WHERE id=?`, [id]);
  if (!actual) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const uso: any = await db.get(
    `SELECT (SELECT COUNT(*) FROM facturas_recibidas WHERE TRIM(centro_costo)=? COLLATE NOCASE) AS f,
            (SELECT COUNT(*) FROM proveedores WHERE TRIM(centro_costo_defecto)=? COLLATE NOCASE) AS p`, [actual.nombre, actual.nombre]);
  if (Number(uso.f) || Number(uso.p)) {
    await db.run(`UPDATE centros_costo SET activo=0 WHERE id=?`, [id]);
    await audit(usuario(session), "baja", "centro_costo", id, { activo: actual.activo }, { activo: 0 });
    return NextResponse.json({ ok: true, baja: true, mensaje: `Se usa en ${uso.f} facturas y ${uso.p} proveedores: quedó dado de baja (no se ofrece más) pero se conserva en lo ya cargado.` });
  }
  await db.run(`DELETE FROM centros_costo WHERE id=?`, [id]);
  await audit(usuario(session), "eliminar", "centro_costo", id, { nombre: actual.nombre }, null);
  return NextResponse.json({ ok: true });
}
