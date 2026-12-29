import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const fechaPago = searchParams.get("fecha_pago");
  if (!fechaPago) return NextResponse.json({ error: "Falta fecha_pago" }, { status: 400 });

  // Facturas pendientes (excluir NCs, anuladas, "NO PAGAR" y las ya incluidas en un lote vigente)
  const facturas: any[] = await db.all(
    `SELECT
       fr.id,
       fr.proveedor_id,
       COALESCE(p.razon_social, fr.cuit_emisor) AS proveedor,
       fr.tipo_comprobante,
       fr.punto_venta,
       fr.numero,
       fr.fecha_emision,
       fr.fecha_vencimiento,
       fr.importe_total - COALESCE(fr.credito_interno,0) AS importe_total,
       fr.importe_neto,
       fr.concepto,
       fr.moneda,
       p.cbu,
       p.cuit                      AS cuit_proveedor,
       p.codigo_proveedor,
       CASE WHEN fr.fecha_vencimiento < date('now') THEN 1 ELSE 0 END AS vencida,
       COALESCE(fr.proyecto,'') AS proyecto,
       CASE WHEN upper(COALESCE(p.razon_social,'')) LIKE '%LIBERO CONTENIDOS%' THEN 'SE PAGA DESDE EL BCO LBO' ELSE '' END AS nota
     FROM facturas_recibidas fr
     LEFT JOIN proveedores p ON p.id = fr.proveedor_id
     WHERE fr.estado = 'pendiente_pago'
       AND COALESCE(fr.estado_pago, '') NOT IN ('NO PAGAR')
       AND COALESCE(fr.estado_pago, '') NOT LIKE 'Diferencia a definir%'
       AND fr.id NOT IN (
         SELECT lpi.factura_id FROM lotes_pago_items lpi
         JOIN lotes_pago lp ON lp.id = lpi.lote_id
         WHERE lp.estado IN ('borrador','pendiente','aprobado') AND lpi.factura_id IS NOT NULL
       )
       AND fr.tipo_comprobante NOT LIKE 'Nota de Cr%'
       AND fr.tipo_comprobante NOT LIKE 'NC%'
       AND fr.fecha_vencimiento <= ?
       AND (fr.moneda IS NULL OR fr.moneda = '' OR fr.moneda = 'ARS')
       -- Reglas de Ro: CROSSLATAM LLC nunca entra, y hay proveedores que dejan de entrar en los lotes desde una fecha
       AND upper(COALESCE(p.razon_social,'')) NOT LIKE '%CROSSLATAM%'
       AND (COALESCE(p.excluir_lote_desde,'') = '' OR ? < p.excluir_lote_desde)
     ORDER BY proyecto ASC, fr.fecha_emision ASC, fr.fecha_vencimiento ASC, proveedor ASC`,
    [fechaPago, fechaPago]
  );

  // NCs pendientes (a favor del cliente, reducen lo que se le paga al proveedor)
  const notasCredito: any[] = await db.all(
    `SELECT
       fr.id,
       fr.proveedor_id,
       COALESCE(p.razon_social, fr.cuit_emisor) AS proveedor,
       fr.tipo_comprobante,
       fr.numero,
       fr.fecha_emision,
       fr.importe_total,
       fr.concepto,
       fr.nc_imputa_id
     FROM facturas_recibidas fr
     LEFT JOIN proveedores p ON p.id = fr.proveedor_id
     WHERE fr.estado = 'pendiente_pago'
       AND fr.nc_imputa_id IS NULL
       AND fr.id NOT IN (
         SELECT lpi.factura_id FROM lotes_pago_items lpi
         JOIN lotes_pago lp ON lp.id = lpi.lote_id
         WHERE lp.estado IN ('borrador','pendiente','aprobado') AND lpi.factura_id IS NOT NULL
       )
       AND (fr.tipo_comprobante LIKE 'Nota de Cr%' OR fr.tipo_comprobante LIKE 'NC%')
       AND (fr.moneda IS NULL OR fr.moneda = '' OR fr.moneda = 'ARS')`,
    []
  );

  const total = facturas.reduce((s, f) => s + (Number(f.importe_total) || 0), 0);
  return NextResponse.json({ facturas, notasCredito, total });
}
