import db from "@/lib/db";

const dias = (a: string, b: string) => Math.abs(Math.round((new Date(a).getTime() - new Date(b).getTime()) / 86400000));

/**
 * Cuando una DDJJ/VEP queda pagada, la conecta con el resto del sistema sin cargar nada dos veces:
 *  - la línea del extracto que la debitó (mismo importe, ±7 días, que ninguna otra DDJJ tenga ya): el Cash Flow la cuenta con la fecha del banco
 *  - el vencimiento fiscal que cubría ese pago (único pendiente con el mismo importe y fecha cercana): pasa a "pagado"
 * Si no hay coincidencia clara no toca nada. El asiento del pago nace al conciliar la línea del extracto con su cuenta contable.
 */
export async function vincularPagoDDJJ(id: number): Promise<string[]> {
  const avisos: string[] = [];
  const d: any = await db.get(`SELECT * FROM declaraciones_juradas WHERE id=?`, [id]);
  if (!d || d.estado !== "pagada" || !d.fecha_pago || !(Number(d.monto) > 0)) return avisos;
  const monto = Number(d.monto);

  if (!d.extracto_linea_id) {
    const lineas: any[] = await db.all(
      `SELECT l.id, l.fecha FROM extractos_lineas l
       WHERE l.debito>0 AND ABS(l.debito-?)<1 AND l.fecha BETWEEN date(?, '-7 days') AND date(?, '+7 days')
         AND COALESCE(l.referencia_tipo,'')='' AND NOT EXISTS (SELECT 1 FROM declaraciones_juradas x WHERE x.extracto_linea_id=l.id)`,
      [monto, d.fecha_pago, d.fecha_pago]);
    if (lineas.length === 1) {
      await db.run(`UPDATE declaraciones_juradas SET extracto_linea_id=? WHERE id=?`, [lineas[0].id, id]);
      avisos.push(`Quedó vinculada con el débito del extracto del ${lineas[0].fecha}.`);
    } else if (lineas.length > 1) {
      avisos.push("Hay más de un débito del extracto con ese importe: elegí cuál corresponde al conciliar.");
    } else {
      avisos.push("Todavía no hay un débito del extracto con ese importe: se vincula cuando se cargue.");
    }
  }

  const venc: any[] = await db.all(
    `SELECT id, descripcion FROM vencimientos_fiscales WHERE estado='pendiente' AND ABS(importe-?)<1 AND fecha_vencimiento BETWEEN date(?, '-15 days') AND date(?, '+15 days')`,
    [monto, d.fecha_pago, d.fecha_pago]);
  if (venc.length === 1) {
    await db.run(`UPDATE vencimientos_fiscales SET estado='pagado' WHERE id=?`, [venc[0].id]);
    avisos.push(`El vencimiento «${venc[0].descripcion}» pasó a pagado.`);
  }
  return avisos;
}
