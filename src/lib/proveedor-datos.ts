import db from "@/lib/db";
import { buscarCentro } from "@/lib/centros-costo";
import { bancoPorCbu } from "@/lib/bancos-bcra";

/** Validación de los datos impositivos y bancarios que vienen del alta o la edición. */
export function errorProveedor(b: any, cbuAnterior = ""): string | null {
  const cbu = String(b.cbu ?? "").trim();
  if (cbu && cbu !== cbuAnterior && !/^\d{22}$/.test(cbu)) return "El CBU tiene que tener 22 dígitos";
  const pct = Number(b.exclusion_ganancias_pct) || 0;
  if (pct < 0 || pct > 100) return "El porcentaje de exclusión tiene que estar entre 0 y 100";
  const cert = String(b.exclusion_ganancias_cert || "").trim();
  const desde = String(b.exclusion_ganancias_desde || ""), hasta = String(b.exclusion_ganancias_hasta || "");
  if (cert && (!desde || !hasta)) return "El certificado de exclusión necesita fecha de vigencia desde y hasta";
  if (desde && hasta && desde > hasta) return "La vigencia del certificado: la fecha desde es posterior a la fecha hasta";
  return null;
}

/** Graba los datos bancarios e impositivos; solo toca los campos que vienen en el pedido. */
export async function guardarDatosProveedor(id: number, b: any) {
  const set: string[] = [], args: any[] = [];
  // El banco sale solo de los tres primeros dígitos del CBU (tabla del BCRA) si no se cargó uno, o si el CBU cambió y el banco quedó el de antes.
  if (b.cbu !== undefined) {
    const prev: any = await db.get(`SELECT cbu, banco FROM proveedores WHERE id=?`, [id]);
    const cbuNuevo = String(b.cbu ?? "").trim(), auto = bancoPorCbu(cbuNuevo);
    const bancoEnviado = b.banco === undefined ? String(prev?.banco ?? "").trim() : String(b.banco ?? "").trim();
    const cbuCambio = cbuNuevo !== String(prev?.cbu ?? "").trim();
    if (auto && (!bancoEnviado || (cbuCambio && bancoEnviado === String(prev?.banco ?? "").trim()))) b = { ...b, banco: auto };
  }
  for (const campo of ["banco", "cbu", "alias_cbu", "direccion", "nro_iibb", "jurisdiccion_iibb", "condicion_ganancias"]) {
    if (b[campo] !== undefined) { set.push(`${campo}=?`); args.push(String(b[campo] ?? "").trim()); }
  }
  for (const campo of ["exento_ganancias", "exento_iibb"]) {
    if (b[campo] !== undefined) { set.push(`${campo}=?`); args.push(b[campo] ? 1 : 0); }
  }
  if (b.exclusion_ganancias_cert !== undefined) {
    const cert = String(b.exclusion_ganancias_cert || "").trim();
    set.push("exclusion_ganancias_cert=?", "exclusion_ganancias_pct=?", "exclusion_ganancias_desde=?", "exclusion_ganancias_hasta=?");
    args.push(cert, cert ? Number(b.exclusion_ganancias_pct) || 0 : 0, cert ? b.exclusion_ganancias_desde : "", cert ? b.exclusion_ganancias_hasta : "");
  }
  if (b.centro_costo_defecto !== undefined) {
    // Solo se admite un centro del maestro (activo); con cualquier otro valor queda sin centro por defecto
    const hallado: any = await buscarCentro(String(b.centro_costo_defecto || ""));
    const c: any = hallado?.activo ? hallado : null;
    set.push("centro_costo_defecto=?"); args.push(c?.nombre ?? "");
  }
  if (set.length) await db.run(`UPDATE proveedores SET ${set.join(", ")} WHERE id=?`, [...args, id]);
}
