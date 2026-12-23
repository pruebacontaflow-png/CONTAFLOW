// Cash Flow armado con lo que ya está cargado en ContaFlow. No depende de ningún Excel.
//
// REAL (lo que efectivamente entró y salió), sin duplicar:
//  · Banco: cada línea del extracto es la verdad del movimiento. Si está conciliada con una OP, un cobro o una DDJJ,
//    se clasifica con ese comprobante y se cuenta con la fecha del banco. Si no, queda como "sin comprobante".
//  · Comprobantes pagados o cobrados cuya fecha NO está cubierta por ningún extracto (por ejemplo, el mes en curso
//    todavía sin extracto) y que no están conciliados: se cuentan por su fecha de pago o de cobro, "sin conciliar".
//  · Cajas de fondo fijo: ingresos y egresos de efectivo.
// PROYECCIÓN: lo que se espera cobrar y pagar según el sistema (facturas, lotes, vencimientos, servicios, acuerdos, comisiones).
//  · Meses anteriores al actual: "esperado por vencimiento" (comprobantes cuyo vencimiento cayó en el mes), para
//    poder compararlo con el real.
//  · Mes actual y futuros: lo pendiente. Lo vencido y no resuelto se arrastra al mes actual.

export type Db = { all(sql: string, args?: any[]): Promise<Record<string, any>[]>; get(sql: string, args?: any[]): Promise<Record<string, any> | null> };

export type Sentido = "ingreso" | "egreso";
export type EstadoItem = "conciliado" | "sin_conciliar" | "sin_comprobante" | "caja" | "pendiente" | "vencido" | "esperado" | "estimado";
export type Item = {
  mes: string;
  fecha: string;
  sentido: Sentido;
  rubro: string;
  sub: string;
  flujo: "real" | "proyectado";
  estado: EstadoItem;
  importe: number;          // en la moneda pedida, siempre positivo
  moneda: string;           // moneda de origen
  importeOrigen: number;
  aproximado: boolean;      // cotización tomada de la fecha más cercana disponible
  tipo: string;             // op | recibo | factura_emitida | factura_recibida | extracto | ddjj | caja | vencimiento | servicio | acuerdo | comision
  id: number | null;
  texto: string;
  extra?: string;
  href?: string;
  /** Medio por el que entró la plata (Caja o el banco). Solo en ingresos de cobranzas. */
  medio?: string;
};

export const RUBROS = {
  cobranzas: "Cobranzas de clientes",
  otrosCreditos: "Otros créditos del extracto",
  efectivoIngreso: "Ingresos de efectivo en cajas",
  repoIngreso: "Reposición de cajas (transferencia interna)",
  proveedores: "Pagos a proveedores",
  comisiones: "Comisiones a comerciales",
  impuestos: "Impuestos y DDJJ",
  planes: "Planes de pago",
  sueldos: "Sueldos y cargas",
  bancarios: "Gastos e impuestos bancarios",
  efectivoEgreso: "Pagos en efectivo (cajas)",
  retiros: "Retiros y préstamos de caja",
  tarjetas: "Tarjetas corporativas",
  servicios: "Servicios recurrentes",
  otrosDebitos: "Otros débitos del extracto",
  acuerdos: "Acuerdos comerciales recurrentes",
} as const;

