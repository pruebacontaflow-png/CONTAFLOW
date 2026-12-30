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
  // Pendientes etapa 11, punto 2: facturas sin centro de costo (el proveedor usa varios o nunca tuvo uno) y las que se completaron por historial
  const centros: any[] = await db.all(
    `SELECT f.id, f.fecha_emision, f.tipo_comprobante, f.punto_venta, f.numero, f.importe_total, f.estado, f.centro_costo, f.centro_origen, f.centro_nota, p.razon_social AS entidad
     FROM facturas_recibidas f JOIN proveedores p ON p.id=f.proveedor_id WHERE f.centro_origen IN ('a_revisar','historial') ORDER BY f.centro_origen, p.razon_social, f.fecha_emision, f.id`);
  const pendientes_facturar = await db.all(`SELECT * FROM pendientes_facturar ORDER BY id`);
  // Cobros con diferencia: entró menos que la factura y no hay certificado de retención en el paquete → queda como saldo
  const cobros_con_diferencia = await db.all(
    `SELECT r.id, r.numero, r.fecha, r.importe, r.diferencia, r.motivo_diferencia, r.numero_tango, c.razon_social AS cliente
     FROM recibos_cobro r JOIN clientes c ON c.id=r.cliente_id WHERE COALESCE(r.anulado,0)=0 AND COALESCE(r.diferencia,0)>0.01 ORDER BY r.fecha, r.id`).catch(() => []);
  // Facturas cobradas según el paquete sin un cobro identificable: no llevan recibo
  const cobradas_sin_recibo = await db.all(
    `SELECT f.id, f.fecha_emision, f.tipo_comprobante, f.punto_venta, f.numero, f.importe_total, c.razon_social AS cliente
     FROM facturas_emitidas f JOIN clientes c ON c.id=f.cliente_id
     WHERE f.estado='cobrada' AND NOT EXISTS (SELECT 1 FROM recibos_cobro_items ri JOIN recibos_cobro r ON r.id=ri.recibo_id AND COALESCE(r.anulado,0)=0 WHERE ri.factura_id=f.id)
     ORDER BY f.fecha_emision, f.id`);
  await db.run(`CREATE TABLE IF NOT EXISTS a_confirmar (id INTEGER PRIMARY KEY AUTOINCREMENT, area TEXT DEFAULT '', referencia TEXT DEFAULT '', detalle TEXT DEFAULT '', importe REAL DEFAULT 0, creado_por TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')), resuelto INTEGER DEFAULT 0)`);
  const a_confirmar = await db.all(`SELECT * FROM a_confirmar WHERE COALESCE(resuelto,0)=0 ORDER BY id`);
  return NextResponse.json({ recibidas, emitidas, centros, pendientes_facturar, cobros_con_diferencia, cobradas_sin_recibo, a_confirmar });
}
