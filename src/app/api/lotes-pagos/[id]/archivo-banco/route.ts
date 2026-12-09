import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

// Genera un CSV genérico con los pagos del lote para transferencia masiva.
// Formato pendiente: ver docs/decisiones-pendientes.md sección "Archivo banco Credicoop".
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return new NextResponse("No autorizado", { status: 401 });

  const lote: any = await db.get(`SELECT * FROM lotes_pago WHERE id = ?`, [params.id]);
  if (!lote) return new NextResponse("Lote no encontrado", { status: 404 });
  if (!["aprobado", "ejecutado"].includes(lote.estado)) {
    return new NextResponse("El lote debe estar aprobado o ejecutado", { status: 400 });
  }

  // Obtener items agrupados por proveedor (una OP por proveedor)
  const rows: any[] = await db.all(
    `SELECT
       COALESCE(op.numero, '') AS nro_op,
       COALESCE(op.cuit_proveedor, lpi.cuit, '') AS cuit,
       COALESCE(p.razon_social, op.nombre_en_banco, lpi.proveedor, '') AS razon_social,
       COALESCE(p.cbu, lpi.cbu, '') AS cbu,
       COALESCE(op.importe_neto, lpi.importe, 0) AS importe_neto,
       lote.fecha_pago AS fecha_pago,
       GROUP_CONCAT(COALESCE(fr.numero, lpi.comprobante, ''), ' / ') AS facturas
     FROM lotes_pago_items lpi
     JOIN lotes_pago lote ON lote.id = lpi.lote_id
     LEFT JOIN ordenes_pago op ON op.id = lpi.op_id
     LEFT JOIN proveedores p ON p.id = COALESCE(lpi.proveedor_id, op.proveedor_id)
     LEFT JOIN facturas_recibidas fr ON fr.id = lpi.factura_id
     WHERE lpi.lote_id = ?
     GROUP BY lpi.op_id, lpi.cuit, lpi.proveedor`,
    [params.id]
  );

  const lines: string[] = [
    "CUIT;Razon Social;CBU;Importe Neto;Fecha Pago;Nro OP;Facturas",
  ];

  for (const r of rows) {
    const importe = Number(r.importe_neto).toFixed(2).replace(".", ",");
    const cells = [
      `"${r.cuit}"`,
      `"${r.razon_social}"`,
      `"${r.cbu}"`,
      `"${importe}"`,
      `"${r.fecha_pago || ""}"`,
      `"${r.nro_op}"`,
      `"${r.facturas || ""}"`,
    ];
    lines.push(cells.join(";"));
  }

  const csv = lines.join("\r\n");
  const nombre = `Lote_${lote.nombre.replace(/[^a-zA-Z0-9_.-]/g, "_")}_banco.csv`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nombre}"`,
    },
  });
}
