import db from "@/lib/db";

/**
 * Resumen de lo que tiene un extracto: líneas conciliadas y asientos generados desde sus líneas.
 * Sirve para decidir si se puede borrar o reemplazar sin perder trabajo ya hecho.
 */
export async function resumenExtracto(extractoId: number) {
  const r: any = await db.get(
    `SELECT COUNT(*) AS lineas,
            COALESCE(SUM(CASE WHEN conciliado=1 THEN 1 ELSE 0 END),0) AS conciliadas,
            COALESCE(SUM(CASE WHEN asiento_id IS NOT NULL THEN 1 ELSE 0 END),0) AS con_asiento
     FROM extractos_lineas WHERE extracto_id=?`,
    [extractoId]
  );
  const conf: any = await db.get(
    `SELECT COUNT(*) AS n FROM asientos
     WHERE id IN (SELECT asiento_id FROM extractos_lineas WHERE extracto_id=? AND asiento_id IS NOT NULL)
       AND estado <> 'borrador'`,
    [extractoId]
  );
  return {
    lineas: Number(r?.lineas) || 0,
    conciliadas: Number(r?.conciliadas) || 0,
    con_asiento: Number(r?.con_asiento) || 0,
    asientos_confirmados: Number(conf?.n) || 0,
  };
}

/**
 * Borra un extracto con sus líneas y los asientos borrador de conciliación de esas líneas.
 * Si alguna línea tiene un asiento ya confirmado no borra nada y devuelve el motivo.
 */
export async function borrarExtracto(extractoId: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await resumenExtracto(extractoId);
  if (res.asientos_confirmados > 0) {
    return { ok: false, error: `El extracto tiene ${res.asientos_confirmados} asiento(s) de conciliación ya confirmados. Anulalos desde Asientos antes de borrarlo.` };
  }
  const asientos = await db.all(
    `SELECT asiento_id FROM extractos_lineas WHERE extracto_id=? AND asiento_id IS NOT NULL`,
    [extractoId]
  );
  for (const a of asientos) {
    await db.run(`DELETE FROM asientos_lineas WHERE asiento_id=?`, [a.asiento_id]);
    await db.run(`DELETE FROM asientos WHERE id=? AND estado='borrador'`, [a.asiento_id]);
  }
  await db.run(`DELETE FROM extractos_lineas WHERE extracto_id=?`, [extractoId]);
  await db.run(`DELETE FROM extractos_bancarios WHERE id=?`, [extractoId]);
  return { ok: true };
}
