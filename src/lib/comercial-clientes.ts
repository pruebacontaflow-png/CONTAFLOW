/**
 * Clientes comerciales: por cliente, lo proyectado (acuerdos y planilla de presupuesto comercial) contra lo real (facturado y cobrado),
 * los gastos comerciales y el saldo. Todo sale de datos cargados: no se estima nada.
 *  - Proyectado por acuerdos: importe mensual del acuerdo (solo pesos) × meses del período dentro de su vigencia. Un acuerdo sin fecha de inicio no se proyecta.
 *  - Proyectado por planilla: columna "ingresos proyectados" de presupuesto_comercial (por proyecto) en los meses del período.
 *  - Facturado: facturas emitidas del período, sin IVA (neto) y con IVA, restando las notas de crédito (igual que el Dashboard comercial).
 *  - Cobrado: facturas marcadas como cobradas cuya fecha de cobro cae en el período (importe total, igual que la regla de comisiones).
 *  - Saldo: facturas emitidas todavía no cobradas, a hoy.
 */
import db from "@/lib/db";

const IMP_NETO = `CASE WHEN fe.tipo_comprobante LIKE 'Nota de Cr%' THEN -ABS(fe.importe_neto) ELSE fe.importe_neto END`;
const IMP_TOTAL = `CASE WHEN fe.tipo_comprobante LIKE 'Nota de Cr%' THEN -ABS(fe.importe_total) ELSE fe.importe_total END`;

export interface Periodo { desde: string; hasta: string; meses: string[] }

/** Normaliza el período (AAAA-MM-DD). Sin datos: el año en curso hasta hoy. */
export function armarPeriodo(desde?: string | null, hasta?: string | null): Periodo {
  const hoy = new Date().toISOString().slice(0, 10);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(desde || "") ? desde! : `${hoy.slice(0, 4)}-01-01`;
  let h = /^\d{4}-\d{2}-\d{2}$/.test(hasta || "") ? hasta! : `${d.slice(0, 4)}-12-31`;
  if (h < d) h = d;
  const meses: string[] = [];
  let [a, m] = [Number(d.slice(0, 4)), Number(d.slice(5, 7))];
  const fin = h.slice(0, 7);
  while (`${a}-${String(m).padStart(2, "0")}` <= fin && meses.length < 120) {
    meses.push(`${a}-${String(m).padStart(2, "0")}`);
    if (++m > 12) { m = 1; a++; }
  }
  return { desde: d, hasta: h, meses };
}

const redondear = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const claveCliente = (a: { cliente_id: any; nombre: string }) => (a.cliente_id ? `c${a.cliente_id}` : `n:${a.nombre}`);

/** Meses del período dentro de la vigencia del acuerdo (cuenta por mes calendario). */
function mesesVigentes(a: any, p: Periodo): number {
  const ini = String(a.fecha_inicio_iso || "").slice(0, 7);
  if (!ini) return 0;
  const fin = String(a.fecha_fin_iso || "").slice(0, 7);
  return p.meses.filter(m => m >= ini && (!fin || m <= fin)).length;
}

/** Acuerdo por importe total (sin importe mensual): su total se reparte en partes iguales entre los meses de su vigencia; sin fecha de fin, va todo en el mes de inicio. */
function proyectadoTotal(a: any, p: Periodo): number | null {
  const total = Number(a.importe_total_acuerdo || 0);
  if (!(total > 0) || Number(a.importe_mensual || 0) > 0) return null;
  const ini = String(a.fecha_inicio_iso || "").slice(0, 7);
  if (!ini) return 0;
  const fin = String(a.fecha_fin_iso || "").slice(0, 7) || ini;
  const n = (Number(fin.slice(0, 4)) * 12 + Number(fin.slice(5, 7))) - (Number(ini.slice(0, 4)) * 12 + Number(ini.slice(5, 7))) + 1;
  if (n < 1) return 0;
  return total * p.meses.filter(m => m >= ini && m <= fin).length / n;
}

async function acuerdosBase(): Promise<any[]> {
  return db.all(
    `SELECT a.id, a.cliente_id, a.descripcion, a.campania, a.estado, a.importe_mensual, a.importe_total_acuerdo, a.moneda,
            a.fecha_inicio_iso, a.fecha_fin_iso, a.facturado_por,
            COALESCE(cm.nombre, NULLIF(a.responsable,''), '') AS comercial,
            COALESCE(c.razon_social, NULLIF(a.cliente_original,''), a.descripcion) AS nombre
     FROM acuerdos_comerciales a
     LEFT JOIN clientes c ON c.id = a.cliente_id
     LEFT JOIN comerciales cm ON cm.id = a.comercial_id
     WHERE COALESCE(a.estado,'') NOT IN ('cancelado','anulado','borrador')`);
}

