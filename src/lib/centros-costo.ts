/**
 * Maestro de centros de costo (Etapa 11, bloque 5).
 * El centro de costo de una factura recibida es un texto (facturas_recibidas.centro_costo); el maestro ordena los valores permitidos.
 * Cada proveedor puede tener uno por defecto (proveedores.centro_costo_defecto): se completa solo al cargar su factura y se puede cambiar.
 */
import db from "@/lib/db";

export const SIN_CENTRO = "__sin__";

/** Centro por defecto del proveedor (solo si sigue activo en el maestro). */
export async function centroPorDefecto(proveedorId: number | null | undefined): Promise<string> {
  if (!proveedorId) return "";
  const r: any = await db.get(
    `SELECT c.nombre FROM proveedores p JOIN centros_costo c ON c.nombre = p.centro_costo_defecto COLLATE NOCASE
     WHERE p.id=? AND c.activo=1`, [proveedorId]);
  return r?.nombre ? String(r.nombre) : "";
}

/** Completa el centro de costo de una factura recién cargada con el del proveedor, si no trae uno. */
export async function completarCentroCosto(facturaId: number): Promise<void> {
  const f: any = await db.get(`SELECT proveedor_id, centro_costo FROM facturas_recibidas WHERE id=?`, [facturaId]);
  if (!f || String(f.centro_costo || "").trim()) return;
  const c = await centroPorDefecto(Number(f.proveedor_id));
  if (c) await db.run(`UPDATE facturas_recibidas SET centro_costo=? WHERE id=? AND TRIM(COALESCE(centro_costo,''))=''`, [c, facturaId]);
}

/** Condición SQL para filtrar facturas por centro de costo (sin distinguir mayúsculas). SIN_CENTRO = las que no tienen. */
export function filtroCentro(alias: string, centro: string): { sql: string; args: string[] } {
  if (!centro) return { sql: "", args: [] };
  if (centro === SIN_CENTRO) return { sql: ` AND TRIM(COALESCE(${alias}.centro_costo,''))=''`, args: [] };
  return { sql: ` AND TRIM(${alias}.centro_costo) = ? COLLATE NOCASE`, args: [centro.trim()] };
}

export function nombreValido(n: any): string | null {
  const t = String(n ?? "").trim().replace(/\s+/g, " ");
  if (!t) return "Escribí el nombre del centro de costo";
  if (t.length > 80) return "El nombre es demasiado largo (máximo 80 caracteres)";
  return null;
}
