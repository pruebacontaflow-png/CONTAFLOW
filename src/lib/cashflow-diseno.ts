// Arma el Cash Flow del sistema con la misma estructura que la plantilla de Mari
// (Saldo inicial / Ingresos / Egresos / Flujo neto / Saldo al cierre + detalle de rubros por grupos),
// para que la pantalla sea una sola y se vea igual con o sin Excel.
import { calcularSistema, resumir, mesesEntre, RUBROS, type Db, type Item } from "@/lib/cashflow-sistema";
import type { FilaPlan, RefDetalle } from "@/lib/cashflow-grupos";

export type MesDiseno = {
  id: string; mes: string; sinCotizacion: boolean; parcial: boolean;
  cifras: { inicio: number; ingresos: number; egresos: number; neto: number; cierre: number } | null;
  /** Diferencia entre el saldo real de los extractos y lo que da el movimiento cargado (extractos faltantes). */
  ajuste: number;
  tipo: "cerrado" | "actual" | "futuro";
};
export type ReporteDiseno = {
  anio: number; archivo: string; monedaOrigen: string; borrador: boolean; origen: "sistema";
  meses: MesDiseno[]; detalle: FilaPlan[]; avisos: string[];
};

const FINANCIEROS: string[] = [RUBROS.bancarios, RUBROS.planes, RUBROS.retiros];
const COBRANZAS: string[] = [RUBROS.cobranzas, RUBROS.acuerdos];
const finMes = (id: string) => { const [a, m] = id.split("-").map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };
const r2 = (n: number) => Math.round(n * 100) / 100;

/** El Cash Flow del sistema se muestra por meses completos, igual que la plantilla. */
export function rangoDeMeses(desde: string, hasta: string) {
  return { desde: desde.slice(0, 7) + "-01", hasta: finMes(hasta.slice(0, 7)) };
}
/** Qué parte de cada mes cuenta en el flujo: meses cerrados = real; mes actual = real + pendiente; meses que vienen = proyección. */
export function tipoDeMes(id: string, hoy: string): "cerrado" | "actual" | "futuro" {
  const a = hoy.slice(0, 7);
  return id < a ? "cerrado" : id === a ? "actual" : "futuro";
}
export function entraEnFlujo(i: Pick<Item, "mes" | "flujo">, hoy: string) {
  const t = tipoDeMes(i.mes, hoy);
  return t === "cerrado" ? i.flujo === "real" : t === "actual" ? true : i.flujo === "proyectado";
}

