import db from "@/lib/db";
import { chequesParaLinea } from "@/lib/cheques-recibidos";

export type Propuesta =
  | { tipo: "recibo"; linea_id: number; fecha: string; importe: number; descripcion: string; factura_id: number; factura: string; cliente: string; texto: string }
  | { tipo: "deposito_cheque"; linea_id: number; fecha: string; importe: number; descripcion: string; cheque_id: number; cheque: string; cliente: string; texto: string }
  | { tipo: "lote"; linea_id: number; fecha: string; importe: number; descripcion: string; lote_id: number; lote: string; texto: string };

const dias = (a: string, b: string) => Math.abs(Math.round((new Date(a).getTime() - new Date(b).getTime()) / 86400000));

/**
 * Lo que el sistema propone al conciliar un extracto (nunca lo hace solo):
 *  - un crédito que coincide con una factura emitida pendiente de cobro → generar el recibo
 *  - un crédito que coincide con un cheque de terceros en cartera → registrar su depósito (cartera → banco)
 *  - un débito que coincide con un lote aprobado (total, o lo que se le paga a un proveedor del lote) → ejecutar el lote
 */
export async function propuestasDeExtracto(extractoId: number): Promise<Propuesta[]> {
  const lineas: any[] = await db.all(
    `SELECT id, fecha, descripcion, debito, credito, referencia_tipo FROM extractos_lineas
     WHERE extracto_id=? AND (conciliado=0 OR referencia_tipo='factura_emitida')`, [extractoId]);
  const facturas: any[] = await db.all(
    `SELECT f.id, f.numero, f.tipo_comprobante, f.fecha_emision, f.importe_total, f.moneda, c.razon_social AS cliente
     FROM facturas_emitidas f JOIN clientes c ON c.id=f.cliente_id WHERE f.estado IN ('cobro_pendiente','vencida')`);
  const lotes: any[] = await db.all(`SELECT id, nombre, total, fecha_pago, fecha FROM lotes_pago WHERE estado='aprobado'`);
  const gruposLote = new Map<number, number[]>();
  for (const l of lotes) {
    const g: any[] = await db.all(
      `SELECT COALESCE(lpi.proveedor_id, fr.proveedor_id, 0) AS prov, SUM(lpi.importe) AS bruto
       FROM lotes_pago_items lpi LEFT JOIN facturas_recibidas fr ON fr.id=lpi.factura_id WHERE lpi.lote_id=? GROUP BY 1`, [l.id]);
    gruposLote.set(Number(l.id), g.map(x => Number(x.bruto)));
  }
  const usadasFact = new Set<number>(), usadosLote = new Set<number>(), usadosCheque = new Set<number>();
  const out: Propuesta[] = [];
  for (const ln of lineas) {
    if (Number(ln.credito) > 0) {
      if (ln.referencia_tipo !== "factura_emitida") {
        const ch = (await chequesParaLinea({ fecha: String(ln.fecha), credito: Number(ln.credito) })).find(x => !usadosCheque.has(Number(x.id)));
        if (ch) {
          usadosCheque.add(Number(ch.id));
          out.push({ tipo: "deposito_cheque", linea_id: Number(ln.id), fecha: ln.fecha, importe: Number(ln.credito), descripcion: ln.descripcion, cheque_id: Number(ch.id),
            cheque: `${ch.banco} N° ${ch.numero}`, cliente: ch.cliente || ch.beneficiario,
            texto: `El crédito del ${ln.fecha} coincide con el cheque de terceros ${ch.banco} N° ${ch.numero} de ${ch.cliente || ch.beneficiario} (recibo ${ch.recibo || "—"}), que está en cartera. ¿Registrar el depósito (de cartera al banco)?` });
          continue;
        }
      }
      const f = facturas.find(x => !usadasFact.has(Number(x.id)) && Math.abs(Number(x.importe_total) - Number(ln.credito)) < 1 && String(x.fecha_emision) <= String(ln.fecha));
      if (f) {
        usadasFact.add(Number(f.id));
        out.push({ tipo: "recibo", linea_id: Number(ln.id), fecha: ln.fecha, importe: Number(ln.credito), descripcion: ln.descripcion, factura_id: Number(f.id),
          factura: `${f.tipo_comprobante} ${f.numero}`, cliente: f.cliente,
          texto: `El crédito del ${ln.fecha} coincide con la factura ${f.tipo_comprobante} ${f.numero} de ${f.cliente}, que figura pendiente de cobro. ¿Generar el recibo?` });
      }
    } else if (Number(ln.debito) > 0 && ln.referencia_tipo !== "factura_emitida") {
      const l = lotes.find(x => !usadosLote.has(Number(x.id)) && dias(String(x.fecha_pago || x.fecha), String(ln.fecha)) <= 10 &&
        (Math.abs(Number(x.total) - Number(ln.debito)) < 1 || (gruposLote.get(Number(x.id)) || []).some(b => Math.abs(b - Number(ln.debito)) < 1)));
      if (l) {
        usadosLote.add(Number(l.id));
        out.push({ tipo: "lote", linea_id: Number(ln.id), fecha: ln.fecha, importe: Number(ln.debito), descripcion: ln.descripcion, lote_id: Number(l.id), lote: l.nombre,
          texto: `El débito del ${ln.fecha} coincide con el lote aprobado «${l.nombre}». ¿Ejecutarlo (genera las OP de todos sus proveedores)?` });
      }
    }
  }
  return out;
}
