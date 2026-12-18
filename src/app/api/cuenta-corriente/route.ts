/**
 * GET /api/cuenta-corriente?tipo=proveedor|cliente
 * Cuenta corriente por comprobante: saldo = facturas − notas de crédito − pagos (OP) o cobros (recibos).
 * Las OP y los recibos no son deuda: se muestran como lo que canceló cada comprobante.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export const dynamic = "force-dynamic";

const redondear = (n: number) => Math.round(n * 100) / 100;
const urlPdf = (p: unknown) =>
  p ? `/api/pdf/${String(p).replace(/^facturas-pdf\//, "").split("/").map(encodeURIComponent).join("/")}` : null;

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const esCliente = new URL(req.url).searchParams.get("tipo") === "cliente";

  const facturas: any[] = await db.all(
    esCliente
      ? `SELECT f.id, f.cliente_id AS entidad_id, c.razon_social, c.cuit, f.tipo_comprobante, f.punto_venta, f.numero, f.fecha_emision,
                f.fecha_vencimiento, f.importe_total, f.moneda, f.estado, COALESCE(f.estado_cobro,'') AS nota, f.pdf_path,
                f.fecha_cobro AS fecha_cancelacion, NULL AS lote
         FROM facturas_emitidas f JOIN clientes c ON c.id = f.cliente_id
         WHERE f.estado NOT IN ('anulada','rechazada') ORDER BY f.fecha_emision, f.id`
      : `SELECT f.id, f.proveedor_id AS entidad_id, p.razon_social, p.cuit, f.tipo_comprobante, f.punto_venta, f.numero, f.fecha_emision,
                f.fecha_vencimiento, f.importe_total, f.moneda, f.estado, COALESCE(f.estado_pago,'') AS nota, f.pdf_path, f.credito_interno,
                f.fecha_pago AS fecha_cancelacion,
                (SELECT l.nombre FROM lotes_pago_items li JOIN lotes_pago l ON l.id = li.lote_id
                  WHERE li.factura_id = f.id AND l.estado IN ('borrador','pendiente','aprobado') LIMIT 1) AS lote
         FROM facturas_recibidas f JOIN proveedores p ON p.id = f.proveedor_id
         WHERE f.estado NOT IN ('anulada','anulada_nc','rechazada') AND NOT (COALESCE(f.es_interna,0)=1 AND f.estado='pendiente_revision')
         ORDER BY f.fecha_emision, f.id`
  );

  // Ítem en 0 = el comprobante se canceló completo (así vienen las OP históricas)
  const cancelaciones: any[] = await db.all(
    esCliente
      ? `SELECT i.factura_id, r.id, r.numero, CASE WHEN i.importe=0 THEN f.importe_total ELSE i.importe END AS importe
         FROM recibos_cobro_items i JOIN recibos_cobro r ON r.id = i.recibo_id JOIN facturas_emitidas f ON f.id = i.factura_id`
      : `SELECT i.factura_id, o.id, o.numero, CASE WHEN i.importe=0 THEN f.importe_total ELSE i.importe END AS importe
         FROM ordenes_pago_items i JOIN ordenes_pago o ON o.id = i.orden_pago_id AND o.estado='pagada'
         JOIN facturas_recibidas f ON f.id = i.factura_id`
  );
  const porFactura = new Map<number, any[]>();
  for (const c of cancelaciones) {
    const k = Number(c.factura_id);
    if (!porFactura.has(k)) porFactura.set(k, []);
    porFactura.get(k)!.push({ id: Number(c.id), numero: c.numero, importe: Number(c.importe) });
  }

  const hoy = new Date().toISOString().slice(0, 10);
  const entidades = new Map<number, any>();
  for (const f of facturas) {
    const id = Number(f.entidad_id);
    let e = entidades.get(id);
    if (!e) {
      e = { id, nombre: f.razon_social, cuit: f.cuit, saldo: 0, saldo_usd: 0, corriente: 0, vencida_30: 0, vencida_60: 0, vencida_90: 0, vencida_mas: 0, facturas: [] };
      entidades.set(id, e);
    }
    const total = Number(f.importe_total);
    const cancela = porFactura.get(Number(f.id)) || [];
    const pagado = redondear(cancela.reduce((s, c) => s + Math.abs(c.importe), 0));
    const cerrada = ["pagada", "cobrada", "nc_aplicada"].includes(f.estado);
    const saldo = cerrada ? 0 : redondear(Math.sign(total || 1) * Math.max(Math.abs(total) - Number(f.credito_interno || 0) - pagado, 0));
    const vto = f.fecha_vencimiento || f.fecha_emision;
    const dias = vto ? Math.round((Date.parse(hoy) - Date.parse(vto)) / 86400000) : 0;
    const moneda = f.moneda || "ARS";

    if (saldo !== 0) {
      if (moneda !== "ARS") e.saldo_usd = redondear(e.saldo_usd + saldo);
      else {
        e.saldo = redondear(e.saldo + saldo);
        // Las notas de crédito sin aplicar restan del tramo corriente
        const tramo = saldo < 0 || dias <= 0 ? "corriente" : dias <= 30 ? "vencida_30" : dias <= 60 ? "vencida_60" : dias <= 90 ? "vencida_90" : "vencida_mas";
        e[tramo] = redondear(e[tramo] + saldo);
      }
    }
    e.facturas.push({
      id: Number(f.id), tipo_comprobante: f.tipo_comprobante, punto_venta: f.punto_venta, numero: f.numero,
      fecha_emision: f.fecha_emision, fecha_vencimiento: f.fecha_vencimiento, total, moneda, saldo, dias,
      pagado: cerrada ? Math.abs(total) - Number(f.credito_interno || 0) : pagado, credito: Number(f.credito_interno || 0), abierta: saldo !== 0, estado: f.estado, nota: f.nota,
      fecha_cancelacion: f.fecha_cancelacion, cancelaciones: cancela, lote: f.lote, pdf: urlPdf(f.pdf_path),
    });
  }

  return NextResponse.json(Array.from(entidades.values()).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es")));
}
