import db from "@/lib/db";
import { audit } from "@/lib/audit";
import { filtroCentro } from "@/lib/centros-costo";

/**
 * Real por cuenta y mes desde los asientos. Incluye reversados y reversos: se anulan entre sí cada uno en su fecha.
 * Con centro de costo, solo cuentan los asientos de las facturas recibidas de ese centro (los ingresos no tienen centro de costo).
 */
export async function realPorCuentaMes(anio: number, centro = ""): Promise<any[]> {
  const args: any[] = [String(anio)];
  let extra = "";
  if (centro) {
    const fc = filtroCentro("fr", centro);
    extra = ` AND p.tipo='egreso' AND a.referencia_tipo='factura_recibida' AND a.referencia_id IN (SELECT fr.id FROM facturas_recibidas fr WHERE 1=1${fc.sql})`;
    args.push(...fc.args);
  }
  return db.all(
    `SELECT p.id, p.codigo, p.nombre, p.tipo, CAST(substr(a.fecha,6,2) AS INTEGER) AS mes,
            SUM(CASE WHEN p.tipo='ingreso' THEN l.haber - l.debe ELSE l.debe - l.haber END) AS importe
     FROM asientos_lineas l JOIN asientos a ON a.id=l.asiento_id JOIN plan_cuentas p ON p.id=l.cuenta_id
     WHERE p.tipo IN ('ingreso','egreso') AND substr(a.fecha,1,4)=?${extra}
     GROUP BY p.id, mes`, args);
}

/** Egresos del año por centro de costo de la factura (asientos de facturas recibidas) y el resto, que no viene de una factura de proveedor. */
export async function egresosPorCentro(anio: number): Promise<{ centro: string; importe: number }[]> {
  const filas: any[] = await db.all(
    `SELECT COALESCE(NULLIF(TRIM(fr.centro_costo),''),'') AS centro, SUM(l.debe - l.haber) AS importe
     FROM asientos_lineas l JOIN asientos a ON a.id=l.asiento_id JOIN plan_cuentas p ON p.id=l.cuenta_id
     JOIN facturas_recibidas fr ON fr.id=a.referencia_id AND a.referencia_tipo='factura_recibida'
     WHERE p.tipo='egreso' AND substr(a.fecha,1,4)=?
     GROUP BY TRIM(fr.centro_costo) COLLATE NOCASE`, [String(anio)]);
  const total: any = await db.get(
    `SELECT SUM(l.debe - l.haber) AS importe FROM asientos_lineas l JOIN asientos a ON a.id=l.asiento_id JOIN plan_cuentas p ON p.id=l.cuenta_id
     WHERE p.tipo='egreso' AND substr(a.fecha,1,4)=?`, [String(anio)]);
  const conFactura = filas.reduce((s, f) => s + Number(f.importe || 0), 0);
  const salida = filas.map(f => ({ centro: String(f.centro || ""), importe: Math.round(Number(f.importe) * 100) / 100 }));
  const resto = Math.round((Number(total?.importe || 0) - conFactura) * 100) / 100;
  if (Math.abs(resto) >= 0.01) salida.push({ centro: "__sin_factura__", importe: resto });
  return salida.sort((a, b) => b.importe - a.importe);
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
