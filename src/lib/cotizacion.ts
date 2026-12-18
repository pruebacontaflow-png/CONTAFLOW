/**
 * Cotización del día. Fuente principal: pizarra "billetes" del Banco Nación (no tiene API, se lee su web).
 * Respaldo, solo para el dólar: dolarapi.com (dólar oficial). Si fallan las dos, se carga a mano.
 */
import db from "@/lib/db";

export type Cotizacion = { fecha: string; moneda: string; compra: number; venta: number; fuente: string };

const BNA_URL = "https://www.bna.com.ar/Personas";
const NOMBRES: Record<string, string> = { "Dolar U.S.A": "USD", Euro: "EUR" };

export const hoyAR = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

const numero = (s: string) => Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
const valida = (c: Cotizacion) => c.compra > 0 && c.venta >= c.compra;

const pedir = (url: string) => fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });

async function deBNA(): Promise<Cotizacion[]> {
  const r = await pedir(BNA_URL);
  if (!r.ok) throw new Error(`BNA respondió ${r.status}`);
  const bloque = (await r.text()).split('id="billetes"')[1]?.split('id="divisas"')[0] ?? "";
  const f = bloque.match(/class="fechaCot">(\d{1,2})\/(\d{1,2})\/(\d{4})</);
  if (!f) throw new Error("No se reconoció la tabla del BNA");
  const fecha = `${f[3]}-${f[2].padStart(2, "0")}-${f[1].padStart(2, "0")}`;
  const filas = Array.from(bloque.matchAll(/<td class="tit">\s*(Dolar U\.S\.A|Euro)\s*<\/td>\s*<td>([\d.,]+)<\/td>\s*<td>([\d.,]+)<\/td>/g));
  const lista = filas.map(m => ({ fecha, moneda: NOMBRES[m[1]], compra: numero(m[2]), venta: numero(m[3]), fuente: "Banco Nación (billetes)" })).filter(valida);
  if (!lista.some(c => c.moneda === "USD")) throw new Error("La tabla del BNA no trajo el dólar");
  return lista;
}

async function deRespaldo(): Promise<Cotizacion[]> {
  const r = await pedir("https://dolarapi.com/v1/dolares/oficial");
  if (!r.ok) throw new Error(`dolarapi respondió ${r.status}`);
  const d = await r.json();
  const c = { fecha: String(d.fechaActualizacion).slice(0, 10), moneda: "USD", compra: Number(d.compra), venta: Number(d.venta), fuente: "dolarapi.com (dólar oficial)" };
  if (!valida(c)) throw new Error("dolarapi devolvió datos incompletos");
  return [c];
}

/** Trae la cotización y la guarda. Nunca pisa una fila cargada o corregida a mano. */
export async function actualizarCotizacion(usuario: string): Promise<{ guardadas: Cotizacion[]; omitidas: number }> {
  const lista = await deBNA().catch(async e => {
    console.error("cotización BNA:", e.message);
    return deRespaldo();
  });
  const guardadas: Cotizacion[] = [];
  for (const c of lista) {
    const actual: any = await db.get(`SELECT fuente FROM tipo_cambio WHERE fecha=? AND moneda=?`, [c.fecha, c.moneda]);
    if (actual?.fuente === "manual") continue;
    await db.run(
      `INSERT INTO tipo_cambio (fecha, moneda, compra, venta, fuente, creado_por) VALUES (?,?,?,?,?,?)
       ON CONFLICT(fecha, moneda) DO UPDATE SET compra=excluded.compra, venta=excluded.venta, fuente=excluded.fuente`,
      [c.fecha, c.moneda, c.compra, c.venta, c.fuente, usuario]);
    guardadas.push(c);
  }
  return { guardadas, omitidas: lista.length - guardadas.length };
}

/** Valor que se usa para convertir, según lo elegido en esa fecha. */
export const valorAplicado = (t: any) =>
  t.usar === "compra" ? Number(t.compra) : t.usar === "promedio" ? (Number(t.compra) + Number(t.venta)) / 2 : Number(t.venta);

export async function cotizacionVigente(moneda: string, fecha: string) {
  const t: any = await db.get(`SELECT * FROM tipo_cambio WHERE moneda=? AND fecha<=? ORDER BY fecha DESC LIMIT 1`, [moneda, fecha]);
  return t ? { ...t, valor: valorAplicado(t) } : null;
}