export async function reportesDelSistema(
  db: Db,
  p: { desde: string; hasta: string; moneda: "ARS" | "USD"; tc?: number; hoy: string; anios: number[]; nombresMes: Record<string, string> },
): Promise<ReporteDiseno[]> {
  const { moneda, hoy } = p;
  const visibles = mesesEntre(p.desde, p.hasta);
  const primerMes = visibles[0];
  // El saldo se encadena desde el último dato real: si se mira un período futuro se calcula también el tramo intermedio.
  const arranque = primerMes < hoy.slice(0, 7) ? primerMes : hoy.slice(0, 7);
  const calc = await calcularSistema(db, { desde: arranque + "-01", hasta: finMes(visibles[visibles.length - 1]), moneda, tc: p.tc, hoy });
  const res = resumir(calc.items, mesesEntre(arranque + "-01", finMes(visibles[visibles.length - 1])), calc.saldoInicial.total, hoy, calc.anclas);
  const porMes = new Map(res.meses.map(m => [m.id, m]));
  const inc = calc.items.filter(i => entraEnFlujo(i, hoy));

  return p.anios.map(anio => {
    const ms = visibles.filter(m => m.startsWith(anio + "-"));
    let n = 20;
    const detalle: FilaPlan[] = [];
    const suma = (pred: (i: Item) => boolean) => ms.map(m => r2(inc.filter(i => i.mes === m && pred(i)).reduce((a, i) => a + i.importe, 0)));
    const hayDatos = (v: number[]) => v.some(x => Math.abs(x) >= 0.005);
    const fila = (concepto: string, valores: number[], ref?: RefDetalle) => { detalle.push({ fila: n++, concepto, valores, ref }); };
    const nombresUnicos = (xs: string[]) => Array.from(new Set(xs));

    // ── INGRESOS ──────────────────────────────────────────────────────────
    const ingresos = inc.filter(i => i.sentido === "ingreso" && ms.includes(i.mes));
    const cobr = (i: Item) => i.sentido === "ingreso" && COBRANZAS.includes(i.rubro);
    fila("Ingresos", suma(i => i.sentido === "ingreso"), { sentido: "ingreso", rubros: [] });
    fila("Cobranzas por Ventas", suma(cobr), { sentido: "ingreso", rubros: COBRANZAS });
    const medios = nombresUnicos(ingresos.filter(cobr).map(i => i.medio || "Banco sin asignar"));
    const totalMedio = (m: string) => ingresos.filter(i => cobr(i) && (i.medio || "Banco sin asignar") === m).reduce((a, i) => a + i.importe, 0);
    for (const medio of medios.sort((a, b) => totalMedio(b) - totalMedio(a))) {
      const delMedio = (i: Item) => cobr(i) && (i.medio || "Banco sin asignar") === medio;
      fila(medio === "Caja" ? "Caja" : ". " + medio, suma(delMedio), { sentido: "ingreso", rubros: COBRANZAS, medio });
      const clientes = nombresUnicos(ingresos.filter(delMedio).map(i => i.sub));
      const totalCli = (c: string) => ingresos.filter(i => delMedio(i) && i.sub === c).reduce((a, i) => a + i.importe, 0);
      for (const c of clientes.sort((a, b) => totalCli(b) - totalCli(a))) {
        const v = suma(i => delMedio(i) && i.sub === c);
        if (hayDatos(v)) fila("Cliente - " + c, v, { sentido: "ingreso", rubros: COBRANZAS, medio, sub: c });
      }
    }
    const otros = (i: Item) => i.sentido === "ingreso" && !COBRANZAS.includes(i.rubro);
    const rubrosOtros = nombresUnicos(ingresos.filter(otros).map(i => i.rubro));
    if (rubrosOtros.length) {
      fila(". Otros ingresos", suma(otros), { sentido: "ingreso", rubros: rubrosOtros });
      for (const r of rubrosOtros) fila(r, suma(i => otros(i) && i.rubro === r), { sentido: "ingreso", rubros: [r] });
    }

    // ── EGRESOS ───────────────────────────────────────────────────────────
    const egresos = inc.filter(i => i.sentido === "egreso" && ms.includes(i.mes));
    fila("Egresos", suma(i => i.sentido === "egreso"), { sentido: "egreso", rubros: [] });
    const grupos: Array<[string, (r: string) => boolean]> = [
      ["Egresos Operativos", r => !FINANCIEROS.includes(r)],
      ["Egresos Financieros", r => FINANCIEROS.includes(r)],
    ];
    for (const [titulo, esDelGrupo] of grupos) {
      const rubros = nombresUnicos(egresos.filter(i => esDelGrupo(i.rubro)).map(i => i.rubro));
      const totalRubro = (r: string) => egresos.filter(i => i.rubro === r).reduce((a, i) => a + i.importe, 0);
      fila(titulo, suma(i => i.sentido === "egreso" && esDelGrupo(i.rubro)), { sentido: "egreso", rubros });
      for (const r of rubros.sort((a, b) => totalRubro(b) - totalRubro(a))) fila(r, suma(i => i.sentido === "egreso" && i.rubro === r), { sentido: "egreso", rubros: [r] });
    }
    // Sin datos: no mostrar filas en cero (excepto los títulos de sección y grupo)
    const titulos = new Set(["Ingresos", "Cobranzas por Ventas", "Egresos", "Egresos Operativos", "Egresos Financieros"]);
    const visiblesDetalle = detalle.filter(f => titulos.has(f.concepto) || hayDatos(f.valores as number[]));

    const meses: MesDiseno[] = ms.map(id => {
      const m = porMes.get(id)!;
      return {
        id, mes: p.nombresMes[id] ?? id, sinCotizacion: false, parcial: false, tipo: m.tipo, ajuste: m.ajuste,
        cifras: { inicio: m.inicio, ingresos: m.flujo.ingresos, egresos: m.flujo.egresos, neto: m.flujo.neto, cierre: m.cierre },
      };
    });
    return { anio, archivo: "Sistema ContaFlow", monedaOrigen: moneda, borrador: false, origen: "sistema" as const, meses, detalle: visiblesDetalle, avisos: calc.avisos };
  });
}
