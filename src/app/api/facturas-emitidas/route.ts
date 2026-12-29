import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { checkPeriodoCerrado } from "@/lib/periodos";
import { asientoVenta } from "@/lib/asientos-auto";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search") || "";
    const estado = searchParams.get("estado") || "";

    let sql = `SELECT fe.*, c.razon_social as cliente_nombre, c.cuit as cliente_cuit,
               COALESCE(c.plazo_dias, 30) as plazo_dias
               FROM facturas_emitidas fe JOIN clientes c ON c.id = fe.cliente_id
               WHERE (c.razon_social LIKE ? OR fe.numero LIKE ? OR fe.concepto LIKE ?)`;
    const args: any[] = [`%${search}%`, `%${search}%`, `%${search}%`];

    if (estado) { sql += ` AND fe.estado = ?`; args.push(estado); }
    // Período por fecha de emisión: mes (YYYY-MM), año (YYYY) o desde/hasta (YYYY-MM-DD)
    const mes = searchParams.get("mes") || "";
    const anio = searchParams.get("anio") || "";
    const desde = searchParams.get("desde") || "";
    const hasta = searchParams.get("hasta") || "";
    if (/^\d{4}-\d{2}$/.test(mes)) { sql += ` AND substr(fe.fecha_emision,1,7) = ?`; args.push(mes); }
    else if (/^\d{4}$/.test(anio)) { sql += ` AND substr(fe.fecha_emision,1,4) = ?`; args.push(anio); }
    if (/^\d{4}-\d{2}-\d{2}$/.test(desde)) { sql += ` AND fe.fecha_emision >= ?`; args.push(desde); }
    if (/^\d{4}-\d{2}-\d{2}$/.test(hasta)) { sql += ` AND fe.fecha_emision <= ?`; args.push(hasta); }
    if (searchParams.get("vence") === "7d") {
      // Mismo criterio que la tarjeta "Cobros por vencer (7d)" del dashboard
      const hoy = new Date().toISOString().slice(0, 10);
      const en7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      sql += ` AND fe.tipo_comprobante NOT LIKE 'Nota de Cr%' AND fe.nc_imputa_id IS NULL
               AND fe.id NOT IN (SELECT nc_imputa_id FROM facturas_emitidas WHERE nc_imputa_id IS NOT NULL)
               AND (fe.fecha_cobro IS NULL OR fe.fecha_cobro = '' OR fe.fecha_cobro > ?)
               AND COALESCE(NULLIF(fe.fecha_vencimiento,''), fe.fecha_emision) BETWEEN ? AND ?`;
      args.push(hoy, hoy, en7);
    }
    sql += ` ORDER BY fe.fecha_emision DESC`;

    return NextResponse.json(await db.all(sql, args));
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  try {
    const body = await req.json();
    const {
      cliente_id, tipo_comprobante, numero, fecha_emision, fecha_vencimiento,
      importe_neto, tipo_iva, importe_iva, importe_total, concepto, estado,
    } = body;

    if (!cliente_id || !numero || !fecha_emision || !fecha_vencimiento) {
      return NextResponse.json({ error: "Campos requeridos faltantes" }, { status: 400 });
    }

    // Verificar período
    const err = await checkPeriodoCerrado(fecha_emision);
    if (err) return NextResponse.json({ error: err }, { status: 422 });

    const result = await db.run(
      `INSERT INTO facturas_emitidas (cliente_id, tipo_comprobante, numero, fecha_emision, fecha_vencimiento, importe_neto, tipo_iva, importe_iva, importe_total, concepto, estado, vencimiento_origen)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,'documento')`,
      [cliente_id, tipo_comprobante || "A", numero, fecha_emision, fecha_vencimiento,
       importe_neto || 0, tipo_iva || "21%", importe_iva || 0, importe_total || 0,
       concepto || "", estado || "cobro_pendiente"]
    );
    const facturaId = Number(result.lastInsertRowid);

    // Asiento automático de venta
    asientoVenta(facturaId).catch(e => console.warn("asientoVenta:", e));

    return NextResponse.json({ id: String(facturaId) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
