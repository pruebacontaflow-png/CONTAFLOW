/**
 * Liquidación BORRADOR de impuestos: IVA mensual, SICORE (retenciones de Ganancias de las OPs) e IIBB Convenio Multilateral
 * (CABA y Buenos Aires por asignación directa). Todo sale como "borrador a validar con la contadora".
 *
 * Reglas:
 *  - El período es el período contable (AAAA-MM). Facturas: periodo_contable (si está vacío, mes de emisión). OPs: mes de la fecha de la OP.
 *  - No se inventan alícuotas ni fechas: CABA 3% sale del parámetro iibb_alicuota_caba, Buenos Aires de iibb_alicuota_ba (vacío hasta que
 *    lo confirme la contadora). No se calculan vencimientos.
 *  - Lo que el sistema no tiene cargado (retenciones de IVA sufridas, retenciones de IIBB sufridas, DDJJ del mes anterior) se informa
 *    como advertencia y entra con 0; nunca se estima.
 */
import db from "@/lib/db";
import { calcularLibroIva } from "@/lib/libro-iva";

export type Impuesto = "iva" | "sicore" | "iibb";

export interface Paso { concepto: string; importe: number | null; signo?: "+" | "-" | "="; nota?: string; destacado?: boolean }
export interface TablaDetalle {
  titulo: string;
  columnas: { key: string; label: string; tipo?: "texto" | "importe" | "pct" }[];
  filas: Record<string, any>[];
}
export interface Comparacion {
  hay_ddjj: boolean;
  importe_ddjj: number | null;      // resultado de la DDJJ en la misma convención que el cálculo (+ a pagar, − a favor)
  diferencia: number | null;        // calculado − DDJJ
  detalle: string;
}
export interface Liquidacion {
  impuesto: Impuesto;
  periodo: string;
  estado: "borrador";
  titulo: string;
  resultado: number | null;          // + a pagar, − a favor
  resultado_label: string;
  pasos: Paso[];
  detalle: TablaDetalle[];
  comparacion: Comparacion;
  advertencias: string[];
  extra?: Record<string, any>;
}

