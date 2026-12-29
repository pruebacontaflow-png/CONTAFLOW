/**
 * Excel quincenal de retenciones para la contadora (Sole). Lo usan la pantalla de retenciones (/api/retenciones/excel)
 * y el mail automático de los días 1 y 16.
 */
import db from "@/lib/db";
import * as XLSX from "xlsx";

export interface FiltroRetenciones { anio: number; mes?: number | null; quincena?: 1 | 2 | null; desde?: string | null; hasta?: string | null }

export async function excelRetenciones(f: FiltroRetenciones): Promise<{ buffer: Buffer; filas: any[]; sufijo: string }> {
  let fechaCond = `strftime('%Y', op.fecha) = ?`;
  const args: any[] = [String(f.anio)];
  if (f.mes) { fechaCond += ` AND strftime('%m', op.fecha) = ?`; args.push(String(f.mes).padStart(2, "0")); }
  if (f.quincena === 1) fechaCond += ` AND CAST(strftime('%d', op.fecha) AS INTEGER) BETWEEN 1 AND 15`;
  else if (f.quincena === 2) fechaCond += ` AND CAST(strftime('%d', op.fecha) AS INTEGER) BETWEEN 16 AND 31`;
  if (f.desde) { fechaCond += ` AND op.fecha >= ?`; args.push(f.desde); }
  if (f.hasta) { fechaCond += ` AND op.fecha <= ?`; args.push(f.hasta); }

  const rows: any[] = await db.all(
    `SELECT
       ra.id,
       (SELECT MIN(fr.fecha_emision) FROM ordenes_pago_items opi JOIN facturas_recibidas fr ON fr.id = opi.factura_id WHERE opi.orden_pago_id = op.id) as fecha_factura,
       ra.base_calculo                   as neto,
       ra.base_calculo * COALESCE((SELECT SUM(fr.importe_total) * 1.0 / NULLIF(SUM(fr.importe_neto), 0) FROM ordenes_pago_items opi JOIN facturas_recibidas fr ON fr.id = opi.factura_id WHERE opi.orden_pago_id = op.id), 1) as bruto,
       rc.descripcion                    as regimen_descripcion,
       rc.codigo_regimen                 as codigo_regimen,
       ra.alicuota                       as alicuota,
       ra.importe                        as retencion,
       op.fecha                          as fecha_pago,
       op.id                             as op_id,
       COALESCE(p.razon_social, op.nombre_en_banco, '') as proveedor,
       COALESCE(p.cuit, op.cuit_proveedor, '')          as cuit,
       COALESCE(NULLIF(ra.nro_certificado,''), NULLIF(ra.certificado_numero,''), '') as nro_certificado,
       op.numero                                         as nro_op
     FROM retenciones_aplicadas ra
     JOIN ordenes_pago op ON op.id = ra.orden_pago_id AND COALESCE(ra.anulada,0)=0
     LEFT JOIN retenciones_config rc ON rc.id = ra.config_id
     LEFT JOIN proveedores p ON p.id = op.proveedor_id
     WHERE ${fechaCond} AND op.estado IN ('emitida','pagada')
     ORDER BY op.fecha, op.id, ra.id`, args);

  let sufijo = `${f.anio}`;
  if (f.mes) sufijo += `-${String(f.mes).padStart(2, "0")}`;
  if (f.quincena) sufijo += `-Q${f.quincena}`;

  const header = ["Fecha factura", "Neto", "Bruto", "Régimen", "Código", "Alícuota %", "Retención", "Fecha pago", "Proveedor", "CUIT", "N° Certificado", "N° OP"];
  const dataRows = rows.map(r => [
    r.fecha_factura || "", Number(r.neto), Number(r.bruto), r.regimen_descripcion || r.codigo_regimen || "", r.codigo_regimen || "",
    Number(r.alicuota).toFixed(2), Number(r.retencion), r.fecha_pago || "", r.proveedor, r.cuit, r.nro_certificado, r.nro_op || "",
  ]);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([header, ...dataRows]);
  ws["!cols"] = [14, 14, 14, 36, 10, 12, 14, 14, 30, 16, 20, 14].map(w => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws, "Retenciones");
  const totRow = rows.length + 2;
  ws[`G${totRow}`] = { v: `Total retenciones: ${rows.reduce((s, r) => s + Number(r.retencion), 0).toFixed(2)}`, t: "s" };
  return { buffer: XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer, filas: rows, sufijo };
}


