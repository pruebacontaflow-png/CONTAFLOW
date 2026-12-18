import db from "@/lib/db";
import { audit } from "@/lib/audit";

/** Real por cuenta y mes desde los asientos. Incluye reversados y reversos: se anulan entre sí cada uno en su fecha. */
export async function realPorCuentaMes(anio: number): Promise<any[]> {
  return db.all(
    `SELECT p.id, p.codigo, p.nombre, p.tipo, CAST(substr(a.fecha,6,2) AS INTEGER) AS mes,
            SUM(CASE WHEN p.tipo='ingreso' THEN l.haber - l.debe ELSE l.debe - l.haber END) AS importe
     FROM asientos_lineas l JOIN asientos a ON a.id=l.asiento_id JOIN plan_cuentas p ON p.id=l.cuenta_id
     WHERE p.tipo IN ('ingreso','egreso') AND substr(a.fecha,1,4)=?
     GROUP BY p.id, mes`, [String(anio)]);
}

/** Graba (o borra, con importe 0) el presupuesto de una cuenta en un mes. */
export async function grabarPresupuesto(cuentaId: number, anio: number, mes: number, importe: number, usuario: string) {
  const antes: any = await db.get(`SELECT importe FROM presupuesto_cuentas WHERE cuenta_id=? AND anio=? AND mes=?`, [cuentaId, anio, mes]);
  if (importe === 0) await db.run(`DELETE FROM presupuesto_cuentas WHERE cuenta_id=? AND anio=? AND mes=?`, [cuentaId, anio, mes]);
  else {
    await db.run(
      `INSERT INTO presupuesto_cuentas (cuenta_id, anio, mes, importe, modificado_por) VALUES (?,?,?,?,?)
       ON CONFLICT(cuenta_id, anio, mes) DO UPDATE SET importe=excluded.importe, modificado_por=excluded.modificado_por, modificado_en=datetime('now','localtime')`,
      [cuentaId, anio, mes, importe, usuario]);
  }
  await audit(usuario, "modificar", "presupuesto", cuentaId, antes ?? null, { anio, mes, importe });
}
