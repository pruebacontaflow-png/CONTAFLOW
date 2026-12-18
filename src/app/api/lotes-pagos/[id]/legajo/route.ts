/**
 * GET /api/lotes-pagos/[id]/legajo
 * PDF único con: carátula + resumen por proveedor + cada OP + retenciones
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { generarPdfOP } from "@/lib/pdf/op";
import { generarPdfRetencion } from "@/lib/pdf/retencion";
import type { EmpresaInfo } from "@/lib/pdf/base";
import {
  ContaFlowPDF, AZUL, VERDE, GRIS, GRIS_L, NEGRO, BLANCO,
  CONTENT_W, MARGIN_L, MARGIN_R, A4_H, A4_W, fmtMoneda, fmtFecha,
} from "@/lib/pdf/base";

async function param(clave: string, def: string): Promise<string> {
  const r: any = await db.get(`SELECT valor FROM parametros WHERE clave = ?`, [clave]);
  return r?.valor || def;
}

async function getEmpresa(): Promise<EmpresaInfo> {
  return {
    razonSocial: await param("empresa_razon_social", "IT CLICK VIDEO SA"),
    cuit:        await param("empresa_cuit",         "30-71475972-4"),
    domicilio:   await param("empresa_domicilio",    "Avda. del Libertador 6810-P.18"),
    localidad:   await param("empresa_localidad",    "C.A.B.A."),
    firmante:    await param("empresa_firmante",     "Lucas Jinkis"),
    cargo:       await param("empresa_firmante_cargo","Presidente"),
  };
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return new NextResponse("No autorizado", { status: 401 });

  // ── 1. Cargar lote ───────────────────────────────────────────────────────────
  const lote: any = await db.get(`SELECT * FROM lotes_pago WHERE id = ?`, [params.id]);
  if (!lote) return new NextResponse("Lote no encontrado", { status: 404 });

  const items: any[] = await db.all(
    `SELECT lpi.*,
            fr.numero AS fr_numero, fr.tipo_comprobante, fr.fecha_emision, fr.fecha_vencimiento,
            fr.importe_neto, fr.importe_iva, fr.importe_total,
            COALESCE(p.razon_social, lpi.proveedor) AS proveedor_nombre,
            p.cuit AS p_cuit,
            op.numero AS op_numero, op.id AS op_id_real,
            op.fecha AS op_fecha, op.importe_bruto, op.total_retenciones, op.importe_neto AS op_neto
     FROM lotes_pago_items lpi
     LEFT JOIN facturas_recibidas fr ON fr.id = lpi.factura_id
     LEFT JOIN proveedores p ON p.id = COALESCE(lpi.proveedor_id, fr.proveedor_id)
     LEFT JOIN ordenes_pago op ON op.id = lpi.op_id
     WHERE lpi.lote_id = ?
     ORDER BY proveedor_nombre, op.numero`,
    [params.id]
  );

  const empresa = await getEmpresa();

  // ── 2. Carátula ──────────────────────────────────────────────────────────────
  const caratulaBuilder = new ContaFlowPDF();
  await caratulaBuilder.init();
  const cp = caratulaBuilder.addPage();
  const { font, fontB } = caratulaBuilder;

  // Header
  let y = caratulaBuilder.drawHeader(cp, empresa, "LEGAJO DE PAGO");

  // Bloque título lote
  cp.drawRectangle({ x: MARGIN_L, y: y - 44, width: CONTENT_W, height: 44, color: rgb(0.93, 0.95, 0.98) });
  cp.drawText("LOTE", { x: MARGIN_L + 8, y: y - 14, size: 7.5, font: fontB, color: GRIS });
  cp.drawText(String(lote.nombre || `Lote #${lote.id}`), { x: MARGIN_L + 8, y: y - 28, size: 15, font: fontB, color: AZUL });

  const fPago = fmtFecha(lote.fecha_pago || lote.fecha || "");
  cp.drawText("FECHA DE PAGO", { x: MARGIN_R - 130, y: y - 14, size: 7.5, font: fontB, color: GRIS });
  cp.drawText(fPago, { x: MARGIN_R - 130, y: y - 28, size: 13, font: fontB, color: NEGRO });
  y -= 56;

  // Info del lote
  const rows = [
    ["Armado por:",   lote.enviado_a_aprobar_por || lote.creado_por || "—"],
    ["Fecha armado:", fmtFecha(lote.enviado_a_aprobar_en?.split("T")[0] || lote.fecha || "")],
    ["Aprobado por:", lote.aprobado_por || "—"],
    ["Fecha aprobación:", fmtFecha(lote.aprobado_en?.split("T")[0] || "")],
    ["Estado:", String(lote.estado || "").toUpperCase()],
  ];
  for (const [lbl, val] of rows) {
    cp.drawText(lbl, { x: MARGIN_L, y, size: 8.5, font: fontB, color: GRIS });
    cp.drawText(val, { x: MARGIN_L + 130, y, size: 8.5, font, color: NEGRO });
    y -= 14;
  }
  y -= 8;

  // Totales del lote
  // Una OP puede tener varios ítems (facturas y NC del mismo proveedor): sus totales se suman una sola vez por OP
  const opsUnicas = new Map<number, any>();
  for (const i of items) if (i.op_id != null && !opsUnicas.has(Number(i.op_id))) opsUnicas.set(Number(i.op_id), i);
  const opsLista = Array.from(opsUnicas.values());
  const totalRets  = opsLista.reduce((s, i) => s + (Number(i.total_retenciones) || 0), 0);
  const totalNeto  = opsLista.reduce((s, i) => s + (Number(i.op_neto) || 0), 0);
  const totalItems2 = items.reduce((s, i) => s + (Number(i.importe) || 0), 0);
  const totalBruto = totalItems2;

  cp.drawRectangle({ x: MARGIN_L, y: y - 54, width: CONTENT_W, height: 54, color: GRIS_L });
  cp.drawText("RESUMEN GENERAL", { x: MARGIN_L + 8, y: y - 12, size: 7.5, font: fontB, color: GRIS });
  const cols3 = [
    ["TOTAL FACTURAS", fmtMoneda(totalItems2 || totalBruto)],
    ["RETENCIONES", fmtMoneda(totalRets)],
    ["NETO A PAGAR", fmtMoneda(totalNeto || totalBruto - totalRets)],
  ];
  cols3.forEach(([lbl, val], i) => {
    const cx = MARGIN_L + 8 + i * (CONTENT_W / 3);
    cp.drawText(lbl, { x: cx, y: y - 26, size: 7, font: fontB, color: GRIS });
    cp.drawText(val, { x: cx, y: y - 40, size: 11, font: fontB, color: AZUL });
  });
  y -= 68;

  // Tabla resumen por proveedor
  cp.drawText("DETALLE POR PROVEEDOR", { x: MARGIN_L, y, size: 8, font: fontB, color: NEGRO });
  y -= 4;
  cp.drawLine({ start: { x: MARGIN_L, y }, end: { x: MARGIN_R, y }, thickness: 0.4, color: AZUL });
  y -= 14;

  // Agrupar por proveedor
  const porProv = new Map<string, { nombre: string; ops: Set<string>; total: number; rets: number }>();
  for (const it of items) {
    const prov = String(it.proveedor_nombre || it.proveedor || "Sin proveedor");
    if (!porProv.has(prov)) porProv.set(prov, { nombre: prov, ops: new Set(), total: 0, rets: 0 });
    const e = porProv.get(prov)!;
    e.total += Number(it.importe) || 0;
    // La retención es de la OP: se cuenta la primera vez que aparece su número
    if (it.op_numero && !e.ops.has(it.op_numero)) e.rets += Number(it.total_retenciones) || 0;
    if (it.op_numero) e.ops.add(it.op_numero);
  }

  const headerCols = [
    { x: MARGIN_L,       w: 220, lbl: "PROVEEDOR" },
    { x: MARGIN_L + 220, w: 80,  lbl: "N° OPs" },
    { x: MARGIN_L + 300, w: 100, lbl: "TOTAL BRUTO" },
    { x: MARGIN_L + 400, w: 80,  lbl: "RETENCIONES" },
    { x: MARGIN_L + 480, w: CONTENT_W - 480, lbl: "NETO" },
  ];
  cp.drawRectangle({ x: MARGIN_L, y: y - 16, width: CONTENT_W, height: 16, color: AZUL });
  for (const col of headerCols) {
    cp.drawText(col.lbl, { x: col.x + 4, y: y - 11, size: 6.5, font: fontB, color: BLANCO });
  }
  y -= 16;

  let altRow = false;
  for (const prov of Array.from(porProv.values())) {
    if (y < 80) break;
    if (altRow) cp.drawRectangle({ x: MARGIN_L, y: y - 14, width: CONTENT_W, height: 14, color: GRIS_L });
    cp.drawText(prov.nombre.slice(0, 38), { x: MARGIN_L + 4, y: y - 10, size: 7.5, font, color: NEGRO });
    cp.drawText(String(Array.from(prov.ops).length), { x: MARGIN_L + 224, y: y - 10, size: 7.5, font, color: NEGRO });
    cp.drawText(fmtMoneda(prov.total), { x: MARGIN_L + 304, y: y - 10, size: 7.5, font, color: NEGRO });
    cp.drawText(fmtMoneda(prov.rets),  { x: MARGIN_L + 404, y: y - 10, size: 7.5, font, color: NEGRO });
    cp.drawText(fmtMoneda(prov.total - prov.rets), { x: MARGIN_L + 484, y: y - 10, size: 7.5, font, color: NEGRO });
    y -= 14;
    altRow = !altRow;
  }

  caratulaBuilder.drawFooter(cp, 1, 1);
  const caratulaPdf = await caratulaBuilder.doc.save();

  // ── 3. Mergear carátula + OPs individuales ───────────────────────────────────
  const merged = await PDFDocument.create();

  const mergeIn = async (bytes: Uint8Array) => {
    const doc = await PDFDocument.load(bytes);
    const copied = await merged.copyPages(doc, doc.getPageIndices());
    copied.forEach(p => merged.addPage(p));
  };

  await mergeIn(caratulaPdf);

  // Cargar OPs únicas asociadas al lote
  const opIdsEnLote = Array.from(new Set(items.map(i => i.op_id_real).filter(Boolean)));

  for (const opId of opIdsEnLote) {
    const op: any = await db.get(
      `SELECT op.*, COALESCE(p.razon_social, op.nombre_en_banco) AS proveedor,
              COALESCE(p.cuit, op.cuit_proveedor) AS cuit,
              p.direccion, p.codigo_proveedor, p.cbu,
              p.condicion_iva, p.condicion_ganancias, p.nro_iibb, p.jurisdiccion_iibb,
              p.exento_ganancias, p.exento_iibb,
              p.exclusion_ganancias_cert, p.exclusion_ganancias_pct,
              p.exclusion_ganancias_desde, p.exclusion_ganancias_hasta
       FROM ordenes_pago op
       LEFT JOIN proveedores p ON p.id = op.proveedor_id
       WHERE op.id = ?`,
      [opId]
    );
    if (!op) continue;

    const opItems: any[] = await db.all(
      `SELECT i.importe, i.descripcion, f.tipo_comprobante, f.punto_venta, f.numero,
              f.fecha_vencimiento, f.fecha_emision, f.importe_total
       FROM ordenes_pago_items i
       LEFT JOIN facturas_recibidas f ON f.id = i.factura_id
       WHERE i.orden_pago_id = ? ORDER BY i.id`,
      [op.id]
    );
    const opRets: any[] = await db.all(
      `SELECT ra.*, rc.descripcion AS descripcion_config
       FROM retenciones_aplicadas ra
       LEFT JOIN retenciones_config rc ON rc.id = ra.config_id
       WHERE ra.orden_pago_id = ? AND COALESCE(ra.anulada,0)=0 ORDER BY ra.id`,
      [op.id]
    );

    // PDF de la OP
    const opPdf = await generarPdfOP(op, opItems, opRets.map(r => ({
      ...r,
      descripcion: r.descripcion || r.descripcion_config || r.tipo || "",
    })), empresa);
    await mergeIn(opPdf);

    // PDF de retenciones (si hay)
    if (opRets.length > 0) {
      const retPdf = await generarPdfRetencion(op, opRets.map(r => ({
        ...r,
        descripcion: r.descripcion || r.descripcion_config || r.tipo || "",
        fecha: op.fecha,
        cuit_retenido: op.cuit,
        retenido: op.proveedor,
      })), empresa);
      await mergeIn(retPdf);
    }
  }

  const pdfBytes = await merged.save();

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="legajo-lote-${params.id}.pdf"`,
    },
  });
}
