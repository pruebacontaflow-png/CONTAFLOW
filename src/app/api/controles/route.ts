import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { SQL_SALDO_CALCULADO } from "@/lib/fondo-fijo-saldo";
import controlComprobantes from "@/lib/control-comprobantes.json";
import { calcularSistema, resumir, movimientoNetoBancoYCajas, mesesEntre } from "@/lib/cashflow-sistema";

export interface ControlCuadre {
  id: string;
  titulo: string;
  estado: "verde" | "rojo" | "gris";
  detalle: string;
  mes?: string;
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const controles: ControlCuadre[] = [];
  const hoy = new Date().toISOString().slice(0, 10);
  const mesActual = hoy.slice(0, 7);

  // ── 1. Saldo banco = último extracto ─────────────────────────────────────
  try {
    const banco: any = await db.get(`SELECT id, banco, saldo_actual FROM cuentas_bancarias LIMIT 1`);
    if (banco) {
      const extBanco: any = await db.get(
        `SELECT saldo_final FROM extractos_bancarios WHERE cuenta_bancaria_id=? ORDER BY fecha_hasta DESC LIMIT 1`,
        [banco.id]
      );
      if (extBanco) {
        const diff = Math.abs(Number(banco.saldo_actual) - Number(extBanco.saldo_final));
        controles.push({
          id: "banco_vs_extracto",
          titulo: "Saldo banco = último extracto",
          estado: diff < 1 ? "verde" : "rojo",
          detalle: diff < 1
            ? `Saldo ${banco.banco}: $ ${Number(banco.saldo_actual).toLocaleString("es-AR", { minimumFractionDigits: 2 })}`
            : `Diferencia de $ ${diff.toLocaleString("es-AR", { minimumFractionDigits: 2 })} en ${banco.banco} — saldo sistema vs extracto`,
        });
      } else {
        controles.push({ id: "banco_vs_extracto", titulo: "Saldo banco = último extracto", estado: "gris", detalle: "Sin extractos bancarios cargados" });
      }
    }
  } catch {}

  // ── 2. OPs pagadas sin conciliar con extracto ────────────────────────────
  try {
    const sinConciliar: any = await db.get(
      `SELECT COUNT(*) as n, COALESCE(SUM(importe_neto),0) as total
       FROM ordenes_pago WHERE estado='pagada' AND (linea_extracto_id IS NULL OR linea_extracto_id=0) AND COALESCE(medio_pago,'')<>'efectivo'
         AND NOT (origen = 'rendicion' AND numero LIKE 'OPE %')`  // las OPE son pagos en efectivo: no pasan por el banco
    );
    const n = Number(sinConciliar?.n || 0);
    controles.push({
      id: "ops_conciliadas",
      titulo: "OPs pagadas conciliadas con extracto",
      estado: n === 0 ? "verde" : "rojo",
      detalle: n === 0
        ? "Todas las OPs pagadas están vinculadas al extracto"
        : `${n} OP${n !== 1 ? "s" : ""} pagada${n !== 1 ? "s" : ""} sin línea de extracto ($ ${Number(sinConciliar.total).toLocaleString("es-AR", { minimumFractionDigits: 2 })})`,
    });
  } catch {}

  // ── 3. Facturas pagadas con OP ───────────────────────────────────────────
  try {
    const frSinOp: any = await db.get(
      `SELECT COUNT(*) as n FROM facturas_recibidas fr
       WHERE fr.estado='pagada'
         AND tipo_comprobante NOT LIKE 'Nota de Cr%'
         AND NOT EXISTS (SELECT 1 FROM ordenes_pago_items opi JOIN ordenes_pago op ON op.id=opi.orden_pago_id WHERE opi.factura_id=fr.id AND op.estado='pagada')`
    );
    const n = Number(frSinOp?.n || 0);
    controles.push({
      id: "fr_pagadas_con_op",
      titulo: "Facturas pagadas tienen OP asociada",
      estado: n === 0 ? "verde" : "rojo",
      detalle: n === 0
        ? "Todas las facturas marcadas pagadas tienen una OP pagada asociada"
        : `${n} factura${n !== 1 ? "s" : ""} con estado 'pagada' pero sin OP pagada vinculada`,
    });
  } catch {}

