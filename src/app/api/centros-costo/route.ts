/**
 * GET  /api/centros-costo — maestro con cuántas facturas y proveedores usa cada centro (admin y contador)
 * POST /api/centros-costo — alta (admin)
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { nombreValido } from "@/lib/centros-costo";
import { audit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const soloActivos = new URL(req.url).searchParams.get("activos") === "1";
  const filas: any[] = await db.all(
    `SELECT c.id, c.nombre, c.activo,
            (SELECT COUNT(*) FROM facturas_recibidas f WHERE TRIM(f.centro_costo)=c.nombre COLLATE NOCASE) AS facturas,
            (SELECT COALESCE(SUM(f.importe_total),0) FROM facturas_recibidas f WHERE TRIM(f.centro_costo)=c.nombre COLLATE NOCASE
               AND f.estado NOT IN ('anulada','anulada_nc','rechazada') AND f.tipo_comprobante NOT LIKE 'Nota de Cr%') AS total,
            (SELECT COUNT(*) FROM proveedores p WHERE p.activo=1 AND TRIM(p.centro_costo_defecto)=c.nombre COLLATE NOCASE) AS proveedores
     FROM centros_costo c ${soloActivos ? "WHERE c.activo=1" : ""} ORDER BY c.activo DESC, c.nombre COLLATE NOCASE`);
  const sin: any = await db.get(`SELECT COUNT(*) AS n FROM facturas_recibidas WHERE TRIM(COALESCE(centro_costo,''))=''`);
  // Facturas con un centro que ya no figura en el maestro (por ejemplo, cargado antes del maestro con otra grafía)
  const fuera: any[] = await db.all(
    `SELECT TRIM(centro_costo) AS nombre, COUNT(*) AS facturas FROM facturas_recibidas
     WHERE TRIM(COALESCE(centro_costo,''))<>'' AND TRIM(centro_costo) NOT IN (SELECT nombre FROM centros_costo)
     GROUP BY TRIM(centro_costo) COLLATE NOCASE ORDER BY facturas DESC`);
  return NextResponse.json({ centros: filas, sinCentro: Number(sin.n), fueraDelMaestro: fuera });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const b = await req.json();
  const malo = nombreValido(b.nombre);
  if (malo) return NextResponse.json({ error: malo }, { status: 400 });
  const nombre = String(b.nombre).trim().replace(/\s+/g, " ");
  const existe: any = await db.get(`SELECT id, activo FROM centros_costo WHERE nombre=? COLLATE NOCASE`, [nombre]);
  if (existe) {
    if (!existe.activo) {
      await db.run(`UPDATE centros_costo SET activo=1 WHERE id=?`, [existe.id]);
      return NextResponse.json({ id: existe.id, reactivado: true }, { status: 200 });
    }
    return NextResponse.json({ error: "Ya existe un centro de costo con ese nombre" }, { status: 409 });
  }
  const r = await db.run(`INSERT INTO centros_costo (nombre) VALUES (?)`, [nombre]);
  await audit((session.user as any).username || session.user?.name || "", "alta", "centro_costo", Number(r.lastInsertRowid), null, { nombre });
  return NextResponse.json({ id: Number(r.lastInsertRowid) }, { status: 201 });
}
