// Arma el Cash Flow del sistema con la misma estructura que la plantilla de Mari
// (Saldo inicial / Ingresos / Egresos / Flujo neto / Saldo al cierre + detalle de rubros por grupos),
// para que la pantalla sea una sola y se vea igual con o sin Excel.
import { calcularSistema, resumir, mesesEntre, RUBROS, type Db, type Item } from "@/lib/cashflow-sistema";
import type { FilaPlan, RefDetalle } from "@/lib/cashflow-grupos";

/** Lo que efectivamente pasó en un mes terminado (extractos + OP + cobros + DDJJ + cajas, sin duplicar). */
export type RealMes = { inicio: number; ingresos: number; egresos: number; neto: number; cierre: number; ajuste: number };
export type MesDiseno = {
  id: string; mes: string; sinCotizacion: boolean; parcial: boolean;
  /** Proyección del mes. */
  cifras: { inicio: number; ingresos: number; egresos: number; neto: number; cierre: number } | null;
  /** Real del mes: solo existe cuando el mes ya terminó (desde el 1.º del mes siguiente). */
  real: RealMes | null;
  /** Diferencia entre el saldo real de los extractos y lo que da el movimiento cargado (extractos faltantes). */
  ajuste: number;
  tipo: "cerrado" | "actual" | "futuro";
};
export type ReporteDiseno = {
  anio: number; archivo: string; monedaOrigen: string; borrador: boolean; origen: "sistema";
  meses: MesDiseno[]; detalle: FilaPlan[]; avisos: string[];
};
/** Real por mes (solo meses terminados) y real por rubro del sistema, para sumar al lado de una proyección cargada por Excel. */
export type RealDeAnio = { anio: number; real: Record<string, RealMes | null>; detalleReal: FilaPlan[]; avisos: string[] };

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

type Base = {
  calc: Awaited<ReturnType<typeof calcularSistema>>;
  res: ReturnType<typeof resumir>;
  porMes: Map<string, ReturnType<typeof resumir>["meses"][number]>;
  visibles: string[];
  hoy: string;
  moneda: "ARS" | "USD";
};

/** Calcula una sola vez el sistema para el período pedido (lo usan la proyección del sistema y el real de los años con Excel). */
export async function calcularBase(
  db: Db,
  p: { desde: string; hasta: string; moneda: "ARS" | "USD"; tc?: number; hoy: string },
): Promise<Base> {
  const { moneda, hoy } = p;
  const visibles = mesesEntre(p.desde, p.hasta);
  const primerMes = visibles[0];
  // El saldo se encadena desde el último dato real: si se mira un período futuro se calcula también el tramo intermedio.
  const arranque = primerMes < hoy.slice(0, 7) ? primerMes : hoy.slice(0, 7);
  const calc = await calcularSistema(db, { desde: arranque + "-01", hasta: finMes(visibles[visibles.length - 1]), moneda, tc: p.tc, hoy });
  const res = resumir(calc.items, mesesEntre(arranque + "-01", finMes(visibles[visibles.length - 1])), calc.saldoInicial.total, hoy, calc.anclas);
  return { calc, res, porMes: new Map(res.meses.map(m => [m.id, m])), visibles, hoy, moneda };
}

const realDeMes = (m: ReturnType<typeof resumir>["meses"][number] | undefined): RealMes | null =>
  m && m.tipo === "cerrado"
    ? { inicio: m.inicio, ingresos: m.real.ingresos, egresos: m.real.egresos, neto: m.real.neto, cierre: m.cierre, ajuste: m.ajuste }
    : null;

/**
 * Filas de detalle por rubro, con la proyección (valores) y el real (reales) lado a lado.
 * El real solo se completa en los meses terminados; en el mes en curso y los que vienen se ve solo la proyección.
 * Con soloReal las filas salen únicamente del real (para acompañar una proyección cargada por Excel).
 */
