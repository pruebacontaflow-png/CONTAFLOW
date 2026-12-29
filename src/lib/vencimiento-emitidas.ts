/**
 * Vencimiento de las facturas emitidas (Etapa 11, bloque 2).
 *
 * El vencimiento sale SIEMPRE del documento (la factura, su PDF o el dato de ARCA).
 * Solo si la factura no lo trae se calcula con el plazo del acuerdo comercial activo del cliente o, si no hay,
 * con el plazo del cliente, y queda marcado "calculado" (columna vencimiento_origen).
 */
import db from "@/lib/db";

export type OrigenVencimiento = "documento" | "calculado" | "";

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Plazo de cobro en días: primero el acuerdo activo del cliente, después el del cliente. null si no hay ninguno. */
export async function plazoDeCobro(clienteId: number): Promise<number | null> {
  const a: any = await db.get(
    `SELECT plazo_dias FROM acuerdos_comerciales WHERE cliente_id = ? AND plazo_dias IS NOT NULL AND estado='activo' ORDER BY id DESC LIMIT 1`,
    [clienteId]
  );
  if (a && a.plazo_dias !== null && a.plazo_dias !== "") return Number(a.plazo_dias);
  const c: any = await db.get(`SELECT plazo_dias FROM clientes WHERE id = ?`, [clienteId]);
  return c && c.plazo_dias !== null && c.plazo_dias !== "" ? Number(c.plazo_dias) : null;
}

/** Vencimiento calculado con el plazo del cliente; null si no hay plazo ni fecha de emisión. */
export async function vencimientoCalculado(clienteId: number, fechaEmision: string): Promise<string | null> {
  if (!clienteId || !/^\d{4}-\d{2}-\d{2}/.test(fechaEmision || "")) return null;
  const plazo = await plazoDeCobro(clienteId);
  return plazo === null || Number.isNaN(plazo) ? null : sumarDias(fechaEmision, plazo);
}

/**
 * Lee del texto de una factura electrónica de ARCA la "Fecha de Vto. para el pago".
 * Devuelve YYYY-MM-DD o "" si el texto no la trae.
 */
export function vencimientoDeTextoFactura(texto: string): string {
  const m = /Fecha de Vto\.?\s*para el pago:?\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(texto || "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}