export async function resumenClientes(p: Periodo) {
  const hoy = new Date().toISOString().slice(0, 10);
  const filas = new Map<string, any>();
  const fila = (key: string, cliente_id: any, nombre: string) => {
    let f = filas.get(key);
    if (!f) {
      f = { key, cliente_id: cliente_id ?? null, nombre, acuerdos: 0, acuerdos_vigentes: 0, comerciales: new Set<string>(),
            proyectado: 0, facturado_neto: 0, facturado_total: 0, cobrado: 0, saldo: 0, facturas: 0, sin_fecha: 0, usd: 0 };
      filas.set(key, f);
    }
    return f;
  };

  // Acuerdos
  for (const a of await acuerdosBase()) {
    const f = fila(claveCliente(a), a.cliente_id, a.nombre);
    f.acuerdos++;
    const vigente = (!a.fecha_fin_iso || a.fecha_fin_iso >= hoy) && a.estado === "activo";
    if (vigente) f.acuerdos_vigentes++;
    if (a.comercial) f.comerciales.add(a.comercial);
    if (!/^ARS/i.test(a.moneda || "ARS")) { f.usd++; continue; }       // los acuerdos en otra moneda no se suman a pesos
    if (!a.fecha_inicio_iso && Number(a.importe_mensual) > 0) { f.sin_fecha++; continue; }
    f.proyectado += proyectadoTotal(a, p) ?? Number(a.importe_mensual || 0) * mesesVigentes(a, p);
  }

  // Facturado del período (por cliente)
  const fact: any[] = await db.all(
    `SELECT fe.cliente_id, COALESCE(c.razon_social,'Sin cliente') AS nombre, COUNT(*) AS n,
            SUM(${IMP_NETO}) AS neto, SUM(${IMP_TOTAL}) AS total
     FROM facturas_emitidas fe LEFT JOIN clientes c ON c.id = fe.cliente_id
     WHERE fe.fecha_emision >= ? AND fe.fecha_emision <= ? GROUP BY fe.cliente_id`, [p.desde, p.hasta]);
  for (const x of fact) {
    const f = fila(claveCliente(x), x.cliente_id, x.nombre);
    f.facturas = x.n; f.facturado_neto = Number(x.neto || 0); f.facturado_total = Number(x.total || 0);
  }
  // Cobrado en el período
  const cob: any[] = await db.all(
    `SELECT fe.cliente_id, COALESCE(c.razon_social,'Sin cliente') AS nombre, SUM(${IMP_TOTAL}) AS total
     FROM facturas_emitidas fe LEFT JOIN clientes c ON c.id = fe.cliente_id
     WHERE fe.estado_cobro = 'Cobrado' AND fe.fecha_cobro >= ? AND fe.fecha_cobro <= ? GROUP BY fe.cliente_id`, [p.desde, p.hasta]);
  for (const x of cob) fila(claveCliente(x), x.cliente_id, x.nombre).cobrado = Number(x.total || 0);
  // Saldo a hoy
  const sal: any[] = await db.all(
    `SELECT fe.cliente_id, COALESCE(c.razon_social,'Sin cliente') AS nombre, SUM(${IMP_TOTAL}) AS total
     FROM facturas_emitidas fe LEFT JOIN clientes c ON c.id = fe.cliente_id
     WHERE fe.estado_cobro = 'No cobrado' AND fe.estado NOT IN ('anulada','a_revisar') GROUP BY fe.cliente_id`);
  for (const x of sal) fila(claveCliente(x), x.cliente_id, x.nombre).saldo = Number(x.total || 0);

  const clientes = Array.from(filas.values()).map(f => ({
    ...f, comerciales: Array.from(f.comerciales).sort(),
    proyectado: redondear(f.proyectado), facturado_neto: redondear(f.facturado_neto), facturado_total: redondear(f.facturado_total),
    cobrado: redondear(f.cobrado), saldo: redondear(f.saldo),
    pct: f.proyectado > 0 ? Math.round((f.facturado_neto / f.proyectado) * 1000) / 10 : null,
  })).filter(f => f.acuerdos > 0 || f.facturado_total !== 0 || f.cobrado !== 0 || f.saldo !== 0)
    .sort((a, b) => b.facturado_neto - a.facturado_neto || a.nombre.localeCompare(b.nombre));

  // Planilla de presupuesto comercial (por proyecto)
  const marcas = p.meses.map(() => "?").join(",");
  const plan: any[] = await db.all(
    // El real de un mes aparece cuando el mes termina: si el mes en curso o uno futuro no trae real cargado, no es «0», es «todavía no hay».
    `SELECT cliente_nombre AS nombre, SUM(ingresos_proyectados) AS proyectado,
            SUM(CASE WHEN periodo >= ? AND ingresos_reales = 0 THEN NULL ELSE ingresos_reales END) AS real, SUM(gastos_comerciales) AS gastos
     FROM presupuesto_comercial WHERE periodo IN (${marcas || "''"}) GROUP BY cliente_nombre`, [hoy.slice(0, 7), ...p.meses]);
  const porProyecto: any[] = await db.all(
    `SELECT LOWER(TRIM(fe.proyecto)) AS k, SUM(${IMP_NETO}) AS neto FROM facturas_emitidas fe
     WHERE fe.proyecto <> '' AND fe.fecha_emision >= ? AND fe.fecha_emision <= ? GROUP BY k`, [p.desde, p.hasta]);
  const netoProyecto = new Map(porProyecto.map(x => [x.k, Number(x.neto || 0)]));
  const planilla = plan.map(x => ({
    nombre: x.nombre, proyectado: redondear(x.proyectado), real: x.real == null ? null : redondear(x.real), gastos: redondear(x.gastos),
    facturado_sistema: netoProyecto.has(String(x.nombre).trim().toLowerCase()) ? redondear(netoProyecto.get(String(x.nombre).trim().toLowerCase())!) : null,
    pct: x.proyectado > 0 && x.real != null ? Math.round((x.real / x.proyectado) * 1000) / 10 : null,
  })).filter(x => x.proyectado || x.real || x.gastos).sort((a, b) => b.proyectado - a.proyectado);
  const total = planilla.find(x => /^área comercial total$/i.test(x.nombre)) || null;
  const proyectos = planilla.filter(x => !/^área comercial total$/i.test(x.nombre));

  const suma = (k: string) => redondear(clientes.reduce((a: number, c: any) => a + Number(c[k] || 0), 0));
  return {
    periodo: p, clientes, planilla: proyectos, planilla_total: total,
    anios: (await db.all(`SELECT DISTINCT substr(periodo,1,4) AS a FROM presupuesto_comercial WHERE periodo <> ''`)).map((r: any) => String(r.a)),
    totales: { proyectado: suma("proyectado"), facturado_neto: suma("facturado_neto"), facturado_total: suma("facturado_total"), cobrado: suma("cobrado"), saldo: suma("saldo") },
  };
}

