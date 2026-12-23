/** GET /api/retenciones-sufridas — retenciones que hicieron los clientes al cobrar: certificados cargados, clasificadas por Tango y certificados a pedir. */
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

const FACT = `(SELECT group_concat(f.tipo_comprobante || ' ' || f.punto_venta || '-' || f.numero, ', ') FROM recibos_cobro_items i JOIN facturas_emitidas f ON f.id=i.factura_id WHERE i.recibo_id=r.id)`;

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const base = `SELECT s.id, s.tipo, s.certificado_numero, s.fecha, s.importe, s.certificado_path, s.fuente, s.observaciones, s.cuenta_codigo,
                       r.id AS recibo_id, r.numero AS recibo, c.razon_social AS cliente, ${FACT} AS facturas
                FROM retenciones_sufridas s JOIN recibos_cobro r ON r.id=s.recibo_id AND COALESCE(r.anulado,0)=0 JOIN clientes c ON c.id=r.cliente_id`;
  const certificados = await db.all(`${base} WHERE COALESCE(s.certificado_path,'')<>'' ORDER BY s.fecha, s.id`);
  const informadas = await db.all(`${base} WHERE COALESCE(s.certificado_path,'')='' AND COALESCE(s.fuente,'') NOT LIKE 'Tango%' AND s.importe>0 ORDER BY s.fecha, s.id`);
  const tango = await db.all(`${base} WHERE COALESCE(s.fuente,'') LIKE 'Tango%' AND s.importe>0 ORDER BY s.fecha, s.id`);
  // Certificados a pedir: lo que el cliente retuvo y todavía no tiene certificado (queda en 11413 hasta que llegue)
  const a_pedir = await db.all(
    `SELECT r.id AS recibo_id, r.numero AS recibo, r.fecha, r.diferencia AS importe, r.numero_tango, c.id AS cliente_id, c.razon_social AS cliente, ${FACT} AS facturas
     FROM recibos_cobro r JOIN clientes c ON c.id=r.cliente_id
     WHERE COALESCE(r.anulado,0)=0 AND COALESCE(r.diferencia,0)>0.01 ORDER BY c.razon_social, r.fecha, r.id`);
  const porCliente: Record<string, { cliente: string; cantidad: number; importe: number }> = {};
  for (const x of a_pedir as any[]) { const k = x.cliente; (porCliente[k] ||= { cliente: k, cantidad: 0, importe: 0 }); porCliente[k].cantidad++; porCliente[k].importe += Number(x.importe); }
  // Retenciones cargadas a nivel de recibo de Tango (como en Tango), sin factura única: Ro las revisa una por una
  const por_recibo_tango = await db.all(
    `SELECT s.id, s.tipo, s.fecha, s.importe, s.cuenta_codigo, s.recibo_tango, s.cliente_texto, s.leyenda, s.observaciones
     FROM retenciones_sufridas s WHERE COALESCE(s.recibo_id,0)=0 AND COALESCE(s.recibo_tango,'')<>'' AND s.importe>0 ORDER BY s.fecha, s.recibo_tango, s.id`);
  return NextResponse.json({ por_recibo_tango, certificados, informadas, tango, a_pedir, por_cliente: Object.values(porCliente).sort((a, b) => b.importe - a.importe) });
}