  // ── 4. Conciliación ARCA — diferencias pendientes ───────────────────────
  try {
    const arcaDiff: any = await db.get(
      `SELECT COUNT(*) as n FROM diferencias_arca WHERE estado='pendiente'`
    );
    const n = Number(arcaDiff?.n || 0);
    controles.push({
      id: "arca_diferencias",
      titulo: "Sin diferencias pendientes con ARCA",
      estado: n === 0 ? "verde" : "rojo",
      detalle: n === 0
        ? "No hay diferencias pendientes en la conciliación ARCA"
        : `${n} diferencia${n !== 1 ? "s" : ""} pendiente${n !== 1 ? "s" : ""} en conciliación ARCA`,
    });
  } catch {}

  // ── 5. Retenciones del mes con DDJJ SICORE ──────────────────────────────
  try {
    const retMes: any = await db.get(
      `SELECT COUNT(*) as n, COALESCE(SUM(importe),0) as total
       FROM retenciones_aplicadas ra
       JOIN ordenes_pago op ON op.id=ra.orden_pago_id AND COALESCE(ra.anulada,0)=0
       WHERE strftime('%Y-%m', op.fecha)=?`,
      [mesActual]
    );
    const nRet = Number(retMes?.n || 0);
    if (nRet > 0) {
      const djSicore: any = await db.get(
        `SELECT COUNT(*) as n FROM declaraciones_juradas WHERE tipo LIKE '%SICORE%' AND periodo LIKE ? AND estado IN ('presentada','pagada')`,
        [mesActual + "%"]
      );
      const tieneDJ = Number(djSicore?.n || 0) > 0;
      controles.push({
        id: "retenciones_vs_sicore",
        titulo: "Retenciones del mes tienen DDJJ SICORE",
        estado: tieneDJ ? "verde" : "rojo",
        detalle: tieneDJ
          ? `DDJJ SICORE presentada para ${mesActual} (${nRet} retenciones)`
          : `${nRet} retenciones en ${mesActual} sin DDJJ SICORE presentada`,
        mes: mesActual,
      });
    } else {
      controles.push({
        id: "retenciones_vs_sicore",
        titulo: "Retenciones del mes tienen DDJJ SICORE",
        estado: "verde",
        detalle: `Sin retenciones registradas en ${mesActual}`,
        mes: mesActual,
      });
    }
  } catch {}

  // ── 6. Saldo caja chica = movimientos ────────────────────────────────────
  try {
    const cajas: any[] = await db.all(
      `SELECT c.id, c.nombre, c.saldo_actual, c.saldo_inicial, c.fecha_saldo_inicial, ${SQL_SALDO_CALCULADO} AS saldo_calculado
       FROM fondo_fijo_cajas c WHERE c.activa=1`
    );
    const fmt = (n: number) => n.toLocaleString("es-AR", { minimumFractionDigits: 2 });
    for (const caja of cajas) {
      const diff = Math.abs(Number(caja.saldo_actual) - Number(caja.saldo_calculado || 0));
      const sinInicial = !Number(caja.saldo_inicial) && !caja.fecha_saldo_inicial;
      controles.push({
        id: `caja_chica_${caja.id}`,
        titulo: `Saldo caja "${caja.nombre}" = saldo inicial + movimientos`,
        estado: diff < 1 ? "verde" : "rojo",
        detalle: diff < 1
          ? `Saldo $ ${fmt(Number(caja.saldo_actual))} coincide con saldo inicial + movimientos`
          : `Diferencia de $ ${fmt(diff)} en caja "${caja.nombre}"${sinInicial ? " (la caja no tiene saldo inicial cargado: se carga en Fondo Fijo)" : ""}`,
      });
    }
  } catch {}

