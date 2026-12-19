import db from "@/lib/db";

// Regla desde 11/2026 (Ro, 18/12): % de lo efectivamente cobrado. La base son los cobros del mes, sin IVA, de facturas
// Time Out emitidas desde la vigencia: las anteriores ya generaron comisión con la regla vieja (su parte se paga al cobrarse).

export async function reglasPorCobrado(): Promise<any[]> {
  return db.all(`SELECT descripcion, pct_comision, vigente_desde FROM comisiones_config WHERE vigente_desde IS NOT NULL ORDER BY vigente_desde`);
}

export async function comisionPorCobrado(periodo: string) {
  const regla: any = await db.get(
    `SELECT pct_comision, vigente_desde FROM comisiones_config WHERE vigente_desde IS NOT NULL AND vigente_desde<=? ORDER BY vigente_desde DESC LIMIT 1`, [periodo]);
  if (!regla) return null;
  const facturas: any[] = await db.all(
    `SELECT numero, fecha_cobro, importe_neto FROM facturas_emitidas
     WHERE linea_negocio='TIME OUT' AND estado_cobro='Cobrado' AND estado NOT IN ('anulada','anulada_nc','rechazada')
       AND substr(fecha_cobro,1,7)=? AND fecha_emision>=? ORDER BY fecha_cobro, numero`, [periodo, `${regla.vigente_desde}-01`]);
  const base = Math.round(facturas.reduce((a, f) => a + Number(f.importe_neto || 0), 0) * 100) / 100;
  return { periodo, pct: Number(regla.pct_comision), base, importe: Math.round(base * Number(regla.pct_comision) * 100) / 100, facturas };
}
