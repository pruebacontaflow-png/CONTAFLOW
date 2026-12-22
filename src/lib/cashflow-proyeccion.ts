export type MonedaFlujo = "ARS" | "USD";
export type RubroFlujo = "ingresos" | "egresos_facturas" | "egresos_fiscales";
export type MovimientoFlujo = { fecha: string; moneda: string; importe: number; rubro: RubroFlujo };
export type CotizacionFlujo = { fecha: string; valor: number };

const monthFormatter = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });

export function fechaValida(s: string) {
  if (!/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(s)) return false;
  const date = new Date(s + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === s;
}

export function mesesDelRango(desde: string, hasta: string) {
  if (!fechaValida(desde) || !fechaValida(hasta) || desde > hasta) return null;
  const inicio = new Date(desde.slice(0, 7) + "-01T00:00:00Z");
  const fin = new Date(hasta.slice(0, 7) + "-01T00:00:00Z");
  const cantidad = (fin.getUTCFullYear() - inicio.getUTCFullYear()) * 12 + fin.getUTCMonth() - inicio.getUTCMonth() + 1;
  if (cantidad > 120) return null;
  return Array.from({ length: cantidad }, (_, i) => {
    const d = new Date(inicio.getTime());
    d.setUTCMonth(d.getUTCMonth() + i);
    const id = d.toISOString().slice(0, 7);
    return { id, mesNum: id.slice(5), mes: monthFormatter.format(d), ingresos: 0, egresos_facturas: 0, egresos_fiscales: 0, total_egresos: 0, saldo: 0 };
  });
}

export function proyectarFlujo(
  desde: string, hasta: string, moneda: MonedaFlujo,
  movimientos: MovimientoFlujo[], cotizaciones: CotizacionFlujo[], manual?: number,
) {
  const meses = mesesDelRango(desde, hasta);
  if (!meses) throw new Error("Periodo invalido");
  const porMes = new Map(meses.map(m => [m.id, m]));
  const tasas = cotizaciones.filter(t => Number.isFinite(t.valor) && t.valor > 0)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ordenados = [...movimientos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const omitidos = { sinCotizacion: 0, otraMoneda: 0, importeInvalido: 0 };
  let i = 0, vigente: number | undefined, incluidos = 0;
  for (const m of ordenados) {
    const cubeta = porMes.get(m.fecha.slice(0, 7));
    if (!cubeta || m.fecha < desde || m.fecha > hasta) continue;
    if (!Number.isFinite(m.importe)) { omitidos.importeInvalido++; continue; }
    const origen = m.moneda.trim().toUpperCase() || "ARS";
    if (origen !== "ARS" && origen !== "USD") { omitidos.otraMoneda++; continue; }
    let importe = m.importe;
    if (origen !== moneda && importe !== 0) {
      while (i < tasas.length && tasas[i].fecha <= m.fecha) vigente = tasas[i++].valor;
      const tc = manual ?? vigente;
      if (tc === undefined || !Number.isFinite(tc) || tc <= 0) { omitidos.sinCotizacion++; continue; }
      importe = moneda === "USD" ? importe / tc : importe * tc;
      if (!Number.isFinite(importe)) { omitidos.importeInvalido++; continue; }
    }
    cubeta[m.rubro] += importe;
    incluidos++;
  }
  for (const mes of meses) {
    mes.total_egresos = mes.egresos_facturas + mes.egresos_fiscales;
    mes.saldo = mes.ingresos - mes.total_egresos;
  }
  return { desde, hasta, moneda, meses, omitidos, incluidos };
}
