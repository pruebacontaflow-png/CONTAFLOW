import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { esNC, validarNetosPorProveedor } from "@/lib/lotes-pagos-util";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  try {
    const { searchParams } = new URL(req.url);
    const tab = searchParams.get("tab") || "pendientes"; // pendientes|aprobados|ejecutados|rechazados
    const search = searchParams.get("search") || "";
    const hoy = new Date().toISOString().split("T")[0];

    let estadoWhere = "";
    if (tab === "pendientes") estadoWhere = `lp.estado IN ('borrador', 'pendiente')`;
    else if (tab === "aprobados") estadoWhere = `lp.estado = 'aprobado'`;
    else if (tab === "ejecutados" || tab === "completados") estadoWhere = `lp.estado = 'ejecutado'`;
    else if (tab === "rechazados") estadoWhere = `lp.estado = 'cancelado'`;

    const sql = `
      SELECT
        lp.*,
        COUNT(lpi.id) as cant_items,
        COUNT(DISTINCT COALESCE(CAST(COALESCE(lpi.proveedor_id, fr.proveedor_id) AS TEXT), lpi.cuit, lpi.proveedor)) as cant_proveedores,
        COALESCE(SUM(lpi.importe), 0) as total_items,
        GROUP_CONCAT(DISTINCT COALESCE(p.razon_social, '')) as proveedores_str,
        (SELECT COUNT(DISTINCT i2.op_id) FROM lotes_pago_items i2 WHERE i2.lote_id = lp.id AND i2.op_id IS NOT NULL) as ops_total,
        (SELECT COUNT(DISTINCT i2.op_id) FROM lotes_pago_items i2 JOIN ordenes_pago o2 ON o2.id = i2.op_id
           WHERE i2.lote_id = lp.id AND (COALESCE(o2.comprobante_path,'') <> '' OR COALESCE(o2.comprobante_paths,'') <> '')) as ops_con_comprobante,
        MAX(CASE WHEN fr.fecha_vencimiento < ? THEN
          CAST(julianday(?) - julianday(fr.fecha_vencimiento) AS INTEGER)
          ELSE 0 END) as dias_max_vencida
      FROM lotes_pago lp
      LEFT JOIN lotes_pago_items lpi ON lpi.lote_id = lp.id
      LEFT JOIN facturas_recibidas fr ON fr.id = lpi.factura_id
      LEFT JOIN proveedores p ON p.id = fr.proveedor_id
      ${estadoWhere ? `WHERE ${estadoWhere}` : ""}
      GROUP BY lp.id
      ORDER BY lp.fecha DESC
    `;
    let rows = await db.all(sql, [hoy, hoy]);

    if (search) {
      const q = search.toLowerCase();
      rows = rows.filter(r =>
        String(r.nombre || "").toLowerCase().includes(q) ||
        String(r.proveedores_str || "").toLowerCase().includes(q) ||
        String(r.creado_por || "").toLowerCase().includes(q) ||
        String(r.total || "").includes(q)
      );
    }

    return NextResponse.json(rows);
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const userRole = (session.user as any).role;
  const isAdmin  = userRole === "admin";
  const userId  = (session.user as any).id;
  const uRow: any = userId ? await db.get("SELECT permisos FROM usuarios WHERE id=?", [userId]) : null;
  let permisos: string[] = [];
  try { permisos = JSON.parse(uRow?.permisos || "[]"); } catch {}
  if (!isAdmin && !permisos.includes("armar_lotes")) {
    return NextResponse.json({ error: "Sin permiso para armar lotes" }, { status: 403 });
  }
  try {
    const { nombre, fecha, fecha_pago, items } = await req.json();
    if (!fecha_pago) {
      return NextResponse.json({ error: "Fecha de pago requerida" }, { status: 400 });
    }
    const fechaCreacion = fecha || new Date().toISOString().split("T")[0];
    const [yy, mm, dd] = fecha_pago.split("-");
    const nombreFinal = nombre || `Lote ${dd}.${mm}.${yy}`;

    // Las NC siempre restan: el importe se toma de la base (negativo), no de lo que mande el navegador
    for (const it of (items || [])) {
      if (!it.factura_id) continue;
      const fr: any = await db.get(`SELECT tipo_comprobante, importe_total FROM facturas_recibidas WHERE id=?`, [it.factura_id]);
      if (fr && esNC(fr.tipo_comprobante)) it.importe = -Math.abs(Number(fr.importe_total) || 0);
    }
    const errNetos = await validarNetosPorProveedor((items || []).map((i: any) => ({ factura_id: i.factura_id || null, importe: parseFloat(i.importe) || 0 })));
    if (errNetos) return NextResponse.json({ error: errNetos }, { status: 400 });

    const total = (items || []).reduce((acc: number, i: any) => acc + (parseFloat(i.importe) || 0), 0);
    const loteResult = await db.run(
      `INSERT INTO lotes_pago (nombre, fecha, fecha_pago, estado, creado_por, total) VALUES (?,?,?,?,?,?)`,
      [nombreFinal, fechaCreacion, fecha_pago, "borrador", (session.user as any).email || "", total]
    );
    const loteId = Number(loteResult.lastInsertRowid);
    for (const item of (items || [])) {
      await db.run(
        `INSERT INTO lotes_pago_items
           (lote_id, factura_id, importe, descripcion, proveedor, comprobante, cbu, cuit, fecha_factura)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [
          loteId,
          item.factura_id || null,
          parseFloat(item.importe) || 0,
          item.descripcion || "",
          item.proveedor || "",
          item.comprobante || "",
          item.cbu || "",
          item.cuit || "",
          item.fecha_factura || "",
        ]
      );
    }
    return NextResponse.json({ id: String(loteId) }, { status: 201 });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