export async function detalleCliente(key: string, p: Periodo) {
  const base = (await acuerdosBase()).filter(a => claveCliente(a) === key);
  const acuerdos = base.map(a => ({
    id: a.id, descripcion: a.campania || a.descripcion, estado: a.estado, comercial: a.comercial,
    desde: a.fecha_inicio_iso || "", hasta: a.fecha_fin_iso || "", importe_mensual: Number(a.importe_mensual || 0), moneda: a.moneda,
    meses: mesesVigentes(a, p),
    proyectado: /^ARS/i.test(a.moneda || "ARS") ? redondear(proyectadoTotal(a, p) ?? Number(a.importe_mensual || 0) * mesesVigentes(a, p)) : null,
    importe_total: Number(a.importe_total_acuerdo || 0),
  }));
  let facturas: any[] = [];
  let cobros: any[] = [];
  if (key.startsWith("c")) {
    const id = Number(key.slice(1));
    facturas = await db.all(
      `SELECT fe.id, fe.tipo_comprobante, fe.numero, fe.fecha_emision, fe.estado, fe.estado_cobro, fe.fecha_cobro,
              ${IMP_NETO} AS neto, ${IMP_TOTAL} AS total
       FROM facturas_emitidas fe WHERE fe.cliente_id = ? AND fe.fecha_emision >= ? AND fe.fecha_emision <= ? ORDER BY fe.fecha_emision, fe.numero`, [id, p.desde, p.hasta]);
    cobros = await db.all(
      `SELECT fe.id, fe.tipo_comprobante, fe.numero, fe.fecha_emision, fe.fecha_cobro, ${IMP_TOTAL} AS total
       FROM facturas_emitidas fe WHERE fe.cliente_id = ? AND fe.estado_cobro = 'Cobrado' AND fe.fecha_cobro >= ? AND fe.fecha_cobro <= ? ORDER BY fe.fecha_cobro`, [id, p.desde, p.hasta]);
  }
  return { acuerdos, facturas, cobros };
}

export async function detalleProyecto(nombre: string, p: Periodo) {
  const marcas = p.meses.map(() => "?").join(",");
  const meses: any[] = await db.all(
    `SELECT periodo, ingresos_proyectados AS proyectado, CASE WHEN periodo >= ? AND ingresos_reales = 0 THEN NULL ELSE ingresos_reales END AS real, gastos_comerciales AS gastos
     FROM presupuesto_comercial WHERE LOWER(TRIM(cliente_nombre)) = LOWER(TRIM(?)) AND periodo IN (${marcas || "''"}) ORDER BY periodo`, [new Date().toISOString().slice(0, 7), nombre, ...p.meses]);
  const facturas: any[] = await db.all(
    `SELECT fe.id, fe.tipo_comprobante, fe.numero, fe.fecha_emision, fe.estado, fe.estado_cobro, fe.fecha_cobro, COALESCE(c.razon_social,'') AS cliente,
            ${IMP_NETO} AS neto, ${IMP_TOTAL} AS total
     FROM facturas_emitidas fe LEFT JOIN clientes c ON c.id = fe.cliente_id
     WHERE LOWER(TRIM(fe.proyecto)) = LOWER(TRIM(?)) AND fe.fecha_emision >= ? AND fe.fecha_emision <= ? ORDER BY fe.fecha_emision`, [nombre, p.desde, p.hasta]);
  return { meses, facturas };
}