const r2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function periodoAnterior(periodo: string): string {
  const [y, m] = periodo.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function validarPeriodo(p: string | null): string | null {
  return p && /^\d{4}-(0[1-9]|1[0-2])$/.test(p) ? p : null;
}

async function param(clave: string): Promise<string> {
  const r: any = await db.get(`SELECT valor FROM parametros WHERE clave=?`, [clave]);
  return String(r?.valor ?? "").trim();
}

export async function getAlicuotasIIBB() {
  const caba = await param("iibb_alicuota_caba");
  const ba = await param("iibb_alicuota_ba");
  const num = (s: string) => (s !== "" && Number.isFinite(Number(s)) ? Number(s) : null);
  return { caba: num(caba), ba: num(ba) };
}

/** DDJJ cargadas de un tipo (coincidencia exacta o por prefijo) para un período. */
async function ddjjDelPeriodo(tipoLike: string, periodo: string): Promise<any[]> {
  return db.all(
    `SELECT id, tipo, periodo, monto, saldo_a_favor, fecha_pago, estado, notas
     FROM declaraciones_juradas WHERE tipo LIKE ? AND periodo = ? ORDER BY id`,
    [tipoLike, periodo]
  );
}

const ivaDe = (t: any) => r2(t.iva21 + t.iva105 + t.iva25 + t.iva_otro);

// ─── IVA ──────────────────────────────────────────────────────────────────────

export async function liquidarIVA(periodo: string): Promise<Liquidacion> {
  const advertencias: string[] = [];
  const ventas = await calcularLibroIva("ventas", periodo);
  const compras = await calcularLibroIva("compras", periodo);

  const debito = ivaDe(ventas.totales);
  const credito = ivaDe(compras.totales);
  const percIVA = r2(compras.totales.percepcion_iva);
  // No hay tabla de retenciones de IVA sufridas (Mis Retenciones de ARCA no está importado)
  const retIVA = 0;
  advertencias.push("Retenciones de IVA sufridas: no hay ninguna cargada en el sistema (se toma 0). Cargarlas desde Mis Retenciones de ARCA cuando se importen.");
  if (percIVA === 0) advertencias.push("Percepciones de IVA: las facturas del período no tienen percepciones de IVA cargadas (se toma 0).");

  const prev = periodoAnterior(periodo);
  const ddjjPrev = await ddjjDelPeriodo("IVA", prev);
  let saldoAnterior = 0;
  let notaSaldo = "";
  if (ddjjPrev.length === 0) {
    notaSaldo = `No hay DDJJ de IVA de ${prev} cargada: se toma 0. Si ese mes dejó saldo a favor, hay que cargarlo.`;
    advertencias.push(notaSaldo);
  } else {
    saldoAnterior = r2(ddjjPrev.reduce((s, d) => s + (Number(d.saldo_a_favor) || 0), 0));
    notaSaldo = `Saldo técnico a favor de la DDJJ de IVA ${prev} (${ddjjPrev[0].estado}).`;
  }

  const resultado = r2(debito - credito - percIVA - retIVA - saldoAnterior);

  const desglose = (t: any) => [
    { alicuota: "21%", iva: r2(t.iva21) }, { alicuota: "10,5%", iva: r2(t.iva105) },
    { alicuota: "2,5%", iva: r2(t.iva25) }, { alicuota: "Otras", iva: r2(t.iva_otro) },
  ];
  const filasLibro = (rows: any[]) => rows.map(f => ({
    fecha: f.fecha, comprobante: `${f.tipo_comprobante} ${f.punto_venta ? f.punto_venta + "-" : ""}${f.numero}`,
    tercero: f.razon_social, neto: r2(f.neto_gravado + f.neto_no_gravado + f.exento),
    iva: r2(f.iva21 + f.iva105 + f.iva25 + f.iva_otro), percepcion_iva: r2(f.percepcion_iva),
  }));
  const columnasLibro = (tercero: string): TablaDetalle["columnas"] => [
    { key: "fecha", label: "Fecha" }, { key: "comprobante", label: "Comprobante" }, { key: "tercero", label: tercero },
    { key: "neto", label: "Neto", tipo: "importe" }, { key: "iva", label: "IVA", tipo: "importe" },
  ];

  // Comparación con la DDJJ del mismo período
  const ddjj = await ddjjDelPeriodo("IVA", periodo);
  const comparacion = compararConDDJJ(ddjj, resultado, (d) =>
    d.saldo_a_favor != null && Number(d.saldo_a_favor) > 0 ? -Number(d.saldo_a_favor) : Number(d.monto) || 0);

  return {
    impuesto: "iva", periodo, estado: "borrador", titulo: `IVA ${periodo}`,
    resultado, resultado_label: resultado >= 0 ? "Saldo a pagar" : "Saldo a favor",
    pasos: [
      { concepto: "Débito fiscal (IVA de ventas, Libro IVA Ventas)", importe: debito, signo: "+", nota: `${ventas.facturas.length} comprobantes; las notas de crédito restan` },
      { concepto: "Crédito fiscal (IVA de compras, Libro IVA Compras)", importe: credito, signo: "-", nota: `${compras.facturas.length} comprobantes; las notas de crédito restan` },
      { concepto: "Percepciones de IVA sufridas", importe: percIVA, signo: "-", nota: "Campo percepción IVA de las facturas de compra" },
      { concepto: "Retenciones de IVA sufridas", importe: retIVA, signo: "-", nota: "Sin datos cargados" },
      { concepto: `Saldo a favor del período anterior (${prev})`, importe: saldoAnterior, signo: "-", nota: notaSaldo },
      { concepto: resultado >= 0 ? "Saldo a pagar" : "Saldo a favor para el período siguiente", importe: resultado, signo: "=", destacado: true },
    ],
    detalle: [
      { titulo: "Débito fiscal por alícuota", columnas: [{ key: "alicuota", label: "Alícuota" }, { key: "iva", label: "IVA", tipo: "importe" }], filas: desglose(ventas.totales) },
      { titulo: "Crédito fiscal por alícuota", columnas: [{ key: "alicuota", label: "Alícuota" }, { key: "iva", label: "IVA", tipo: "importe" }], filas: desglose(compras.totales) },
      { titulo: `Libro IVA Ventas (${ventas.facturas.length})`, columnas: columnasLibro("Cliente"), filas: filasLibro(ventas.facturas) },
      { titulo: `Libro IVA Compras (${compras.facturas.length})`, columnas: columnasLibro("Proveedor"), filas: filasLibro(compras.facturas) },
    ],
    comparacion, advertencias,
  };
}

// ─── SICORE ───────────────────────────────────────────────────────────────────

export async function liquidarSICORE(periodo: string): Promise<Liquidacion> {
  const advertencias: string[] = [];
  const rets: any[] = await db.all(
    `SELECT ra.id, ra.importe, ra.base_calculo, ra.alicuota, ra.codigo_regimen, ra.descripcion, ra.certificado_numero,
            op.numero AS op_numero, op.fecha AS op_fecha, op.estado AS op_estado,
            COALESCE(p.razon_social, op.nombre_en_banco) AS proveedor, COALESCE(p.cuit, op.cuit_proveedor) AS cuit
     FROM retenciones_aplicadas ra
     JOIN ordenes_pago op ON op.id = ra.orden_pago_id AND COALESCE(ra.anulada,0)=0
     LEFT JOIN proveedores p ON p.id = op.proveedor_id
     WHERE ra.tipo IN ('ganancias','ganancias_sicore')
       AND substr(op.fecha, 1, 7) = ? AND op.estado IN ('emitida','pagada')
     ORDER BY op.fecha, op.numero, ra.id`,
    [periodo]
  );
  const dia = (f: string) => Number(String(f).slice(8, 10)) || 0;
  const q1 = rets.filter(r => dia(r.op_fecha) <= 15);
  const q2 = rets.filter(r => dia(r.op_fecha) > 15);
  const sum = (a: any[]) => r2(a.reduce((s, r) => s + (Number(r.importe) || 0), 0));
  const total = sum(rets);

  const sinCert = rets.filter(r => !r.certificado_numero).length;
  if (sinCert > 0) advertencias.push(`${sinCert} retención(es) sin número de certificado.`);
  if (rets.length === 0) advertencias.push("No hay OPs con retención de Ganancias en el período.");

  const ddjj = await ddjjDelPeriodo("SICORE%", periodo);
  const comparacion = compararConDDJJ(ddjj, total, (d) => Number(d.monto) || 0);

  const fila = (r: any, q: string) => ({
    quincena: q, fecha: r.op_fecha, op: r.op_numero, proveedor: r.proveedor, cuit: r.cuit,
    regimen: r.codigo_regimen || "", base: r2(r.base_calculo), alicuota: Number(r.alicuota) || 0, retencion: r2(r.importe),
    certificado: r.certificado_numero || "",
  });
  return {
    impuesto: "sicore", periodo, estado: "borrador", titulo: `SICORE – Retenciones de Ganancias ${periodo}`,
    resultado: total, resultado_label: "Retenciones a ingresar",
    pasos: [
      { concepto: "1ª quincena (OPs del 1 al 15)", importe: sum(q1), signo: "+", nota: `${q1.length} retenciones` },
      { concepto: "2ª quincena (OPs del 16 a fin de mes)", importe: sum(q2), signo: "+", nota: `${q2.length} retenciones` },
      { concepto: "Total del mes a ingresar", importe: total, signo: "=", destacado: true },
    ],
    detalle: [{
      titulo: `Retenciones por OP (${rets.length})`,
      columnas: [
        { key: "quincena", label: "Quinc." }, { key: "fecha", label: "Fecha OP" }, { key: "op", label: "OP" }, { key: "proveedor", label: "Proveedor" },
        { key: "regimen", label: "Régimen" }, { key: "base", label: "Base", tipo: "importe" }, { key: "alicuota", label: "Alíc.", tipo: "pct" },
        { key: "retencion", label: "Retención", tipo: "importe" }, { key: "certificado", label: "Certificado" },
      ],
      filas: [...q1.map(r => fila(r, "1ª")), ...q2.map(r => fila(r, "2ª"))],
    }],
    comparacion, advertencias,
  };
}

// ─── IIBB Convenio Multilateral (asignación directa) ─────────────────────────

export const JURISDICCIONES = [
  { codigo: "CABA", nombre: "CABA" },
  { codigo: "BA", nombre: "Buenos Aires" },
];

export async function liquidarIIBB(periodo: string): Promise<Liquidacion> {
  const advertencias: string[] = [];
  const alic = await getAlicuotasIIBB();

  const ventas: any[] = await db.all(
    `SELECT fe.id, fe.fecha_emision, fe.tipo_comprobante, fe.punto_venta, fe.numero, fe.importe_neto, fe.jurisdiccion,
            COALESCE(c.razon_social, fe.cuit_receptor) AS cliente
     FROM facturas_emitidas fe LEFT JOIN clientes c ON c.id = fe.cliente_id
     WHERE COALESCE(NULLIF(fe.periodo_contable,''), strftime('%Y-%m', fe.fecha_emision)) = ?
       AND fe.estado NOT IN ('rechazada','anulada')
     ORDER BY fe.fecha_emision, fe.numero`,
    [periodo]
  );
  // Las notas de crédito restan
  const neto = (v: any) => (String(v.tipo_comprobante || "").startsWith("Nota de Cr") ? -Math.abs(Number(v.importe_neto) || 0) : Number(v.importe_neto) || 0);
  const baseDe = (j: string) => r2(ventas.filter(v => (v.jurisdiccion || "") === j).reduce((s, v) => s + neto(v), 0));
  const baseCABA = baseDe("CABA"), baseBA = baseDe("BA"), baseSin = baseDe("");
  const sinAsignar = ventas.filter(v => !v.jurisdiccion);

  const impCABA = alic.caba != null ? r2(baseCABA * alic.caba) : null;
  const impBA = alic.ba != null ? r2(baseBA * alic.ba) : null;

  if (alic.caba == null) advertencias.push("Falta la alícuota de CABA.");
  if (alic.ba == null) advertencias.push("Alícuota de Buenos Aires sin confirmar: el impuesto de Buenos Aires no se calcula hasta que la contadora la confirme y se cargue.");
  if (sinAsignar.length > 0) advertencias.push(`${sinAsignar.length} venta(s) sin jurisdicción asignada (neto ${fmtAR(baseSin)}): no entran en ninguna jurisdicción hasta asignarlas.`);
  advertencias.push("Retenciones de IIBB sufridas: no hay ninguna cargada en el sistema (se toma 0).");

  const compras = await calcularLibroIva("compras", periodo);
  const percIIBB = r2(compras.totales.percepcion_iibb);
  const sircreb = await ddjjDelPeriodo("SIRCREB%", periodo);
  const percBanc = await ddjjDelPeriodo("Percepción IIBB bancaria%", periodo);
  const sumM = (a: any[]) => r2(a.reduce((s, d) => s + (Number(d.monto) || 0), 0));
  const creditos = r2(percIIBB + sumM(sircreb) + sumM(percBanc));

  const determinado = r2((impCABA ?? 0) + (impBA ?? 0));
  const saldo = r2(determinado - creditos);
  const incompleto = alic.ba == null || sinAsignar.length > 0 || alic.caba == null;

  const ddjj = (await ddjjDelPeriodo("IIBB", periodo));
  const comparacion = compararConDDJJ(ddjj, saldo, (d) =>
    d.saldo_a_favor != null && Number(d.saldo_a_favor) > 0 ? -Number(d.saldo_a_favor) : Number(d.monto) || 0);
  if (incompleto && comparacion.hay_ddjj) comparacion.detalle += " El cálculo está incompleto (ver advertencias): la diferencia no es concluyente.";

  return {
    impuesto: "iibb", periodo, estado: "borrador", titulo: `IIBB Convenio Multilateral ${periodo}`,
    resultado: saldo, resultado_label: saldo >= 0 ? "Saldo informativo a pagar" : "Saldo informativo a favor",
    pasos: [
      { concepto: "Ventas netas asignadas a CABA (base imponible)", importe: baseCABA, signo: "+" },
      { concepto: `Impuesto CABA (alícuota ${alic.caba != null ? pct(alic.caba) : "sin cargar"})`, importe: impCABA, signo: "+", nota: "Base × alícuota" },
      { concepto: "Ventas netas asignadas a Buenos Aires (base imponible)", importe: baseBA, signo: "+" },
      { concepto: `Impuesto Buenos Aires (alícuota ${alic.ba != null ? pct(alic.ba) : "sin confirmar"})`, importe: impBA, signo: "+", nota: alic.ba == null ? "Pendiente de confirmar por la contadora" : "Base × alícuota" },
      { concepto: "Impuesto determinado (CABA + Buenos Aires)", importe: determinado, signo: "=" },
      { concepto: "Percepciones de IIBB sufridas (facturas de compra)", importe: percIIBB, signo: "-" },
      { concepto: "SIRCREB del período (DDJJ cargada)", importe: sumM(sircreb), signo: "-", nota: "Jurisdicción a imputar por la contadora" },
      { concepto: "Percepción IIBB bancaria del período (DDJJ cargada)", importe: sumM(percBanc), signo: "-", nota: "Jurisdicción a imputar por la contadora" },
      { concepto: saldo >= 0 ? "Saldo informativo a pagar" : "Saldo informativo a favor", importe: saldo, signo: "=", destacado: true,
        nota: "Los créditos no tienen jurisdicción en el sistema: se restan en total, la imputación por jurisdicción la define la contadora" },
    ],
    detalle: [
      { titulo: "Ventas netas por jurisdicción",
        columnas: [{ key: "jurisdiccion", label: "Jurisdicción" }, { key: "base", label: "Base imponible", tipo: "importe" }, { key: "impuesto", label: "Impuesto", tipo: "importe" }],
        filas: [
          { jurisdiccion: "CABA", base: baseCABA, impuesto: impCABA },
          { jurisdiccion: "Buenos Aires", base: baseBA, impuesto: impBA },
          { jurisdiccion: "Sin asignar", base: baseSin, impuesto: null },
        ] },
      { titulo: `Ventas del período (${ventas.length})`,
        columnas: [{ key: "fecha", label: "Fecha" }, { key: "comprobante", label: "Comprobante" }, { key: "cliente", label: "Cliente" },
                   { key: "neto", label: "Neto", tipo: "importe" }, { key: "jurisdiccion", label: "Jurisdicción" }],
        filas: ventas.map(v => ({ id: v.id, fecha: v.fecha_emision, comprobante: `${v.tipo_comprobante} ${v.numero}`, cliente: v.cliente,
                                  neto: r2(neto(v)), jurisdiccion: v.jurisdiccion || "" })) },
    ],
    comparacion, advertencias,
    extra: { alicuota_caba: alic.caba, alicuota_ba: alic.ba, ventas_sin_asignar: sinAsignar.length, neto_sin_asignar: baseSin },
  };
}

// ─── Utilidades ───────────────────────────────────────────────────────────────

const fmtAR = (n: number) => "$ " + n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (f: number) => `${(f * 100).toLocaleString("es-AR", { maximumFractionDigits: 3 })}%`;

function compararConDDJJ(ddjj: any[], calculado: number, resultadoDe: (d: any) => number): Comparacion {
  if (ddjj.length === 0) {
    return { hay_ddjj: false, importe_ddjj: null, diferencia: null, detalle: "No hay DDJJ cargada para este período." };
  }
  const imp = r2(ddjj.reduce((s, d) => s + resultadoDe(d), 0));
  const desc = ddjj.map(d => `${d.tipo} ${d.estado}${d.fecha_pago ? ", pagada el " + d.fecha_pago : ""}`).join("; ");
  return { hay_ddjj: true, importe_ddjj: imp, diferencia: r2(calculado - imp), detalle: `DDJJ cargada: ${desc}.` };
}

export async function liquidar(impuesto: Impuesto, periodo: string): Promise<Liquidacion> {
  if (impuesto === "iva") return liquidarIVA(periodo);
  if (impuesto === "sicore") return liquidarSICORE(periodo);
  return liquidarIIBB(periodo);
}

/** Comparativo mensual de un año: calculado contra DDJJ cargada, para los tres impuestos. */
export async function comparativoAnual(anio: number) {
  const out: Record<Impuesto, any[]> = { iva: [], sicore: [], iibb: [] };
  for (let m = 1; m <= 12; m++) {
    const periodo = `${anio}-${String(m).padStart(2, "0")}`;
    for (const imp of ["iva", "sicore", "iibb"] as Impuesto[]) {
      const l = await liquidar(imp, periodo);
      out[imp].push({
        periodo, calculado: l.resultado, ddjj: l.comparacion.importe_ddjj, diferencia: l.comparacion.diferencia,
        hay_ddjj: l.comparacion.hay_ddjj, detalle: l.comparacion.detalle,
        incompleto: l.advertencias.some(a => /sin asignar|sin confirmar|Falta la alícuota/.test(a)),
      });
    }
  }
  return out;
}
