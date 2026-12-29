import db from "@/lib/db";

/** Conceptos de un vencimiento (Etapa 11, bloque 8). */
export const CONCEPTOS_VENCIMIENTO = ["Proveedor", "Impuesto", "Seguro", "Servicio", "Otro"] as const;

/** Valida el concepto y el proveedor de un vencimiento: solo "Proveedor" lleva proveedor, y ese proveedor tiene que existir. */
export async function validarConcepto(concepto: any, proveedor_id: any): Promise<{ concepto: string; proveedor_id: number | null; error?: string }> {
  const c = String(concepto || "Otro").trim() || "Otro";
  const valido = CONCEPTOS_VENCIMIENTO.find(x => x.toLowerCase() === c.toLowerCase());
  if (!valido) return { concepto: "Otro", proveedor_id: null, error: `Concepto inválido. Opciones: ${CONCEPTOS_VENCIMIENTO.join(", ")}` };
  if (valido !== "Proveedor") return { concepto: valido, proveedor_id: null };
  const id = Number(proveedor_id);
  if (!id) return { concepto: valido, proveedor_id: null };   // proveedor sin elegir: se acepta, pero no lleva a ninguna cuenta corriente
  const p: any = await db.get(`SELECT id FROM proveedores WHERE id=?`, [id]);
  if (!p) return { concepto: valido, proveedor_id: null, error: "El proveedor elegido no existe" };
  return { concepto: valido, proveedor_id: id };
}