function armarDetalle(items: Item[], ms: string[], hoy: string, soloReal: boolean): FilaPlan[] {
  const cerrado = (m: string) => tipoDeMes(m, hoy) === "cerrado";
  const delAnio = items.filter(i => ms.includes(i.mes));
  const proy = soloReal ? [] : delAnio.filter(i => i.flujo === "proyectado");
  const real = delAnio.filter(i => i.flujo === "real" && cerrado(i.mes));
  const todo = [...proy, ...real];
  let n = 20;
  const detalle: FilaPlan[] = [];
  const sumar = (xs: Item[], m: string, pred: (i: Item) => boolean) => r2(xs.filter(i => i.mes === m && pred(i)).reduce((a, i) => a + i.importe, 0));
  const hayDatos = (v: Array<number | null>) => v.some(x => x !== null && Math.abs(x) >= 0.005);
  const fila = (concepto: string, pred: (i: Item) => boolean, ref?: RefDetalle) => {
    detalle.push({
      fila: n++, concepto, ref,
      valores: ms.map(m => sumar(proy, m, pred)),
      reales: ms.map(m => cerrado(m) ? sumar(real, m, pred) : null),
    });
  };
  const nombresUnicos = (xs: string[]) => Array.from(new Set(xs));
  const total = (xs: Item[]) => xs.reduce((a, i) => a + i.importe, 0);

  // ── INGRESOS ──────────────────────────────────────────────────────────
  const ingresos = todo.filter(i => i.sentido === "ingreso");
  const cobr = (i: Item) => i.sentido === "ingreso" && COBRANZAS.includes(i.rubro);
  fila("Ingresos", i => i.sentido === "ingreso", { sentido: "ingreso", rubros: [] });
  fila("Cobranzas por Ventas", cobr, { sentido: "ingreso", rubros: COBRANZAS });
  const medios = nombresUnicos(ingresos.filter(cobr).map(i => i.medio || "Banco sin asignar"));
  const totalMedio = (m: string) => total(ingresos.filter(i => cobr(i) && (i.medio || "Banco sin asignar") === m));
  for (const medio of medios.sort((a, b) => totalMedio(b) - totalMedio(a))) {
    const delMedio = (i: Item) => cobr(i) && (i.medio || "Banco sin asignar") === medio;
    fila(medio === "Caja" ? "Caja" : ". " + medio, delMedio, { sentido: "ingreso", rubros: COBRANZAS, medio });
    const clientes = nombresUnicos(ingresos.filter(delMedio).map(i => i.sub));
    const totalCli = (c: string) => total(ingresos.filter(i => delMedio(i) && i.sub === c));
    for (const c of clientes.sort((a, b) => totalCli(b) - totalCli(a))) {
      fila("Cliente - " + c, i => delMedio(i) && i.sub === c, { sentido: "ingreso", rubros: COBRANZAS, medio, sub: c });
    }
  }
  const otros = (i: Item) => i.sentido === "ingreso" && !COBRANZAS.includes(i.rubro);
  const rubrosOtros = nombresUnicos(ingresos.filter(otros).map(i => i.rubro));
  if (rubrosOtros.length) {
    fila(". Otros ingresos", otros, { sentido: "ingreso", rubros: rubrosOtros });
    for (const r of rubrosOtros) fila(r, i => otros(i) && i.rubro === r, { sentido: "ingreso", rubros: [r] });
  }

  // ── EGRESOS ───────────────────────────────────────────────────────────
  const egresos = todo.filter(i => i.sentido === "egreso");
  fila("Egresos", i => i.sentido === "egreso", { sentido: "egreso", rubros: [] });
  const grupos: Array<[string, (r: string) => boolean]> = [
    ["Egresos Operativos", r => !FINANCIEROS.includes(r)],
    ["Egresos Financieros", r => FINANCIEROS.includes(r)],
  ];
  for (const [titulo, esDelGrupo] of grupos) {
    const rubros = nombresUnicos(egresos.filter(i => esDelGrupo(i.rubro)).map(i => i.rubro));
    const totalRubro = (r: string) => total(egresos.filter(i => i.rubro === r));
    fila(titulo, i => i.sentido === "egreso" && esDelGrupo(i.rubro), { sentido: "egreso", rubros });
    for (const r of rubros.sort((a, b) => totalRubro(b) - totalRubro(a))) fila(r, i => i.sentido === "egreso" && i.rubro === r, { sentido: "egreso", rubros: [r] });
  }
  // Sin datos: no mostrar filas en cero (excepto los títulos de sección y grupo)
  const titulos = new Set(["Ingresos", "Cobranzas por Ventas", "Egresos", "Egresos Operativos", "Egresos Financieros"]);
  return detalle.filter(f => titulos.has(f.concepto) || hayDatos(f.valores) || hayDatos(f.reales ?? []));
}

/** Años sin Excel cargado: la proyección sale del sistema (facturas, lotes, vencimientos, servicios, acuerdos) y el real, de los meses terminados. */
export function reportesDelSistema(base: Base, p: { anios: number[]; nombresMes: Record<string, string> }): ReporteDiseno[] {
  const { calc, porMes, visibles, hoy } = base;
  return p.anios.map(anio => {
    const ms = visibles.filter(m => m.startsWith(anio + "-"));
    const detalle = armarDetalle(calc.items, ms, hoy, false);
    // Saldo proyectado: arranca con el saldo con que empieza el primer mes visible y se encadena solo con la proyección.
    let inicioP = porMes.get(ms[0])?.inicio ?? 0;
    const meses: MesDiseno[] = ms.map(id => {
      const m = porMes.get(id)!;
      const pi = r2(m.proyectado.ingresos), pe = r2(m.proyectado.egresos);
      const cifras = { inicio: r2(inicioP), ingresos: pi, egresos: pe, neto: r2(pi - pe), cierre: r2(inicioP + pi - pe) };
      inicioP = cifras.cierre;
      const real = realDeMes(m);
      return { id, mes: p.nombresMes[id] ?? id, sinCotizacion: false, parcial: false, tipo: m.tipo, ajuste: real?.ajuste ?? 0, cifras, real };
    });
    return { anio, archivo: "Sistema ContaFlow", monedaOrigen: base.moneda, borrador: false, origen: "sistema" as const, meses, detalle, avisos: calc.avisos };
  });
}

/** Años con Excel de Mari: la proyección es la suya; acá solo se arma el real de los meses terminados, tomado del sistema. */
export function realesDelSistema(base: Base, p: { anios: number[] }): RealDeAnio[] {
  const { calc, porMes, visibles, hoy } = base;
  return p.anios.map(anio => {
    const ms = visibles.filter(m => m.startsWith(anio + "-"));
    const real: Record<string, RealMes | null> = {};
    for (const id of ms) real[id] = realDeMes(porMes.get(id));
    return { anio, real, detalleReal: armarDetalle(calc.items, ms, hoy, true), avisos: calc.avisos };
  });
}