/** "Banco Credicoop — IT Click" → "Banco Credicoop" (nombre del banco sin el detalle de la cuenta). */
export const bancoCorto = (b: any) => String(b || "Banco").split(" — ")[0].trim() || "Banco";
const redondear = (n: number) => Math.round(n * 100) / 100;
const finMes = (id: string) => { const [a, m] = id.split("-").map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };
const sumarDias = (f: string, d: number) => { const x = new Date(f + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
const sumarMeses = (f: string, n: number) => {
  const [a, m, d] = f.split("-").map(Number);
  const x = new Date(Date.UTC(a, m - 1 + n, 1));
  const ult = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(d, ult));
  return x.toISOString().slice(0, 10);
};
const fechaOk = (s: any) => /^\d{4}-\d{2}-\d{2}/.test(String(s ?? ""));
const dia = (s: any) => String(s ?? "").slice(0, 10);

export function mesesEntre(desde: string, hasta: string): string[] {
  const out: string[] = [];
  let [a, m] = desde.slice(0, 7).split("-").map(Number);
  const [fa, fm] = hasta.slice(0, 7).split("-").map(Number);
  while (a < fa || (a === fa && m <= fm)) { out.push(`${a}-${String(m).padStart(2, "0")}`); m++; if (m > 12) { m = 1; a++; } }
  return out;
}

type Tasa = { fecha: string; valor: number };
function valorTasa(t: any): number {
  const u = String(t.usar || "venta");
  const c = Number(t.compra), v = Number(t.venta);
  if (u === "compra") return c; if (u === "promedio") return (c + v) / 2; return v;
}

export type Parametros = { desde: string; hasta: string; moneda: "ARS" | "USD"; tc?: number; hoy: string };

export async function calcularSistema(db: Db, p: Parametros) {
  const { desde, hasta, moneda, hoy } = p;
  const mesActual = hoy.slice(0, 7);
  const avisos: string[] = [];
  const items: Item[] = [];
  let sinCotizacion = 0;

  // ── Cotizaciones ────────────────────────────────────────────────────────
  const tasas: Tasa[] = (await db.all(`SELECT fecha, compra, venta, usar FROM tipo_cambio WHERE moneda='USD' ORDER BY fecha`))
    .map(r => ({ fecha: String(r.fecha), valor: valorTasa(r) })).filter(t => Number.isFinite(t.valor) && t.valor > 0);
  /** Convierte a la moneda pedida. Devuelve null si no hay cotización alguna. */
  const convertir = (importe: number, origen: string, fecha: string): { v: number; aprox: boolean } | null => {
    const o = (origen || "ARS").trim().toUpperCase();
    if (o === moneda) return { v: importe, aprox: false };
    if (o !== "ARS" && o !== "USD") return null;
    let tc = p.tc, aprox = false;
    if (tc === undefined) {
      let t: Tasa | undefined;
      for (const x of tasas) { if (x.fecha <= fecha) t = x; else break; }
      if (!t && tasas.length) { t = tasas[0]; aprox = true; }
      tc = t?.valor;
    }
    if (!tc) return null;
    return { v: o === "USD" ? importe * tc : importe / tc, aprox };
  };
  function agregar(i: Omit<Item, "mes" | "importe" | "importeOrigen" | "aproximado"> & { importeOrigen: number }) {
    if (!fechaOk(i.fecha)) return;
    const f = dia(i.fecha);
    const mes = f.slice(0, 7);
    if (f < desde || f > hasta) return;
    if (!i.importeOrigen) return;
    const c = convertir(i.importeOrigen, i.moneda, f);
    if (!c) { sinCotizacion++; return; }
    items.push({ ...i, fecha: f, mes, importe: redondear(c.v), importeOrigen: redondear(i.importeOrigen), aproximado: c.aprox });
  }

  // ── Cobertura de extractos ──────────────────────────────────────────────
  const extractos = await db.all(`SELECT cuenta_bancaria_id, fecha_desde, fecha_hasta FROM extractos_bancarios`);
  const cubierta = (f: string) => extractos.some(e => String(e.fecha_desde) <= f && String(e.fecha_hasta) >= f);

  // ── Datos de apoyo ──────────────────────────────────────────────────────
  const ops = new Map<number, any>();
  for (const o of await db.all(
    `SELECT op.id, op.numero, op.fecha, op.importe_neto, op.estado, op.medio_pago, op.origen, op.linea_extracto_id, op.caja_id,
            op.proveedor_id, COALESCE(p.razon_social, op.nombre_en_banco, '') AS proveedor,
            EXISTS(SELECT 1 FROM comerciales c WHERE c.proveedor_id = op.proveedor_id) AS es_comercial
     FROM ordenes_pago op LEFT JOIN proveedores p ON p.id = op.proveedor_id`)) ops.set(Number(o.id), o);
  const facEmi = new Map<number, any>();
  for (const f of await db.all(
    `SELECT f.id, f.numero, f.punto_venta, f.tipo_comprobante, f.cliente_id, f.importe_total, f.moneda, COALESCE(c.razon_social,'') AS cliente
     FROM facturas_emitidas f LEFT JOIN clientes c ON c.id = f.cliente_id`)) facEmi.set(Number(f.id), f);
  const ddjjPorLinea = new Map<number, any>();
  for (const d of await db.all(`SELECT id, tipo, periodo, monto, extracto_linea_id FROM declaraciones_juradas WHERE extracto_linea_id IS NOT NULL AND extracto_linea_id<>0`)) {
    ddjjPorLinea.set(Number(d.extracto_linea_id), d);
  }
  const opPorLinea = new Map<number, any>();
  for (const o of Array.from(ops.values())) if (o.linea_extracto_id) opPorLinea.set(Number(o.linea_extracto_id), o);
  const numFac = (f: any) => `${String(f.tipo_comprobante || "").replace("Factura ", "F ").replace("Nota de Crédito ", "NC ").replace("Nota de Débito ", "ND ")} ${f.punto_venta ? String(f.punto_venta).padStart(4, "0") + "-" : ""}${String(f.numero || "").padStart(8, "0")}`.trim();

  // ── REAL · Banco (cada línea del extracto) ──────────────────────────────
  const lineas = await db.all(
    `SELECT l.id, l.fecha, l.descripcion, l.debito, l.credito, l.categoria, l.conciliado, l.referencia_tipo, l.referencia_id, c.moneda, c.banco
     FROM extractos_lineas l JOIN extractos_bancarios e ON e.id = l.extracto_id JOIN cuentas_bancarias c ON c.id = e.cuenta_bancaria_id
     WHERE l.fecha BETWEEN ? AND ?`, [desde, hasta]);
  const opsVistasEnBanco = new Set<number>();
  const facVistasEnBanco = new Set<number>();
  const ddjjVistas = new Set<number>();
  const bancarias = ["Impuesto a los débitos y créditos", "Comisiones bancarias", "SIRCREB"];
  for (const l of lineas) {
    const base = { fecha: String(l.fecha), moneda: String(l.moneda || "ARS"), flujo: "real" as const, medio: bancoCorto(l.banco), extra: `Extracto ${l.banco}: ${String(l.descripcion || "").slice(0, 80)}` };
    const cred = Number(l.credito) || 0, deb = Number(l.debito) || 0;
    if (cred) {
      if (l.referencia_tipo === "factura_emitida" && facEmi.has(Number(l.referencia_id))) {
        const f = facEmi.get(Number(l.referencia_id));
        facVistasEnBanco.add(Number(f.id));
        agregar({ ...base, sentido: "ingreso", rubro: RUBROS.cobranzas, sub: f.cliente || "Cliente sin nombre", estado: "conciliado", importeOrigen: cred, tipo: "factura_emitida", id: Number(f.id), texto: `Cobro ${numFac(f)} — ${f.cliente}`, href: "/facturas-emitidas" });
      } else {
        agregar({ ...base, sentido: "ingreso", rubro: RUBROS.otrosCreditos, sub: l.categoria || "Sin clasificar", estado: "sin_comprobante", importeOrigen: cred, tipo: "extracto", id: Number(l.id), texto: String(l.descripcion || "Crédito sin descripción").slice(0, 90), href: "/extractos" });
      }
    }
    if (deb) {
      const op = (l.referencia_tipo === "orden_pago" ? ops.get(Number(l.referencia_id)) : undefined) ?? opPorLinea.get(Number(l.id));
      const dj = ddjjPorLinea.get(Number(l.id));
      if (op) {
        opsVistasEnBanco.add(Number(op.id));
        const com = Number(op.es_comercial) === 1;
        agregar({ ...base, sentido: "egreso", rubro: com ? RUBROS.comisiones : RUBROS.proveedores, sub: op.proveedor || "Proveedor sin nombre", estado: "conciliado", importeOrigen: deb, tipo: "op", id: Number(op.id), texto: `${op.numero} — ${op.proveedor}`, href: "/ordenes-pago" });
      } else if (dj) {
        ddjjVistas.add(Number(dj.id));
        const plan = /plan/i.test(String(dj.tipo));
        agregar({ ...base, sentido: "egreso", rubro: plan ? RUBROS.planes : RUBROS.impuestos, sub: String(dj.tipo), estado: "conciliado", importeOrigen: deb, tipo: "ddjj", id: Number(dj.id), texto: `${dj.tipo} ${dj.periodo || ""}`.trim(), href: "/vencimientos" });
      } else if (bancarias.includes(String(l.categoria))) {
        agregar({ ...base, sentido: "egreso", rubro: RUBROS.bancarios, sub: String(l.categoria), estado: "conciliado", importeOrigen: deb, tipo: "extracto", id: Number(l.id), texto: String(l.descripcion || l.categoria).slice(0, 90), href: "/extractos" });
      } else {
        agregar({ ...base, sentido: "egreso", rubro: RUBROS.otrosDebitos, sub: l.categoria || "Sin clasificar", estado: "sin_comprobante", importeOrigen: deb, tipo: "extracto", id: Number(l.id), texto: String(l.descripcion || "Débito sin descripción").slice(0, 90), href: "/extractos" });
      }
    }
  }

  // ── REAL · Comprobantes fuera de la cobertura de extractos (sin conciliar) ─
  for (const o of Array.from(ops.values())) {
    if (o.estado !== "pagada" || opsVistasEnBanco.has(Number(o.id))) continue;
    if (o.medio_pago === "efectivo" || o.caja_id || o.origen === "rendicion") continue; // el efectivo se cuenta en la caja
    if (o.linea_extracto_id) continue;
    const f = dia(o.fecha);
    if (cubierta(f)) continue; // dentro de un extracto: ya está en las líneas del banco (ver control de OPs sin conciliar)
    const com = Number(o.es_comercial) === 1;
    agregar({ fecha: f, moneda: "ARS", flujo: "real", sentido: "egreso", rubro: com ? RUBROS.comisiones : RUBROS.proveedores, sub: o.proveedor || "Proveedor sin nombre", estado: "sin_conciliar", importeOrigen: Number(o.importe_neto), tipo: "op", id: Number(o.id), texto: `${o.numero} — ${o.proveedor}`, extra: "Sin extracto todavía: fecha de pago de la OP", href: "/ordenes-pago" });
  }
  for (const r of await db.all(
    `SELECT r.id, r.numero, r.fecha, r.importe, r.medio_cobro, c.razon_social AS cliente FROM recibos_cobro r LEFT JOIN clientes c ON c.id=r.cliente_id
     WHERE COALESCE(r.anulado,0)=0`)) {
    const f = dia(r.fecha);
    if (r.medio_cobro === "efectivo" || cubierta(f)) continue;
    agregar({ fecha: f, moneda: "ARS", flujo: "real", sentido: "ingreso", rubro: RUBROS.cobranzas, sub: r.cliente || "Cliente", estado: "sin_conciliar", importeOrigen: Number(r.importe), tipo: "recibo", id: Number(r.id), texto: `Recibo ${r.numero} — ${r.cliente}`, extra: "Sin extracto todavía: fecha del recibo", href: "/recibos" });
  }
  // Facturas cobradas sin recibo ni línea de extracto, con fecha de cobro fuera de los extractos
  for (const f of await db.all(
    `SELECT f.id, f.fecha_cobro, f.importe_total, f.moneda FROM facturas_emitidas f
     WHERE f.estado='cobrada' AND f.fecha_cobro BETWEEN ? AND ?
       AND NOT EXISTS (SELECT 1 FROM recibos_cobro_items ri JOIN recibos_cobro r ON r.id=ri.recibo_id AND COALESCE(r.anulado,0)=0 WHERE ri.factura_id=f.id)`, [desde, hasta])) {
    const fd = dia(f.fecha_cobro);
    if (facVistasEnBanco.has(Number(f.id)) || cubierta(fd)) continue;
    const fe = facEmi.get(Number(f.id));
    agregar({ fecha: fd, moneda: String(f.moneda || "ARS"), flujo: "real", sentido: "ingreso", rubro: RUBROS.cobranzas, sub: fe?.cliente || "Cliente", estado: "sin_conciliar", importeOrigen: Number(f.importe_total), tipo: "factura_emitida", id: Number(f.id), texto: `Cobro ${numFac(fe || {})} — ${fe?.cliente || ""}`, extra: "Cobrada sin recibo ni extracto: fecha de cobro de la factura", href: "/facturas-emitidas" });
  }
  for (const d of await db.all(
    `SELECT id, tipo, periodo, monto, fecha_pago FROM declaraciones_juradas
     WHERE estado='pagada' AND fecha_pago BETWEEN ? AND ? AND (extracto_linea_id IS NULL OR extracto_linea_id=0)`, [desde, hasta])) {
    const f = dia(d.fecha_pago);
    if (ddjjVistas.has(Number(d.id)) || cubierta(f)) continue;
    const plan = /plan/i.test(String(d.tipo));
    agregar({ fecha: f, moneda: "ARS", flujo: "real", sentido: "egreso", rubro: plan ? RUBROS.planes : RUBROS.impuestos, sub: String(d.tipo), estado: "sin_conciliar", importeOrigen: Number(d.monto), tipo: "ddjj", id: Number(d.id), texto: `${d.tipo} ${d.periodo || ""}`.trim(), extra: "Sin extracto todavía: fecha de pago", href: "/vencimientos" });
  }
  // Sueldos pagados (liquidaciones) fuera de los extractos
  for (const l of await db.all(
    `SELECT l.id, l.periodo, l.neto, l.fecha_pago, e.nombre, e.apellido FROM liquidaciones l LEFT JOIN empleados e ON e.id=l.empleado_id
     WHERE l.estado='pagada' AND l.fecha_pago BETWEEN ? AND ?`, [desde, hasta])) {
    const f = dia(l.fecha_pago);
    if (cubierta(f)) continue;
    agregar({ fecha: f, moneda: "ARS", flujo: "real", sentido: "egreso", rubro: RUBROS.sueldos, sub: `${l.apellido || ""} ${l.nombre || ""}`.trim() || "Empleado", estado: "sin_conciliar", importeOrigen: Number(l.neto), tipo: "liquidacion", id: Number(l.id), texto: `Liquidación ${l.periodo}`, href: "/rrhh/liquidaciones" });
  }

  // ── REAL · Cajas de fondo fijo ──────────────────────────────────────────
  const cajas = await db.all(`SELECT id, nombre, moneda, saldo_inicial, fecha_saldo_inicial FROM fondo_fijo_cajas`);
  const cajaPorId = new Map(cajas.map(c => [Number(c.id), c]));
  const movs = await db.all(`SELECT id, caja_id, fecha, tipo, importe, descripcion, es_reposicion, es_retiro_prestamo, op_id FROM fondo_fijo_movimientos WHERE fecha BETWEEN ? AND ?`, [desde, hasta]);
  for (const m of movs) {
    const caja = cajaPorId.get(Number(m.caja_id));
    if (!caja) continue;
    const ing = ["ingreso", "reposicion"].includes(String(m.tipo));
    const repo = Number(m.es_reposicion) === 1;
    const retiro = Number(m.es_retiro_prestamo) === 1;
    agregar({
      fecha: String(m.fecha), moneda: String(caja.moneda || "ARS"), flujo: "real", sentido: ing ? "ingreso" : "egreso",
      rubro: ing ? (repo ? RUBROS.repoIngreso : RUBROS.efectivoIngreso) : (retiro ? RUBROS.retiros : RUBROS.efectivoEgreso),
      sub: String(caja.nombre), estado: "caja", importeOrigen: Number(m.importe), tipo: "caja", id: Number(m.id),
      texto: String(m.descripcion || "Movimiento de caja").slice(0, 90), extra: `Caja ${caja.nombre}`, href: "/fondo-fijo",
    });
  }

  // ── PROYECCIÓN ──────────────────────────────────────────────────────────
  // Mes actual y futuros: lo pendiente. Meses pasados: esperado por vencimiento (para comparar con el real).
  const mesDe = (f: string) => f.slice(0, 7);
  /** Lo vencido y pendiente se arrastra al mes actual. */
  const fechaProy = (f: string) => (f < hoy ? hoy : f);
  const planCliente = new Map<number, number>();
  for (const c of await db.all(`SELECT id, plazo_dias FROM clientes`)) if (c.plazo_dias != null) planCliente.set(Number(c.id), Number(c.plazo_dias));
  const planAcuerdo = new Map<number, number>();
  for (const a of await db.all(`SELECT cliente_id, plazo_dias FROM acuerdos_comerciales WHERE cliente_id IS NOT NULL AND plazo_dias IS NOT NULL AND estado='activo' ORDER BY id`)) planAcuerdo.set(Number(a.cliente_id), Number(a.plazo_dias));
  const plazoDe = (clienteId: number) => planAcuerdo.get(clienteId) ?? planCliente.get(clienteId) ?? 0;

  // Facturas emitidas
  const cobradoPorFactura = new Map<number, number>();
  for (const r of await db.all(`SELECT ri.factura_id, SUM(ri.importe) AS t FROM recibos_cobro_items ri JOIN recibos_cobro r ON r.id=ri.recibo_id AND COALESCE(r.anulado,0)=0 GROUP BY 1`)) cobradoPorFactura.set(Number(r.factura_id), Number(r.t));
  for (const f of await db.all(
    `SELECT id, cliente_id, tipo_comprobante, punto_venta, numero, fecha_emision, fecha_vencimiento, importe_total, moneda, estado, importe_neto
     FROM facturas_emitidas WHERE estado NOT IN ('anulada','anulada_nc','rechazada','a_revisar')`)) {
    const total = Number(f.importe_total) || 0;
    const pend = ["cobro_pendiente", "vencida"].includes(String(f.estado));
    const vto = dia(f.fecha_vencimiento) && fechaOk(f.fecha_vencimiento) ? dia(f.fecha_vencimiento) : (fechaOk(f.fecha_emision) ? sumarDias(dia(f.fecha_emision), plazoDe(Number(f.cliente_id))) : "");
    if (!vto) continue;
    const cli = facEmi.get(Number(f.id))?.cliente || "Cliente";
    if (pend) {
      const saldo = redondear(total - (cobradoPorFactura.get(Number(f.id)) || 0));
      const fp = fechaProy(vto);
      if (mesDe(fp) >= mesActual && saldo)
        agregar({ fecha: fp, moneda: String(f.moneda || "ARS"), flujo: "proyectado", sentido: saldo > 0 ? "ingreso" : "egreso", rubro: saldo > 0 ? RUBROS.cobranzas : "Notas de crédito emitidas", sub: cli, estado: vto < hoy ? "vencido" : "pendiente", importeOrigen: Math.abs(saldo), tipo: "factura_emitida", id: Number(f.id), texto: `${numFac(f)} — ${cli}`, extra: vto < hoy ? `Vencida el ${vto}` : `Vence el ${vto}`, href: "/facturas-emitidas" });
    }
    if (mesDe(vto) < mesActual && total)
      agregar({ fecha: vto, moneda: String(f.moneda || "ARS"), flujo: "proyectado", sentido: total > 0 ? "ingreso" : "egreso", rubro: total > 0 ? RUBROS.cobranzas : "Notas de crédito emitidas", sub: cli, estado: "esperado", importeOrigen: Math.abs(total), tipo: "factura_emitida", id: Number(f.id), texto: `${numFac(f)} — ${cli}`, extra: `Vencimiento ${vto}`, href: "/facturas-emitidas" });
  }

  // Facturas recibidas (saldo pendiente = total − crédito interno − lo cancelado por OPs pagadas)
  const pagadoPorFactura = new Map<number, number>();
  for (const r of await db.all(
    `SELECT i.factura_id, SUM(CASE WHEN i.importe=0 THEN f.importe_total ELSE i.importe END) AS t
     FROM ordenes_pago_items i JOIN ordenes_pago o ON o.id=i.orden_pago_id AND o.estado='pagada' JOIN facturas_recibidas f ON f.id=i.factura_id GROUP BY 1`)) pagadoPorFactura.set(Number(r.factura_id), Number(r.t));
  const lotePorFactura = new Map<number, { fecha: string; nombre: string; estado: string }>();
  for (const r of await db.all(
    `SELECT li.factura_id, l.fecha_pago, l.nombre, l.estado FROM lotes_pago_items li JOIN lotes_pago l ON l.id=li.lote_id
     WHERE l.estado IN ('borrador','pendiente','aprobado') AND li.factura_id IS NOT NULL ORDER BY l.id`)) lotePorFactura.set(Number(r.factura_id), { fecha: dia(r.fecha_pago), nombre: String(r.nombre), estado: String(r.estado) });
  for (const f of await db.all(
    `SELECT f.id, f.proveedor_id, f.tipo_comprobante, f.punto_venta, f.numero, f.fecha_emision, f.fecha_vencimiento, f.importe_total, f.credito_interno, f.moneda, f.estado, f.estado_pago,
            COALESCE(p.razon_social,'Proveedor') AS proveedor
     FROM facturas_recibidas f LEFT JOIN proveedores p ON p.id=f.proveedor_id
     WHERE f.estado NOT IN ('anulada','anulada_nc','rechazada','nc_aplicada','a_revisar') AND COALESCE(f.es_interna,0)=0`)) {
    const total = Number(f.importe_total) || 0;
    const vto = fechaOk(f.fecha_vencimiento) ? dia(f.fecha_vencimiento) : dia(f.fecha_emision);
    if (!fechaOk(vto)) continue;
    const comun = { moneda: String(f.moneda || "ARS"), flujo: "proyectado" as const, rubro: total >= 0 ? RUBROS.proveedores : "Notas de crédito recibidas", sub: String(f.proveedor), tipo: "factura_recibida", id: Number(f.id), texto: `${numFac(f)} — ${f.proveedor}`, href: "/facturas-recibidas" };
    if (f.estado === "pendiente_pago" && f.estado_pago !== "NO PAGAR" && !String(f.estado_pago || "").startsWith("Diferencia a definir")) {
      const saldo = redondear(total - Number(f.credito_interno || 0) - (pagadoPorFactura.get(Number(f.id)) || 0));
      const lote = lotePorFactura.get(Number(f.id));
      const fechaBase = lote?.estado === "aprobado" && lote.fecha ? lote.fecha : vto;
      const fp = fechaProy(fechaBase);
      if (saldo && mesDe(fp) >= mesActual)
        agregar({ ...comun, fecha: fp, sentido: saldo > 0 ? "egreso" : "ingreso", importeOrigen: Math.abs(saldo), estado: fechaBase < hoy ? "vencido" : "pendiente", extra: lote?.estado === "aprobado" ? `En ${lote.nombre} (aprobado), pago ${lote.fecha}` : `Vence el ${vto}` });
    }
    if (total && mesDe(vto) < mesActual)
      agregar({ ...comun, fecha: vto, sentido: total > 0 ? "egreso" : "ingreso", importeOrigen: Math.abs(total), estado: "esperado", extra: `Vencimiento ${vto}` });
  }

  // Vencimientos fiscales y cuotas de planes de pago
  for (const v of await db.all(`SELECT id, descripcion, fecha_vencimiento, importe, estado FROM vencimientos_fiscales`)) {
    const vto = dia(v.fecha_vencimiento), imp = Number(v.importe) || 0;
    if (!fechaOk(vto) || !imp) continue;
    const plan = /plan|cuota/i.test(String(v.descripcion));
    const base = { moneda: "ARS", flujo: "proyectado" as const, sentido: "egreso" as const, rubro: plan ? RUBROS.planes : RUBROS.impuestos, sub: String(v.descripcion), tipo: "vencimiento", id: Number(v.id), texto: String(v.descripcion), href: "/vencimientos", importeOrigen: imp };
    if (v.estado === "pendiente") { const fp = fechaProy(vto); if (mesDe(fp) >= mesActual) agregar({ ...base, fecha: fp, estado: vto < hoy ? "vencido" : "pendiente", extra: `Vence el ${vto}` }); }
    if (mesDe(vto) < mesActual) agregar({ ...base, fecha: vto, estado: "esperado", extra: `Vencimiento ${vto}` });
  }

  // Servicios recurrentes (solo meses actual y futuros; si ya llegó la factura del mes, esa es la que cuenta)
  const paso: Record<string, number> = { mensual: 1, bimestral: 2, trimestral: 3, semestral: 6, anual: 12 };
  const recibidasMes = new Set<string>();
  for (const r of await db.all(`SELECT proveedor_id, substr(fecha_emision,1,7) AS m FROM facturas_recibidas WHERE estado NOT IN ('anulada','anulada_nc','rechazada')`)) recibidasMes.add(`${r.proveedor_id}|${r.m}`);
  for (const s of await db.all(`SELECT sr.*, COALESCE(p.razon_social,'') AS proveedor FROM servicios_recurrentes sr LEFT JOIN proveedores p ON p.id=sr.proveedor_id WHERE COALESCE(sr.estado,'activo') IN ('activo','vigente')`)) {
    const n = paso[String(s.periodicidad || "mensual").toLowerCase()] ?? 1;
    let f = dia(s.fecha_proximo_vto);
    if (!fechaOk(f) || !Number(s.monto)) continue;
    for (let k = 0; k < 400 && f <= hasta; k++, f = sumarMeses(f, n)) {
      if (mesDe(f) < mesActual) continue;
      if (recibidasMes.has(`${s.proveedor_id}|${mesDe(f)}`)) continue;
      agregar({ fecha: fechaProy(f), moneda: String(s.moneda || "ARS"), flujo: "proyectado", sentido: "egreso", rubro: RUBROS.servicios, sub: String(s.proveedor || s.descripcion), estado: "estimado", importeOrigen: Number(s.monto), tipo: "servicio", id: Number(s.id), texto: String(s.descripcion), extra: "Servicio recurrente sin factura del mes", href: "/vencimientos" });
    }
  }

  // Acuerdos comerciales recurrentes: meses sin factura emitida todavía
  const emitidasMes = new Set<string>();
  const ratioIva = new Map<number, number>();
  const ultimaFactura = new Map<number, string>();
  for (const r of await db.all(`SELECT cliente_id, substr(fecha_emision,1,7) AS m, MAX(fecha_emision) AS ult FROM facturas_emitidas WHERE estado NOT IN ('anulada','anulada_nc','rechazada') GROUP BY 1,2`)) { emitidasMes.add(`${r.cliente_id}|${r.m}`); if (String(r.ult) > (ultimaFactura.get(Number(r.cliente_id)) ?? "")) ultimaFactura.set(Number(r.cliente_id), String(r.ult)); }
  // Un acuerdo se proyecta solo si el cliente sigue facturando (última factura en los últimos 92 días): no se inventan ingresos de acuerdos que ya no están vivos
  const limiteVigencia = sumarDias(hoy, -92);
  for (const r of await db.all(`SELECT cliente_id, importe_total, importe_neto FROM facturas_emitidas WHERE estado NOT IN ('anulada','anulada_nc','rechazada') AND importe_neto>0 ORDER BY fecha_emision`)) ratioIva.set(Number(r.cliente_id), Number(r.importe_total) / Number(r.importe_neto));
  for (const a of await db.all(
    `SELECT a.*, COALESCE(c.razon_social,'') AS cliente FROM acuerdos_comerciales a LEFT JOIN clientes c ON c.id=a.cliente_id
     WHERE a.estado='activo' AND a.cliente_id IS NOT NULL AND COALESCE(a.importe_mensual,0)>0`)) {
    const ini = fechaOk(a.fecha_inicio_iso) ? dia(a.fecha_inicio_iso) : "";
    const fin = fechaOk(a.fecha_fin_iso) ? dia(a.fecha_fin_iso) : "9999-12-31";
    if ((ultimaFactura.get(Number(a.cliente_id)) ?? "") < limiteVigencia) continue;
    const monedaA = /USD/i.test(String(a.moneda)) ? "USD" : "ARS";
    const iva = monedaA === "ARS" && /IVA/i.test(String(a.moneda)) ? (ratioIva.get(Number(a.cliente_id)) ?? 1) : 1;
    for (const m of mesesEntre(hoy, hasta)) {
      if (m < mesActual || !ini || m + "-01" > fin || finMes(m) < ini) continue;
      if (emitidasMes.has(`${a.cliente_id}|${m}`)) continue;
      const cobro = sumarDias(m + "-01", plazoDe(Number(a.cliente_id)) || 0);
      agregar({ fecha: fechaProy(cobro), moneda: monedaA, flujo: "proyectado", sentido: "ingreso", rubro: RUBROS.acuerdos, sub: String(a.cliente), estado: "estimado", importeOrigen: Number(a.importe_mensual) * iva, tipo: "acuerdo", id: Number(a.id), texto: `${a.cliente} — ${a.descripcion || "Acuerdo"}`, extra: `Mes ${m}, sin factura emitida todavía${iva !== 1 ? " (con IVA de su última factura)" : ""}`, href: "/comercial/acuerdos" });
    }
  }

  // Comisiones pendientes (se estiman en el mes siguiente al período, no antes del mes actual)
  for (const c of await db.all(`SELECT id, empleado, periodo, importe FROM comisiones WHERE estado='pendiente' AND COALESCE(importe,0)>0`)) {
    const per = String(c.periodo || "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(per)) continue;
    const prox = sumarMeses(per + "-01", 1);
    const f = mesDe(prox) < mesActual ? hoy : prox;
    agregar({ fecha: f, moneda: "ARS", flujo: "proyectado", sentido: "egreso", rubro: RUBROS.comisiones, sub: String(c.empleado), estado: "estimado", importeOrigen: Number(c.importe), tipo: "comision", id: Number(c.id), texto: `Comisión ${c.periodo} — ${c.empleado}`, extra: "Pendiente: se estima el mes siguiente al período", href: "/comercial/comisiones" });
  }

  // ── Saldo inicial (bancos + cajas) a la fecha Desde ─────────────────────
  const saldoBanco = await saldoBancosAl(db, desde, convertir);
  const saldoCajas = await saldoCajasAl(db, desde, convertir);
  if (saldoBanco.sinCotizacion || saldoCajas.sinCotizacion) avisos.push("Hay saldos en otra moneda sin cotización: no se incluyeron en el saldo inicial.");
  if (sinCotizacion) avisos.push(`${sinCotizacion} movimientos no se pudieron convertir a ${moneda} por falta de cotización.`);
  if (items.some(i => i.aproximado)) avisos.push("Algunos importes en dólares usan la cotización registrada más cercana (no hay una de esa fecha).");

  // Medio de cobro de las cobranzas que todavía no pasaron por un extracto (sin conciliar y proyección):
  // el banco donde ese cliente ya cobró; si no hay antecedentes y hay una sola cuenta, esa; si no, "Banco sin asignar".
  const bancosDeCliente = new Map<string, Map<string, number>>();
  for (const i of items) if (i.sentido === "ingreso" && i.rubro === RUBROS.cobranzas && i.medio) {
    const m = bancosDeCliente.get(i.sub) ?? new Map<string, number>(); m.set(i.medio, (m.get(i.medio) ?? 0) + 1); bancosDeCliente.set(i.sub, m);
  }
  const cuentasBanco = await db.all(`SELECT DISTINCT banco FROM cuentas_bancarias`);
  const bancoUnico = cuentasBanco.length === 1 ? bancoCorto(cuentasBanco[0].banco) : "Banco sin asignar";
  for (const i of items) if (i.sentido === "ingreso" && !i.medio && (i.rubro === RUBROS.cobranzas || i.rubro === RUBROS.acuerdos)) {
    const m = bancosDeCliente.get(i.sub);
    i.medio = m ? Array.from(m.entries()).sort((a, b) => b[1] - a[1])[0][0] : bancoUnico;
  }

  // Saldo real (banco + cajas) al cierre de cada mes ya cerrado y cubierto por extractos: ancla el saldo encadenado
  const anclas: Record<string, number> = {};
  for (const m of mesesEntre(desde, hasta)) {
    if (m >= mesActual || !cubierta(finMes(m))) continue;
    const sig = sumarDias(finMes(m), 1);
    const b = await saldoBancosAl(db, sig, convertir), c = await saldoCajasAl(db, sig, convertir);
    if (!b.sinCotizacion && !c.sinCotizacion) anclas[m] = redondear(b.valor + c.valor);
  }
  return { items, avisos, anclas, saldoInicial: { banco: saldoBanco.valor, cajas: saldoCajas.valor, total: redondear(saldoBanco.valor + saldoCajas.valor) }, sinCotizacion };
}

async function saldoBancosAl(db: Db, fecha: string, convertir: (i: number, o: string, f: string) => { v: number; aprox: boolean } | null) {
  let valor = 0, sinCotizacion = 0;
  for (const c of await db.all(`SELECT id, moneda FROM cuentas_bancarias`)) {
    // Saldo = el de la última línea del extracto anterior a la fecha; si no hay, el saldo inicial del primer extracto
    const ult = await db.get(
      `SELECT l.saldo FROM extractos_lineas l JOIN extractos_bancarios e ON e.id=l.extracto_id
       WHERE e.cuenta_bancaria_id=? AND l.fecha < ? ORDER BY l.fecha DESC, l.id DESC LIMIT 1`, [c.id, fecha]);
    let s: number | null = ult ? Number(ult.saldo) : null;
    if (s === null) {
      const prim = await db.get(`SELECT saldo_inicial FROM extractos_bancarios WHERE cuenta_bancaria_id=? ORDER BY fecha_desde LIMIT 1`, [c.id]);
      s = prim ? Number(prim.saldo_inicial) : 0;
    }
    const cv = convertir(s, String(c.moneda || "ARS"), fecha);
    if (cv) valor += cv.v; else sinCotizacion++;
  }
  return { valor: redondear(valor), sinCotizacion };
}

async function saldoCajasAl(db: Db, fecha: string, convertir: (i: number, o: string, f: string) => { v: number; aprox: boolean } | null) {
  let valor = 0, sinCotizacion = 0;
  for (const c of await db.all(`SELECT id, moneda, saldo_inicial, fecha_saldo_inicial FROM fondo_fijo_cajas`)) {
    const fi = String(c.fecha_saldo_inicial || "");
    const inicial = !fi || fi < fecha ? Number(c.saldo_inicial || 0) : 0;
    const r = await db.get(
      `SELECT COALESCE(SUM(CASE WHEN tipo IN ('ingreso','reposicion') THEN importe ELSE -importe END),0) AS t FROM fondo_fijo_movimientos
       WHERE caja_id=? AND (COALESCE(fecha,'')='' OR (fecha < ? AND (?='' OR fecha >= ?)))`, [c.id, fecha, fi, fi]);
    const cv = convertir(inicial + Number(r?.t || 0), String(c.moneda || "ARS"), fecha);
    if (cv) valor += cv.v; else sinCotizacion++;
  }
  return { valor: redondear(valor), sinCotizacion };
}

// ── Resumen por mes y rubro ───────────────────────────────────────────────
export type CeldaRubro = { real: number; proyectado: number; sinConciliar: number; cantidadReal: number; cantidadProy: number };
export type FilaRubro = { sentido: Sentido; rubro: string; subs: Array<{ sub: string } & CeldaRubro>; porMes: Record<string, CeldaRubro> };
export type MesSistema = {
  id: string; tipo: "cerrado" | "actual" | "futuro";
  real: { ingresos: number; egresos: number; neto: number; sinConciliar: number };
  proyectado: { ingresos: number; egresos: number; neto: number };
  flujo: { ingresos: number; egresos: number; neto: number };
  inicio: number; cierre: number;
  /** Diferencia entre el saldo real al cierre (extractos + cajas) y lo que da el movimiento cargado del mes: movimientos no cargados. */
  ajuste: number;
};

const vacia = (): CeldaRubro => ({ real: 0, proyectado: 0, sinConciliar: 0, cantidadReal: 0, cantidadProy: 0 });

export function resumir(items: Item[], meses: string[], saldoInicial: number, hoy: string, anclas: Record<string, number> = {}) {
  const mesActual = hoy.slice(0, 7);
  const filas = new Map<string, FilaRubro & { subMap: Map<string, Record<string, CeldaRubro>> }>();
  for (const it of items) {
    const k = it.sentido + "|" + it.rubro;
    let f = filas.get(k);
    if (!f) { f = { sentido: it.sentido, rubro: it.rubro, subs: [], porMes: {}, subMap: new Map() }; filas.set(k, f); }
    const c = (f.porMes[it.mes] ??= vacia());
    let sm = f.subMap.get(it.sub); if (!sm) { sm = {}; f.subMap.set(it.sub, sm); }
    const cs = (sm[it.mes] ??= vacia());
    for (const x of [c, cs]) {
      if (it.flujo === "real") { x.real += it.importe; x.cantidadReal++; if (it.estado === "sin_conciliar") x.sinConciliar += it.importe; }
      else { x.proyectado += it.importe; x.cantidadProy++; }
    }
  }
  const total = (sentido: Sentido, mes: string, campo: "real" | "proyectado") =>
    redondear(Array.from(filas.values()).filter(f => f.sentido === sentido).reduce((a, f) => a + (f.porMes[mes]?.[campo] ?? 0), 0));
  let inicio = saldoInicial;
  const out: MesSistema[] = meses.map(id => {
    const tipo = id < mesActual ? "cerrado" : id === mesActual ? "actual" : "futuro";
    const ri = total("ingreso", id, "real"), re = total("egreso", id, "real");
    const pi = total("ingreso", id, "proyectado"), pe = total("egreso", id, "proyectado");
    const sinConc = redondear(Array.from(filas.values()).reduce((a, f) => a + (f.sentido === "ingreso" ? 1 : -1) * (f.porMes[id]?.sinConciliar ?? 0), 0));
    const flujoI = tipo === "cerrado" ? ri : tipo === "actual" ? ri + pi : pi;
    const flujoE = tipo === "cerrado" ? re : tipo === "actual" ? re + pe : pe;
    const calculado = redondear(inicio + flujoI - flujoE);
    const cierre = tipo === "cerrado" && anclas[id] !== undefined ? anclas[id] : calculado;
    const m: MesSistema = {
      id, tipo, real: { ingresos: ri, egresos: re, neto: redondear(ri - re), sinConciliar: sinConc },
      proyectado: { ingresos: pi, egresos: pe, neto: redondear(pi - pe) },
      flujo: { ingresos: redondear(flujoI), egresos: redondear(flujoE), neto: redondear(flujoI - flujoE) }, inicio: redondear(inicio), cierre,
      ajuste: redondear(cierre - calculado),
    };
    inicio = cierre;
    return m;
  });
  const rubros: FilaRubro[] = Array.from(filas.values()).map(f => ({
    sentido: f.sentido, rubro: f.rubro, porMes: f.porMes,
    subs: Array.from(f.subMap.entries()).map(([sub, pm]) => ({
      sub, ...Object.values(pm).reduce((a, c) => ({ real: a.real + c.real, proyectado: a.proyectado + c.proyectado, sinConciliar: a.sinConciliar + c.sinConciliar, cantidadReal: a.cantidadReal + c.cantidadReal, cantidadProy: a.cantidadProy + c.cantidadProy }), vacia()),
      porMes: pm,
    })).sort((a, b) => (b.real + b.proyectado) - (a.real + a.proyectado)) as any,
  }));
  const orden = (s: Sentido) => rubros.filter(r => r.sentido === s).sort((a, b) => {
    const t = (r: FilaRubro) => Object.values(r.porMes).reduce((x, c) => x + c.real + c.proyectado, 0);
    return t(b) - t(a);
  });
  return { meses: out, ingresos: orden("ingreso"), egresos: orden("egreso") };
}

/** Movimiento neto del banco + cajas de un mes, calculado directamente de las tablas (control independiente del armado por rubro). */
export async function movimientoNetoBancoYCajas(db: Db, mes: string, moneda: "ARS" | "USD", tc?: number) {
  const desde = mes + "-01", hasta = finMes(mes);
  const tasa = tc ?? Number((await db.get(`SELECT venta FROM tipo_cambio WHERE moneda='USD' AND fecha<=? ORDER BY fecha DESC LIMIT 1`, [hasta]))?.venta ?? (await db.get(`SELECT venta FROM tipo_cambio WHERE moneda='USD' ORDER BY fecha LIMIT 1`))?.venta ?? 0);
  const f = (imp: number, mon: string) => (mon === moneda ? imp : mon === "USD" ? imp * tasa : tasa ? imp / tasa : 0);
  let neto = 0;
  for (const r of await db.all(
    `SELECT c.moneda, SUM(l.credito - l.debito) AS n FROM extractos_lineas l JOIN extractos_bancarios e ON e.id=l.extracto_id JOIN cuentas_bancarias c ON c.id=e.cuenta_bancaria_id
     WHERE l.fecha BETWEEN ? AND ? GROUP BY c.moneda`, [desde, hasta])) neto += f(Number(r.n), String(r.moneda || "ARS"));
  for (const r of await db.all(
    `SELECT COALESCE(c.moneda,'ARS') AS moneda, SUM(CASE WHEN m.tipo IN ('ingreso','reposicion') THEN m.importe ELSE -m.importe END) AS n
     FROM fondo_fijo_movimientos m JOIN fondo_fijo_cajas c ON c.id=m.caja_id WHERE m.fecha BETWEEN ? AND ? GROUP BY 1`, [desde, hasta])) neto += f(Number(r.n), String(r.moneda));
  return redondear(neto);
}
