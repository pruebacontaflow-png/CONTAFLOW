import db from "@/lib/db";

export const esNC = (tipo: any) => /^(nota de cr|nc)/i.test(String(tipo || "").trim());

/** Retenciones del mismo régimen. Las cargadas desde certificados no tienen config_id: se reconocen por el código. */
export const SQL_MISMO_REGIMEN = "(ra.config_id = ? OR (ra.config_id IS NULL AND CAST(ra.codigo_regimen AS INTEGER) = CAST(? AS INTEGER)))";

export type ItemLote = { factura_id: number | null; importe: number };

/**
 * Una NC no se paga sola: resta del total del proveedor. Se exige que cada proveedor del lote
 * tenga al menos una factura y que, descontadas sus NC, el pago quede positivo.
 * Devuelve un mensaje de error o null si está todo bien.
 */
export async function validarNetosPorProveedor(items: ItemLote[]): Promise<string | null> {
  const ids = items.map(i => Number(i.factura_id)).filter(n => n > 0);
  if (ids.length === 0) return null;
  const rows: any[] = await db.all(
    `SELECT fr.id, fr.proveedor_id, fr.tipo_comprobante, fr.numero, COALESCE(p.razon_social, fr.cuit_emisor, '') AS proveedor
     FROM facturas_recibidas fr LEFT JOIN proveedores p ON p.id = fr.proveedor_id
     WHERE fr.id IN (${ids.map(() => "?").join(",")})`,
    ids
  );
  const porId = new Map(rows.map(r => [Number(r.id), r]));
  const grupos = new Map<string, { nombre: string; facturas: number; nc: number; total: number }>();
  for (const it of items) {
    const fr = porId.get(Number(it.factura_id));
    if (!fr) continue;
    const key = String(fr.proveedor_id ?? fr.proveedor);
    const g = grupos.get(key) || { nombre: fr.proveedor, facturas: 0, nc: 0, total: 0 };
    if (esNC(fr.tipo_comprobante)) g.nc++; else g.facturas++;
    g.total += Number(it.importe) || 0;
    grupos.set(key, g);
  }
  for (const g of Array.from(grupos.values())) {
    if (g.nc > 0 && g.facturas === 0) return `La nota de crédito de ${g.nombre} no se puede pagar sola: tiene que ir con al menos una factura de ese proveedor.`;
    if (g.nc > 0 && g.total <= 0.005) return `Las notas de crédito de ${g.nombre} cubren todo lo que se le paga: no quedaría nada para transferir. Imputá la NC a la factura o sacá una de las dos.`;
  }
  return null;
}
