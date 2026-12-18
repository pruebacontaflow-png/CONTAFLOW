import { reversarAsiento } from "@/lib/asientos-reverso";
import db from "@/lib/db";

/**
 * El saldo actual de la cuenta es el saldo final del extracto más reciente (mayor fecha_hasta; a igual fecha, el último cargado).
 * Se llama al importar y al borrar un extracto. Si la cuenta ya no tiene extractos no toca el saldo.
 */
export async function actualizarSaldoBanco(cuentaId: number): Promise<{ saldo: number; anterior: number } | null> {
  const ult: any = await db.get(
    `SELECT saldo_final FROM extractos_bancarios WHERE cuenta_bancaria_id=? ORDER BY fecha_hasta DESC, id DESC LIMIT 1`,
    [cuentaId]
  );
  if (!ult) return null;
  const cuenta: any = await db.get(`SELECT saldo_actual FROM cuentas_bancarias WHERE id=?`, [cuentaId]);
  if (!cuenta) return null;
  const nuevo = Math.round(Number(ult.saldo_final) * 100) / 100;
  const anterior = Number(cuenta.saldo_actual) || 0;
  if (Math.abs(nuevo - anterior) < 0.005) return { saldo: nuevo, anterior };
  await db.run(`UPDATE cuentas_bancarias SET saldo_actual=?, updated_at=datetime('now') WHERE id=?`, [nuevo, cuentaId]);
  await db.run(
    `INSERT INTO movimientos_bancarios (cuenta_id, fecha, descripcion, saldo_anterior, saldo_nuevo) VALUES (?, date('now'), 'Saldo según último extracto importado', ?, ?)`,
    [cuentaId, anterior, nuevo]
  );
  return { saldo: nuevo, anterior };
}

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
    return { ok: false, error: `El extracto tiene ${res.asientos_confirmados} asiento(s) de conciliación ya confirmados. Desconciliá esas líneas antes de borrarlo.` };
  }
  const asientos = await db.all(
    `SELECT asiento_id FROM extractos_lineas WHERE extracto_id=? AND asiento_id IS NOT NULL`,
    [extractoId]
  );
  for (const a of asientos) {
    const r = await reversarAsiento(Number(a.asiento_id), { motivo: "Se borró el extracto" });
    if (!r.id) return { ok: false, error: r.motivo || "No se pudo reversar un asiento de conciliación" };
  }
  const ext: any = await db.get(`SELECT cuenta_bancaria_id FROM extractos_bancarios WHERE id=?`, [extractoId]);
  await db.run(`DELETE FROM extractos_lineas WHERE extracto_id=?`, [extractoId]);
  await db.run(`DELETE FROM extractos_bancarios WHERE id=?`, [extractoId]);
  if (ext?.cuenta_bancaria_id) await actualizarSaldoBanco(Number(ext.cuenta_bancaria_id));
  return { ok: true };
}
