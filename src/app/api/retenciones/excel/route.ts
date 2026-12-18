/**
 * GET /api/retenciones/excel
 * Excel quincenal de retenciones para la contadora.
 * Columnas: Fecha factura · Neto · Bruto · Régimen · Alícuota · Retención · Fecha pago ·
 *           Proveedor · CUIT · N° Certificado · N° OP
 *
 * Query params:
 *   anio:     number (required)
 *   mes:      number (optional, 1-12)
 *   quincena: 1 | 2 (optional — 1=días 1-15, 2=días 16-31)
 *   desde:    YYYY-MM-DD (opcional, fecha de pago desde)
 *   hasta:    YYYY-MM-DD (opcional, fecha de pago hasta)
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import * as XLSX from "xlsx";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const anio      = Number(searchParams.get("anio")  || new Date().getFullYear());
  const mes       = searchParams.get("mes")       ? Number(searchParams.get("mes"))       : null;
  const quincena  = searchParams.get("quincena")  ? Number(searchParams.get("quincena"))  : null;
  const desde     = searchParams.get("desde")     || null;
  const hasta     = searchParams.get("hasta")     || null;

  // Construir filtro de fecha de pago
  let fechaCond = `strftime('%Y', op.fecha) = ?`;
  const args: any[] = [String(anio)];
  if (mes !== null) {
    fechaCond += ` AND strftime('%m', op.fecha) = ?`;
    args.push(String(mes).padStart(2, "0"));
  }
  if (quincena === 1) {
    fechaCond += ` AND CAST(strftime('%d', op.fecha) AS INTEGER) BETWEEN 1 AND 15`;
  } else if (quincena === 2) {
    fechaCond += ` AND CAST(strftime('%d', op.fecha) AS INTEGER) BETWEEN 16 AND 31`;
  }
  if (desde) { fechaCond += ` AND op.fecha >= ?`; args.push(desde); }
  if (hasta) { fechaCond += ` AND op.fecha <= ?`; args.push(hasta); }

  const rows: any[] = await db.all(
    `SELECT
       ra.id,
       -- Fecha de la primera factura asociada a la OP (representativa)
       (SELECT MIN(fr.fecha_emision)
        FROM ordenes_pago_items opi
        JOIN facturas_recibidas fr ON fr.id = opi.factura_id
        WHERE opi.orden_pago_id = op.id) as fecha_factura,
       ra.base_calculo                   as neto,
       (ra.base_calculo + COALESCE(ra.base_calculo * rc.alicuota_iva / 100.0, 0)) as bruto,
       rc.descripcion                    as regimen_descripcion,
       rc.codigo_regimen                 as codigo_regimen,
       ra.alicuota                       as alicuota,
       ra.importe                        as retencion,
       op.fecha                          as fecha_pago,
       COALESCE(p.razon_social, op.nombre_en_banco, '') as proveedor,
       COALESCE(p.cuit, op.cuit_proveedor, '')          as cuit,
       COALESCE(ra.nro_certificado, '')                  as nro_certificado,
       op.numero                                         as nro_op
     FROM retenciones_aplicadas ra
     JOIN ordenes_pago op ON op.id = ra.orden_pago_id AND COALESCE(ra.anulada,0)=0
     LEFT JOIN retenciones_config rc ON rc.id = ra.config_id
     LEFT JOIN proveedores p ON p.id = op.proveedor_id
     WHERE ${fechaCond}
       AND op.estado IN ('emitida','pagada')
     ORDER BY op.fecha, op.id, ra.id`,
    args
  );

  // Nombre de archivo
  let sufijo = `${anio}`;
  if (mes !== null) sufijo += `-${String(mes).padStart(2, "0")}`;
  if (quincena)    sufijo += `-Q${quincena}`;

  const header = [
    "Fecha factura", "Neto", "Bruto", "Régimen", "Código", "Alícuota %",
    "Retención", "Fecha pago", "Proveedor", "CUIT", "N° Certificado", "N° OP",
  ];

  const dataRows = rows.map(r => [
    r.fecha_factura || "",
    Number(r.neto),
    Number(r.bruto),
    r.regimen_descripcion || r.codigo_regimen || "",
    r.codigo_regimen || "",
    (Number(r.alicuota) * 100).toFixed(2),
    Number(r.retencion),
    r.fecha_pago || "",
    r.proveedor,
    r.cuit,
    r.nro_certificado,
    r.nro_op || "",
  ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([header, ...dataRows]);
  ws["!cols"] = [14, 14, 14, 36, 10, 12, 14, 14, 30, 16, 20, 14].map(w => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws, "Retenciones");

  // Totales al pie
  const totRow = rows.length + 2;
  ws[`G${totRow}`] = { v: `Total retenciones: ${rows.reduce((s, r) => s + Number(r.retencion), 0).toFixed(2)}`, t: "s" };

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="retenciones-${sufijo}.xlsx"`,
    },
  });
}