/**
 * Retenciones practicadas (las que ContaFlow le hace a los proveedores al pagar), con lo que necesita la contadora para revisarlas en pantalla:
 * proveedor, CUIT, facturas, OP, fecha de pago, base, régimen, importe, número de certificado y los PDF (certificado, OP, comprobante de pago, factura).
 */
export async function retencionesPracticadas(f: FiltroRetenciones): Promise<any[]> {
  let cond = `strftime('%Y', op.fecha) = ?`;
  const args: any[] = [String(f.anio)];
  if (f.mes) { cond += ` AND strftime('%m', op.fecha) = ?`; args.push(String(f.mes).padStart(2, "0")); }
  if (f.quincena === 1) cond += ` AND CAST(strftime('%d', op.fecha) AS INTEGER) BETWEEN 1 AND 15`;
  else if (f.quincena === 2) cond += ` AND CAST(strftime('%d', op.fecha) AS INTEGER) BETWEEN 16 AND 31`;
  const rows: any[] = await db.all(
    `SELECT ra.id, op.id AS op_id, op.numero AS op_numero, op.fecha AS fecha_pago,
            COALESCE(p.razon_social, op.nombre_en_banco, '') AS proveedor, COALESCE(p.cuit, op.cuit_proveedor, '') AS cuit,
            ra.base_calculo AS base, COALESCE(rc.descripcion, ra.descripcion, '') AS regimen, COALESCE(rc.codigo_regimen, ra.codigo_regimen, '') AS codigo_regimen,
            ra.alicuota, ra.importe,
            COALESCE(NULLIF(ra.nro_certificado,''), NULLIF(ra.certificado_numero,''), '') AS certificado,
            COALESCE(NULLIF(ra.certificado_path,''), '') AS certificado_path,
            COALESCE(op.tango_pdf_path,'') AS op_pdf, COALESCE(op.tango_ret_paths,'') AS ret_paths,
            COALESCE(NULLIF(op.comprobante_path,''), NULLIF(op.comprobante_paths,''), '') AS comprobante_path,
            (SELECT GROUP_CONCAT(fr.numero, ', ') FROM ordenes_pago_items opi JOIN facturas_recibidas fr ON fr.id = opi.factura_id WHERE opi.orden_pago_id = op.id AND fr.tipo_comprobante NOT LIKE 'Nota de Cr%') AS facturas,
            (SELECT COALESCE(NULLIF(fr.pdf_path,''),'') FROM ordenes_pago_items opi JOIN facturas_recibidas fr ON fr.id = opi.factura_id WHERE opi.orden_pago_id = op.id AND COALESCE(fr.pdf_path,'') <> '' LIMIT 1) AS factura_pdf
     FROM retenciones_aplicadas ra
     JOIN ordenes_pago op ON op.id = ra.orden_pago_id AND COALESCE(ra.anulada,0)=0
     LEFT JOIN retenciones_config rc ON rc.id = ra.config_id
     LEFT JOIN proveedores p ON p.id = op.proveedor_id
     WHERE ${cond} AND op.estado IN ('emitida','pagada')
     ORDER BY op.fecha, op.id, ra.id`, args);
  return rows.map(r => ({
    ...r,
    certificado_path: r.certificado_path || String(r.ret_paths).split(";")[0].trim(),
    comprobante_path: String(r.comprobante_path).split(";")[0].trim(),
  }));
}
