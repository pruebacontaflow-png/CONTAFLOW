// Saldo que deberían tener las cajas del fondo fijo según sus movimientos.
// saldo calculado = saldo inicial + ingresos/reposiciones − egresos de los movimientos desde la fecha del saldo inicial.
// Los movimientos anteriores a esa fecha ya están dentro del saldo inicial; los que no tienen fecha se cuentan.
export const SQL_SALDO_CALCULADO = `
  COALESCE(c.saldo_inicial, 0) + COALESCE((
    SELECT SUM(CASE WHEN m.tipo IN ('ingreso','reposicion') THEN m.importe ELSE -m.importe END)
    FROM fondo_fijo_movimientos m
    WHERE m.caja_id = c.id
      AND (COALESCE(c.fecha_saldo_inicial, '') = '' OR COALESCE(m.fecha, '') = '' OR m.fecha >= c.fecha_saldo_inicial)
  ), 0)`;
