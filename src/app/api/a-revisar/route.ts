/** GET /api/a-revisar — comprobantes que el paquete 2024-2026 no permite clasificar: no cuentan como deuda ni cobranza hasta que se aclaren. */
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  await db.run(`CREATE TABLE IF NOT EXISTS pendientes_facturar (
    id INTEGER PRIMARY KEY AUTOINCREMENT, cliente_id INTEGER, cliente TEXT, concepto TEXT DEFAULT '', periodo TEXT DEFAULT '', importe REAL DEFAULT 0, fuente TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now')))`);
  const recibidas = await db.all(
    `SELECT f.id, f.fecha_emision, f.tipo_comprobante, f.punto_venta, f.numero, f.importe_total, f.motivo_revision, f.pdf_path, p.razon_social AS entidad, p.cuit
     FROM facturas_recibidas f JOIN proveedores p ON p.id=f.proveedor_id WHERE f.estado='a_revisar' ORDER BY f.fecha_emision, f.id`);
  const emitidas = await db.all(
    `SELECT f.id, f.fecha_emision, f.tipo_comprobante, f.punto_venta, f.numero, f.importe_total, f.motivo_revision, f.pdf_path, c.razon_social AS entidad, c.cuit
     FROM facturas_emitidas f JOIN clientes c ON c.id=f.cliente_id WHERE f.estado='a_revisar' ORDER BY f.fecha_emision, f.id`);
  const pendientes_facturar = await db.all(`SELECT * FROM pendientes_facturar ORDER BY id`);
  return NextResponse.json({ recibidas, emitidas, pendientes_facturar });
}