  // ── 7. Asientos: debe = haber ────────────────────────────────────────────
  try {
    const asientos: any = await db.get(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN ABS(debe - haber) > 0.01 THEN 1 ELSE 0 END) as desequilibrados
       FROM (SELECT asiento_id, SUM(debe) as debe, SUM(haber) as haber FROM asientos_lineas GROUP BY asiento_id)`
    );
    const total = Number(asientos?.total || 0);
    const desq = Number(asientos?.desequilibrados || 0);
    if (total === 0) {
      controles.push({ id: "asientos_balance", titulo: "Asientos contables balanceados (debe = haber)", estado: "gris", detalle: "Sin asientos contables registrados" });
    } else {
      controles.push({
        id: "asientos_balance",
        titulo: "Asientos contables balanceados (debe = haber)",
        estado: desq === 0 ? "verde" : "rojo",
        detalle: desq === 0
          ? `${total} asiento${total !== 1 ? "s" : ""} balanceado${total !== 1 ? "s" : ""}`
          : `${desq} de ${total} asientos con debe ≠ haber`,
      });
    }
  } catch {}

  // ── 7b. Cobertura de asientos ────────────────────────────────────────────
  try {
    const frSinA: any = await db.get(
      `SELECT COUNT(*) as n FROM facturas_recibidas fr
       WHERE fr.estado NOT IN ('anulada','anulada_nc','rechazada','a_revisar')
         AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fr.id AND a.referencia_tipo='factura_recibida' AND a.reversa_de IS NULL AND a.reversado_por IS NULL)`
    );
    const feSinA: any = await db.get(
      `SELECT COUNT(*) as n FROM facturas_emitidas fe
       WHERE fe.estado NOT IN ('anulada','a_revisar')
         AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fe.id AND a.referencia_tipo='factura_emitida' AND a.tipo<>'cobro' AND a.reversa_de IS NULL AND a.reversado_por IS NULL)`
    );
    const opSinA: any = await db.get(
      `SELECT COUNT(*) as n FROM ordenes_pago op
       WHERE op.estado = 'pagada'
         AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=op.id AND a.referencia_tipo='orden_pago' AND a.reversa_de IS NULL AND a.reversado_por IS NULL)`
    );
    const frN = Number(frSinA?.n || 0);
    const feN = Number(feSinA?.n || 0);
    const opN = Number(opSinA?.n || 0);
    const sinA = frN + feN + opN;
    controles.push({
      id: "asientos_cobertura",
      titulo: "Todos los movimientos tienen asiento contable",
      estado: sinA === 0 ? "verde" : "rojo",
      detalle: sinA === 0
        ? "Todos los movimientos tienen asiento generado"
        : `Sin asiento: ${frN > 0 ? `${frN} FR` : ""} ${feN > 0 ? `${feN} FE` : ""} ${opN > 0 ? `${opN} OP` : ""}`.trim(),
    });
  } catch {}

  // ── Regla de la reunión 18/12: comprobante ↔ asiento vigente (o reverso) ──
  try {
    const contar = async (lista: string[][]) => {
      const partes: string[] = [];
      for (const [nombre, sql] of lista) {
        const r: any = await db.get(sql);
        if (Number(r?.n)) partes.push(`${r.n} ${nombre}`);
      }
      return partes;
    };
    const sin = await contar(controlComprobantes.sinAsiento);
    const huerfanos = await contar(controlComprobantes.sinComprobante);
    const ok = sin.length === 0 && huerfanos.length === 0;
    controles.push({
      id: "comprobante_asiento",
      titulo: "Todo comprobante tiene asiento y todo asiento tiene comprobante vigente (o es un reverso)",
      estado: ok ? "verde" : "rojo",
      detalle: ok ? "Comprobantes y asientos coinciden uno a uno"
        : [sin.length ? `Comprobantes sin asiento: ${sin.join(", ")}` : "", huerfanos.length ? `Asientos vigentes sin comprobante vigente: ${huerfanos.join(", ")}` : ""].filter(Boolean).join(" · "),
    });
  } catch (e) { console.error("control comprobante_asiento", e); }

  // ── 8. Facturas pendientes de pago sin OP emitida ───────────────────────
  try {
    const frVencidas: any = await db.get(
      `SELECT COUNT(*) as n FROM facturas_recibidas
       WHERE estado='pendiente_pago'
         AND tipo_comprobante NOT LIKE 'Nota de Cr%'
         AND fecha_vencimiento < ?`,
      [hoy]
    );
    const n = Number(frVencidas?.n || 0);
    controles.push({
      id: "fr_vencidas",
      titulo: "Facturas vencidas sin pagar",
      estado: n === 0 ? "verde" : "rojo",
      detalle: n === 0
        ? "No hay facturas vencidas pendientes de pago"
        : `${n} factura${n !== 1 ? "s" : ""} vencida${n !== 1 ? "s" : ""} con estado pendiente_pago`,
    });
  } catch {}

  // ── 9. Estados inconsistentes en facturas emitidas ──────────────────────
  try {
    const feRaro: any = await db.get(
      `SELECT COUNT(*) as n FROM facturas_emitidas
       WHERE estado NOT IN ('pendiente_revision','requiere_revision','cobro_pendiente','cobrada','anulada','rechazada','a_revisar')
         AND estado IS NOT NULL AND estado != ''`
    );
    const n = Number(feRaro?.n || 0);
    controles.push({
      id: "fe_estados",
      titulo: "Estados de facturas emitidas son válidos",
      estado: n === 0 ? "verde" : "rojo",
      detalle: n === 0
        ? "Todos los estados de facturas emitidas son válidos"
        : `${n} factura${n !== 1 ? "s" : ""} emitida${n !== 1 ? "s" : ""} con estado desconocido`,
    });
  } catch {}

  const money = (n: number) => `$ ${n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // ── 10. Ninguna línea de asiento en una cuenta "por defecto" ────────────
  try {
    const params: any[] = await db.all(`SELECT clave, valor FROM parametros WHERE clave LIKE 'cuenta\\_%default%' ESCAPE '\\'`);
    const bancos: any[] = await db.all(`SELECT cuenta_contable_id AS id FROM cuentas_bancarias WHERE cuenta_contable_id IS NOT NULL`);
    const idsBanco = new Set(bancos.map(b => Number(b.id)));
    const hallazgos: string[] = [];
    for (const p of params) {
      const pc: any = await db.get(`SELECT id, codigo, nombre FROM plan_cuentas WHERE codigo = ?`, [String(p.valor)]);
      if (!pc || idsBanco.has(Number(pc.id))) continue;
      const u: any = await db.get(`SELECT COUNT(*) AS n, COUNT(DISTINCT asiento_id) AS a FROM asientos_lineas WHERE cuenta_id = ?`, [pc.id]);
      if (Number(u?.n) > 0) hallazgos.push(`${pc.codigo} ${pc.nombre}: ${u.n} líneas en ${u.a} asientos`);
    }
    const sinCuentaProv: any = await db.get(
      `SELECT COUNT(*) AS n FROM asientos a
       JOIN facturas_recibidas fr ON fr.id = a.referencia_id
       JOIN proveedores p ON p.id = fr.proveedor_id
       WHERE a.referencia_tipo = 'factura_recibida' AND a.tipo = 'compra' AND a.reversa_de IS NULL AND a.reversado_por IS NULL
         AND NOT EXISTS (SELECT 1 FROM asientos_lineas al WHERE al.asiento_id = a.id AND al.cuenta_id = p.cuenta_contable_id AND al.debe <> 0)`
    );
    if (Number(sinCuentaProv?.n) > 0) hallazgos.push(`${sinCuentaProv.n} asientos de compra sin línea en la cuenta del proveedor`);
    controles.push({
      id: "asientos_cuenta_default",
      titulo: "Ninguna línea de asiento usa una cuenta por defecto",
      estado: hallazgos.length === 0 ? "verde" : "rojo",
      detalle: hallazgos.length === 0 ? "Ninguna línea usa cuentas por defecto" : hallazgos.join(" · "),
    });
  } catch {}

  // ── 11. Saldo 21101 Proveedores = facturas recibidas pendientes de pago ─
  try {
    const s: any = await db.get(
      `SELECT COALESCE(SUM(al.haber),0) - COALESCE(SUM(al.debe),0) AS saldo
       FROM asientos_lineas al JOIN plan_cuentas pc ON pc.id = al.cuenta_id WHERE pc.codigo = '21101'`
    );
    const pend: any = await db.get(`SELECT COALESCE(SUM(importe_total - COALESCE((SELECT SUM(CASE WHEN i.importe=0 THEN facturas_recibidas.importe_total ELSE i.importe END) FROM ordenes_pago_items i JOIN ordenes_pago o ON o.id=i.orden_pago_id AND o.estado='pagada' WHERE i.factura_id=facturas_recibidas.id),0)),0) AS total, COUNT(*) AS n FROM facturas_recibidas WHERE estado = 'pendiente_pago'`);
    const saldo = Number(s?.saldo || 0);
    const esperado = Number(pend?.total || 0);
    const diff = saldo - esperado;
    let detalle = `Saldo 21101 ${money(saldo)} = pendiente de pago ${money(esperado)} (${pend?.n} facturas)`;
    if (Math.abs(diff) >= 1) {
      const sinA: any = await db.get(
        `SELECT COUNT(*) AS n, COALESCE(SUM(fr.importe_total),0) AS t FROM facturas_recibidas fr
         WHERE fr.estado NOT IN ('anulada','anulada_nc','rechazada')
           AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id = fr.id AND a.referencia_tipo = 'factura_recibida' AND a.tipo = 'compra' AND a.reversa_de IS NULL AND a.reversado_por IS NULL)`
      );
      detalle = `Saldo 21101 ${money(saldo)} vs pendiente de pago ${money(esperado)} (${pend?.n} facturas): diferencia ${money(diff)}. ` +
        `${sinA?.n} facturas sin asiento de compra (proveedor sin cuenta) por ${money(Number(sinA?.t || 0))}; diferencia restante al imputarlas: ${money(diff + Number(sinA?.t || 0))}`;
    }
    controles.push({
      id: "saldo_proveedores",
      titulo: "Saldo 21101 Proveedores = facturas pendientes de pago",
      estado: Math.abs(diff) < 1 ? "verde" : "rojo",
      detalle,
    });
  } catch {}

  // ── 12. Saldo 11301 Deudores por Ventas = facturas emitidas pendientes ──
  try {
    const s: any = await db.get(
      `SELECT COALESCE(SUM(al.debe),0) - COALESCE(SUM(al.haber),0) AS saldo
       FROM asientos_lineas al JOIN plan_cuentas pc ON pc.id = al.cuenta_id WHERE pc.codigo = '11301'`
    );
    const pend: any = await db.get(`SELECT COALESCE(SUM(importe_total),0) AS total, COUNT(*) AS n FROM facturas_emitidas WHERE estado NOT IN ('cobrada','anulada','rechazada','a_revisar')`);
    const saldo = Number(s?.saldo || 0);
    const esperado = Number(pend?.total || 0);
    const diff = saldo - esperado;
    controles.push({
      id: "saldo_deudores",
      titulo: "Saldo 11301 Deudores por Ventas = facturas emitidas pendientes de cobro",
      estado: Math.abs(diff) < 1 ? "verde" : "rojo",
      detalle: Math.abs(diff) < 1
        ? `Saldo 11301 ${money(saldo)} = pendiente de cobro ${money(esperado)} (${pend?.n} facturas)`
        : `Saldo 11301 ${money(saldo)} vs pendiente de cobro ${money(esperado)} (${pend?.n} facturas): diferencia ${money(diff)}`,
    });
  } catch {}

  // ── 18. Lotes ejecutados con todas sus OP ────────────────────────────────
  try {
    const it: any = await db.get(`SELECT COUNT(DISTINCT l.id) AS lotes, COUNT(*) AS items FROM lotes_pago_items li JOIN lotes_pago l ON l.id=li.lote_id JOIN facturas_recibidas fr ON fr.id=li.factura_id
       WHERE l.estado='ejecutado' AND fr.estado NOT IN ('anulada','anulada_nc','rechazada')
         AND NOT EXISTS (SELECT 1 FROM ordenes_pago op WHERE op.id=li.op_id AND op.estado<>'anulada')
         AND NOT EXISTS (SELECT 1 FROM ordenes_pago_items i JOIN ordenes_pago o ON o.id=i.orden_pago_id AND o.estado='pagada' WHERE i.factura_id=li.factura_id)`);
    const par: any = await db.get(`SELECT COUNT(DISTINCT l.id) AS lotes FROM lotes_pago_items li JOIN lotes_pago l ON l.id=li.lote_id JOIN ordenes_pago op ON op.id=li.op_id AND op.estado<>'anulada' WHERE l.estado<>'ejecutado'`);
    const varios: any = await db.get(`SELECT COUNT(*) AS n FROM lotes_pago_items li JOIN lotes_pago l ON l.id=li.lote_id WHERE l.estado='ejecutado' AND li.factura_id IS NULL`);
    const nIt = Number(it?.items || 0), nPar = Number(par?.lotes || 0);
    controles.push({
      id: "lotes_con_ops",
      titulo: "Lotes pagados o ejecutados con todas sus OP",
      estado: nIt === 0 && nPar === 0 ? "verde" : "rojo",
      detalle: (nIt === 0 && nPar === 0
        ? "Toda factura de un lote ejecutado tiene su orden de pago pagada y ningún lote tiene OP sin estar ejecutado."
        : `${nIt} facturas de ${it?.lotes} lotes ejecutados no tienen orden de pago pagada (lotes de la planilla histórica cargados sin OP)${nPar ? `; ${nPar} lotes tienen OP sin estar ejecutados` : ""}.`)
        + ` Además ${Number(varios?.n || 0)} pagos varios de la planilla (sueldos, VEP, honorarios) no tienen factura: no generan OP.`,
    });
  } catch {}

  // ── 19. Recibos con asiento y con comisión calculada ─────────────────────
  try {
    const sa: any = await db.get(`SELECT COUNT(*) AS n FROM recibos_cobro r WHERE COALESCE(r.anulado,0)=0 AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_tipo='recibo_cobro' AND a.referencia_id=r.id AND a.reversa_de IS NULL AND a.reversado_por IS NULL)`);
    const sc: any = await db.get(`SELECT COUNT(DISTINCT f.id) AS n FROM recibos_cobro r JOIN recibos_cobro_items ri ON ri.recibo_id=r.id JOIN facturas_emitidas f ON f.id=ri.factura_id
       WHERE COALESCE(r.anulado,0)=0 AND (f.estado<>'cobrada' OR COALESCE(f.estado_cobro,'')<>'Cobrado' OR COALESCE(f.fecha_cobro,'')='')`);
    const nA = Number(sa?.n || 0), nC = Number(sc?.n || 0);
    controles.push({
      id: "recibos_asiento_comision",
      titulo: "Recibos de cobro con asiento y con comisión calculada",
      estado: nA === 0 && nC === 0 ? "verde" : "rojo",
      detalle: nA === 0 && nC === 0
        ? "Todo recibo vigente tiene su asiento y dejó la factura cobrada con fecha de cobro (la comisión del comercial se calcula sola)."
        : `Recibos vigentes sin asiento: ${nA}. Recibos cuya factura no quedó cobrada con fecha de cobro (sin comisión calculada): ${nC}.`,
    });
  } catch {}

  // ── 20. Cash Flow real = movimiento neto de bancos + cajas ───────────────
  try {
    const anio = hoy.slice(0, 4);
    const meses = mesesEntre(`${anio}-01-01`, hoy);
    const r = await calcularSistema(db, { desde: `${anio}-01-01`, hasta: `${anio}-12-31`, moneda: "ARS", hoy });
    const res = resumir(r.items, mesesEntre(`${anio}-01-01`, `${anio}-12-31`), r.saldoInicial.total, hoy, r.anclas);
    const difs: string[] = [];
    for (const m of res.meses) {
      if (!meses.includes(m.id)) continue;
      const indep = await movimientoNetoBancoYCajas(db, m.id, "ARS");
      const d = m.real.neto - m.real.sinConciliar - indep;
      if (Math.abs(d) >= 1) difs.push(`${m.id}: ${money(d)}`);
    }
    controles.push({
      id: "cashflow_cuadra",
      titulo: "Cash Flow real del mes = movimiento neto de bancos + cajas",
      estado: difs.length === 0 ? "verde" : "rojo",
      detalle: difs.length === 0
        ? `Los ${meses.length} meses de ${anio} cuadran al peso con el movimiento neto de extractos y cajas (lo sin conciliar se excluye: son OP/cobros aún sin extracto).`
        : `Meses que no cuadran: ${difs.join("; ")}`,
    });
  } catch {}

  // ── 21. Comprobantes que no impactaron en algún módulo ───────────────────
  try {
    const partes: string[] = [];
    for (const [nombre, sql] of [["facturas cobradas sin asiento de cobro","SELECT COUNT(*) AS n FROM facturas_emitidas f WHERE f.estado='cobrada' AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=f.id AND a.referencia_tipo='factura_emitida' AND a.tipo LIKE '%cobro%' AND a.reversa_de IS NULL AND a.reversado_por IS NULL) AND NOT EXISTS (SELECT 1 FROM recibos_cobro_items ri JOIN recibos_cobro r ON r.id=ri.recibo_id AND COALESCE(r.anulado,0)=0 WHERE ri.factura_id=f.id)"],["facturas cobradas sin fecha de cobro (no entran al Cash Flow real ni a la comisión)","SELECT COUNT(*) AS n FROM facturas_emitidas WHERE estado='cobrada' AND (COALESCE(fecha_cobro,'')='' OR COALESCE(estado_cobro,'')<>'Cobrado')"],["facturas recibidas pagadas sin fecha de pago","SELECT COUNT(*) AS n FROM facturas_recibidas WHERE estado='pagada' AND COALESCE(fecha_pago,'')=''"],["OP pagadas sin asiento de pago vigente","SELECT COUNT(*) AS n FROM ordenes_pago o WHERE o.estado='pagada' AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_tipo IN ('orden_pago','rendicion') AND a.referencia_id=o.id AND a.reversa_de IS NULL AND a.reversado_por IS NULL)"],["retenciones sin número de certificado","SELECT COUNT(*) AS n FROM retenciones_aplicadas WHERE COALESCE(anulada,0)=0 AND COALESCE(certificado_numero,'')=''"]] as [string, string][]) {
      const r: any = await db.get(sql); const n = Number(r?.n || 0); if (n) partes.push(`${n} ${nombre}`);
    }
    controles.push({
      id: "impacto_matriz",
      titulo: "Comprobantes que impactaron en todos los módulos (matriz de integración)",
      estado: partes.length === 0 ? "verde" : "rojo",
      detalle: partes.length === 0 ? "Cobros con asiento y fecha, pagos con fecha y asiento, retenciones con certificado." : partes.join("; "),
    });
  } catch {}

  return NextResponse.json({ controles, generado: new Date().toISOString() });
}
