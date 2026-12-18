/**
 * GET /api/arca-reporte
 * Reporte ARCA vs contabilidad usando datos internos:
 * - Facturas emitidas: CON cae = declaradas a ARCA; SIN cae = no declaradas
 * - Facturas recibidas: las que tienen cae = el proveedor las declaró
 *   (el sistema no tiene el archivo ARCA de compras, solo lo que se cargó manualmente)
 * - export=excel → devuelve XLSX con dos hojas
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import * as XLSX from "xlsx";

function fmtMoneda(n: number) {
  return Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
  }

  const sp = req.nextUrl.searchParams;
  const exportExcel = sp.get("export") === "excel";
  const periodo = sp.get("periodo") || "";
  if (periodo && !/^\d{4}-\d{2}$/.test(periodo)) {
    return NextResponse.json({ error: "Período inválido (use AAAA-MM)" }, { status: 400 });
  }

  // Filtro por período con parámetro (nunca concatenar texto del pedido en el SQL)
  const whereFE = periodo ? "AND substr(fe.fecha_emision, 1, 7) = ?" : "";
  const whereFR = periodo ? "AND substr(fr.fecha_emision, 1, 7) = ?" : "";
  const pArgs = periodo ? [periodo] : [];

  // ── Facturas emitidas ────────────────────────────────────────────────────────
  const feConCAE: any[] = await db.all(
    `SELECT fe.id, fe.tipo_comprobante, fe.numero, fe.fecha_emision, fe.fecha_vencimiento,
            fe.importe_neto, fe.importe_iva, fe.importe_total, fe.cae, fe.vencimiento_cae,
            fe.estado, cl.razon_social AS cliente
     FROM facturas_emitidas fe
     LEFT JOIN clientes cl ON cl.id = fe.cliente_id
     WHERE fe.estado NOT IN ('anulada')
       AND fe.cae != '' AND fe.cae IS NOT NULL ${whereFE}
     ORDER BY fe.fecha_emision DESC`,
    pArgs
  );

  const feSinCAE: any[] = await db.all(
    `SELECT fe.id, fe.tipo_comprobante, fe.numero, fe.fecha_emision, fe.fecha_vencimiento,
            fe.importe_neto, fe.importe_iva, fe.importe_total, fe.cae, fe.vencimiento_cae,
            fe.estado, cl.razon_social AS cliente
     FROM facturas_emitidas fe
     LEFT JOIN clientes cl ON cl.id = fe.cliente_id
     WHERE fe.estado NOT IN ('anulada')
       AND (fe.cae = '' OR fe.cae IS NULL) ${whereFE}
     ORDER BY fe.fecha_emision DESC`,
    pArgs
  );

  // ── Facturas recibidas con CAE (declaradas por proveedor) ────────────────────
  const frConCAE: any[] = await db.all(
    `SELECT fr.id, fr.tipo_comprobante, fr.numero, fr.fecha_emision, fr.fecha_vencimiento,
            fr.importe_neto, fr.importe_iva, fr.importe_total, fr.cae, fr.vencimiento_cae,
            fr.cuit_emisor, fr.estado, p.razon_social AS proveedor
     FROM facturas_recibidas fr
     LEFT JOIN proveedores p ON p.id = fr.proveedor_id
     WHERE COALESCE(fr.es_interna,0)=0 AND fr.estado NOT IN ('anulada','anulada_nc','rechazada')
       AND fr.cae != '' AND fr.cae IS NOT NULL ${whereFR}
     ORDER BY fr.fecha_emision DESC`,
    pArgs
  );

  const frSinCAE: any[] = await db.all(
    `SELECT fr.id, fr.tipo_comprobante, fr.numero, fr.fecha_emision, fr.fecha_vencimiento,
            fr.importe_neto, fr.importe_iva, fr.importe_total, fr.cae, fr.vencimiento_cae,
            fr.cuit_emisor, fr.estado, p.razon_social AS proveedor
     FROM facturas_recibidas fr
     LEFT JOIN proveedores p ON p.id = fr.proveedor_id
     WHERE COALESCE(fr.es_interna,0)=0 AND fr.estado NOT IN ('anulada','anulada_nc','rechazada')
       AND (fr.cae = '' OR fr.cae IS NULL) ${whereFR}
     ORDER BY fr.fecha_emision DESC`,
    pArgs
  );

  // Contraparte contable: comprobantes vigentes sin asiento (el período es el mismo)
  const feSinAsiento: any = await db.get(
    `SELECT COUNT(*) n, COALESCE(SUM(fe.importe_total),0) t FROM facturas_emitidas fe
     WHERE fe.estado NOT IN ('anulada') ${whereFE}
       AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fe.id AND a.referencia_tipo='factura_emitida' AND a.tipo<>'cobro' AND a.reversa_de IS NULL AND a.reversado_por IS NULL)`, pArgs);
  const frSinAsiento: any = await db.get(
    `SELECT COUNT(*) n, COALESCE(SUM(fr.importe_total),0) t FROM facturas_recibidas fr
     WHERE COALESCE(fr.es_interna,0)=0 AND fr.estado NOT IN ('anulada','anulada_nc','rechazada') ${whereFR}
       AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fr.id AND a.referencia_tipo='factura_recibida' AND a.reversa_de IS NULL AND a.reversado_por IS NULL)`, pArgs);

  const resumen = {
    fe_total: feConCAE.length + feSinCAE.length,
    fe_con_cae: feConCAE.length,
    fe_sin_cae: feSinCAE.length,
    fe_total_importe: feConCAE.reduce((s, f) => s + Number(f.importe_total || 0), 0)
                    + feSinCAE.reduce((s, f) => s + Number(f.importe_total || 0), 0),
    fr_total: frConCAE.length + frSinCAE.length,
    fr_con_cae: frConCAE.length,
    fr_sin_cae: frSinCAE.length,
    fr_total_importe: Math.round((frConCAE.reduce((s, f) => s + Number(f.importe_total || 0), 0)
                    + frSinCAE.reduce((s, f) => s + Number(f.importe_total || 0), 0)) * 100) / 100,
    fe_sin_asiento: Number(feSinAsiento?.n || 0),
    fe_sin_asiento_importe: Number(feSinAsiento?.t || 0),
    fr_sin_asiento: Number(frSinAsiento?.n || 0),
    fr_sin_asiento_importe: Number(frSinAsiento?.t || 0),
  };

  if (!exportExcel) {
    return NextResponse.json({ resumen, fe_con_cae: feConCAE, fe_sin_cae: feSinCAE, fr_con_cae: frConCAE, fr_sin_cae: frSinCAE });
  }

  // ── Excel ────────────────────────────────────────────────────────────────────
  const wb = XLSX.utils.book_new();

  const feHeader = ["ID", "Tipo", "Número", "Fecha", "Cliente", "Neto", "IVA", "Total", "CAE", "Vto CAE", "Estado"];
  const feToRow = (f: any) => [
    f.id, f.tipo_comprobante, f.numero, f.fecha_emision, f.cliente || "",
    Number(f.importe_neto || 0), Number(f.importe_iva || 0), Number(f.importe_total || 0),
    f.cae || "", f.vencimiento_cae || "", f.estado || "",
  ];

  const wsFeConCAE = XLSX.utils.aoa_to_sheet([feHeader, ...feConCAE.map(feToRow)]);
  const wsFeSinCAE = XLSX.utils.aoa_to_sheet([feHeader, ...feSinCAE.map(feToRow)]);

  const frHeader = ["ID", "Tipo", "Número", "Fecha", "Proveedor", "CUIT", "Neto", "IVA", "Total", "CAE", "Vto CAE", "Estado"];
  const frToRow = (f: any) => [
    f.id, f.tipo_comprobante, f.numero, f.fecha_emision, f.proveedor || "", f.cuit_emisor || "",
    Number(f.importe_neto || 0), Number(f.importe_iva || 0), Number(f.importe_total || 0),
    f.cae || "", f.vencimiento_cae || "", f.estado || "",
  ];

  const wsFrConCAE = XLSX.utils.aoa_to_sheet([frHeader, ...frConCAE.map(frToRow)]);
  const wsFrSinCAE = XLSX.utils.aoa_to_sheet([frHeader, ...frSinCAE.map(frToRow)]);

  const resumenRows = [
    ["Reporte ARCA vs Sistema ContaFlow", "", new Date().toLocaleString("es-AR")],
    [""],
    ["FACTURAS EMITIDAS (ventas)"],
    ["Total en sistema", resumen.fe_total],
    ["Con CAE (declaradas a ARCA)", resumen.fe_con_cae],
    ["Sin CAE (no declaradas / pendientes)", resumen.fe_sin_cae],
    ["Importe total", resumen.fe_total_importe],
    ["Sin asiento contable (cantidad / importe)", resumen.fe_sin_asiento, resumen.fe_sin_asiento_importe],
    [""],
    ["FACTURAS RECIBIDAS (compras)"],
    ["Total en sistema", resumen.fr_total],
    ["Con CAE del proveedor", resumen.fr_con_cae],
    ["Sin CAE informado", resumen.fr_sin_cae],
    ["Importe total", resumen.fr_total_importe],
    ["Sin asiento contable (cantidad / importe)", resumen.fr_sin_asiento, resumen.fr_sin_asiento_importe],
  ];
  const wsResumen = XLSX.utils.aoa_to_sheet(resumenRows);

  XLSX.utils.book_append_sheet(wb, wsResumen, "Resumen");
  XLSX.utils.book_append_sheet(wb, wsFeConCAE, "FE con CAE");
  XLSX.utils.book_append_sheet(wb, wsFeSinCAE, "FE sin CAE");
  XLSX.utils.book_append_sheet(wb, wsFrConCAE, "FR con CAE");
  XLSX.utils.book_append_sheet(wb, wsFrSinCAE, "FR sin CAE");

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const fname = `arca-contabilidad${periodo ? `-${periodo}` : ""}-${new Date().toISOString().slice(0, 10)}.xlsx`;

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fname}"`,
    },
  });
}
