/**
 * Corre todos los controles de cuadre directamente sobre la DB
 * y muestra el resultado con verde/rojo.
 */
import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

const hoy = new Date().toISOString().slice(0, 10);
const mesActual = hoy.slice(0, 7);

function verde(msg) { return `✅ ${msg}`; }
function rojo(msg)  { return `🔴 ${msg}`; }
function gris(msg)  { return `⬜ ${msg}`; }

const resultados = [];

// 1. Saldo banco = último extracto
{
  const banco = await c.execute('SELECT id, banco, saldo_actual FROM cuentas_bancarias LIMIT 1');
  if (banco.rows.length) {
    const bid = banco.rows[0][0], bnombre = banco.rows[0][1], bsaldo = Number(banco.rows[0][2]);
    const ext = await c.execute('SELECT saldo_final FROM extractos_bancarios WHERE cuenta_bancaria_id=? ORDER BY fecha_hasta DESC LIMIT 1', [bid]);
    if (ext.rows.length) {
      const diff = Math.abs(bsaldo - Number(ext.rows[0][0]));
      resultados.push(diff < 1 ? verde(`Saldo banco = extracto: $ ${bsaldo.toLocaleString('es-AR')}`) : rojo(`Saldo banco ≠ extracto: diferencia $ ${diff.toLocaleString('es-AR')}`));
    } else resultados.push(gris('Saldo banco: sin extractos cargados'));
  }
}

// 2. OPs pagadas sin conciliar
{
  const r = await c.execute("SELECT COUNT(*) as n, COALESCE(SUM(importe_neto),0) as t FROM ordenes_pago WHERE estado='pagada' AND (linea_extracto_id IS NULL OR linea_extracto_id=0) AND COALESCE(medio_pago,'')<>'efectivo' AND NOT (origen = 'rendicion' AND numero LIKE 'OPE %')");
  const n = Number(r.rows[0][0]);
  resultados.push(n === 0 ? verde('OPs pagadas conciliadas con extracto') : rojo(`${n} OPs pagadas sin conciliar con extracto`));
}

// 3. Facturas pagadas con OP
{
  const r = await c.execute("SELECT COUNT(*) as n FROM facturas_recibidas fr WHERE fr.estado='pagada' AND tipo_comprobante NOT LIKE 'Nota de Cr%' AND NOT EXISTS (SELECT 1 FROM ordenes_pago_items opi JOIN ordenes_pago op ON op.id=opi.orden_pago_id WHERE opi.factura_id=fr.id AND op.estado='pagada')");
  const n = Number(r.rows[0][0]);
  resultados.push(n === 0 ? verde('Facturas pagadas tienen OP asociada') : rojo(`${n} facturas con estado pagada sin OP pagada`));
}

// 4. Diferencias ARCA pendientes
{
  const r = await c.execute("SELECT COUNT(*) FROM diferencias_arca WHERE estado='pendiente'");
  const n = Number(r.rows[0][0]);
  resultados.push(n === 0 ? verde('Sin diferencias pendientes con ARCA') : rojo(`${n} diferencias pendientes con ARCA`));
}

// 5. Retenciones del mes con DDJJ SICORE
{
  const r = await c.execute("SELECT COUNT(*) as n, COALESCE(SUM(importe),0) as t FROM retenciones_aplicadas ra JOIN ordenes_pago op ON op.id=ra.orden_pago_id WHERE strftime('%Y-%m', op.fecha)=?", [mesActual]);
  const nRet = Number(r.rows[0][0]);
  if (nRet > 0) {
    const dj = await c.execute("SELECT COUNT(*) FROM declaraciones_juradas WHERE tipo LIKE '%SICORE%' AND periodo LIKE ? AND estado IN ('presentada','pagada')", [mesActual + '%']);
    const tiene = Number(dj.rows[0][0]) > 0;
    resultados.push(tiene ? verde(`Retenciones ${mesActual}: DDJJ SICORE presentada (${nRet} retenciones)`) : rojo(`${nRet} retenciones en ${mesActual} sin DDJJ SICORE`));
  } else {
    resultados.push(verde(`Sin retenciones en ${mesActual}`));
  }
}

// 6. Saldo caja chica = saldo inicial + movimientos (mismo cálculo que /api/controles)
{
  const cajas = await c.execute(`SELECT c.id, c.nombre, c.saldo_actual, c.saldo_inicial, c.fecha_saldo_inicial,
    COALESCE(c.saldo_inicial, 0) + COALESCE((SELECT SUM(CASE WHEN m.tipo IN ('ingreso','reposicion') THEN m.importe ELSE -m.importe END)
      FROM fondo_fijo_movimientos m WHERE m.caja_id = c.id
      AND (COALESCE(c.fecha_saldo_inicial,'') = '' OR COALESCE(m.fecha,'') = '' OR m.fecha >= c.fecha_saldo_inicial)), 0) AS calculado
    FROM fondo_fijo_cajas c WHERE c.activa=1`);
  for (const caja of cajas.rows) {
    const diff = Math.abs(Number(caja.saldo_actual) - Number(caja.calculado));
    const sinInicial = !Number(caja.saldo_inicial) && !caja.fecha_saldo_inicial;
    resultados.push(diff < 1 ? verde(`Caja "${caja.nombre}": saldo coincide con saldo inicial + movimientos`) : rojo(`Caja "${caja.nombre}": diferencia $ ${diff.toLocaleString('es-AR')}${sinInicial ? ' (sin saldo inicial cargado)' : ''}`));
  }
  if (cajas.rows.length === 0) resultados.push(gris('Sin cajas chicas configuradas'));
}

// 7. Asientos: debe = haber
{
  const r = await c.execute("SELECT COUNT(*) as total, SUM(CASE WHEN ABS(debe - haber) > 0.01 THEN 1 ELSE 0 END) as desq FROM (SELECT asiento_id, SUM(debe) as debe, SUM(haber) as haber FROM asientos_lineas GROUP BY asiento_id)");
  const total = Number(r.rows[0][0]);
  const desq  = Number(r.rows[0][1]);
  if (total === 0) resultados.push(gris('Asientos: sin registros'));
  else resultados.push(desq === 0 ? verde(`${total} asientos balanceados (debe = haber)`) : rojo(`${desq}/${total} asientos con debe ≠ haber`));
}

// 7b. Cobertura asientos
{
  const frSinA = await c.execute("SELECT COUNT(*) FROM facturas_recibidas fr WHERE fr.estado NOT IN ('anulada','anulada_nc','rechazada') AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fr.id AND a.referencia_tipo='factura_recibida')");
  const feSinA = await c.execute("SELECT COUNT(*) FROM facturas_emitidas fe WHERE fe.estado NOT IN ('anulada') AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fe.id AND a.referencia_tipo='factura_emitida')");
  const opSinA = await c.execute("SELECT COUNT(*) FROM ordenes_pago op WHERE op.estado IN ('emitida','pagada') AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=op.id AND a.referencia_tipo='orden_pago')");
  const frN = Number(frSinA.rows[0][0]), feN = Number(feSinA.rows[0][0]), opN = Number(opSinA.rows[0][0]);
  const sinA = frN + feN + opN;
  resultados.push(sinA === 0 ? verde('Todos los movimientos tienen asiento contable') : rojo(`Sin asiento: ${frN > 0 ? frN + ' FR' : ''} ${feN > 0 ? feN + ' FE' : ''} ${opN > 0 ? opN + ' OP' : ''}`.trim()));
}

// 8. Facturas vencidas sin pagar
{
  const r = await c.execute("SELECT COUNT(*) FROM facturas_recibidas WHERE estado='pendiente_pago' AND tipo_comprobante NOT LIKE 'Nota de Cr%' AND fecha_vencimiento < ?", [hoy]);
  const n = Number(r.rows[0][0]);
  resultados.push(n === 0 ? verde('Sin facturas vencidas sin pagar') : rojo(`${n} facturas vencidas con estado pendiente_pago`));
}

// 9. Estados inconsistentes FE
{
  const r = await c.execute("SELECT COUNT(*) FROM facturas_emitidas WHERE estado NOT IN ('pendiente_revision','requiere_revision','cobro_pendiente','cobrada','anulada','rechazada') AND estado IS NOT NULL AND estado != ''");
  const n = Number(r.rows[0][0]);
  resultados.push(n === 0 ? verde('Estados de facturas emitidas son válidos') : rojo(`${n} facturas emitidas con estado desconocido`));
}

const $ = (n) => Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// 10. Ninguna línea de asiento en una cuenta "por defecto"
// Cuentas por defecto = parametros cuenta_*default*, salvo la cuenta contable de un banco real.
{
  const params = await c.execute("SELECT clave, valor FROM parametros WHERE clave LIKE 'cuenta\\_%default%' ESCAPE '\\'");
  const bancos = await c.execute('SELECT cuenta_contable_id FROM cuentas_bancarias WHERE cuenta_contable_id IS NOT NULL');
  const idsBanco = new Set(bancos.rows.map(r => Number(r[0])));
  const hallazgos = [];
  for (const p of params.rows) {
    const pc = await c.execute('SELECT id, codigo, nombre FROM plan_cuentas WHERE codigo=?', [String(p[1])]);
    if (!pc.rows.length || idsBanco.has(Number(pc.rows[0][0]))) continue;
    const u = await c.execute('SELECT COUNT(*), COUNT(DISTINCT asiento_id) FROM asientos_lineas WHERE cuenta_id=?', [pc.rows[0][0]]);
    const n = Number(u.rows[0][0]);
    if (n > 0) hallazgos.push(`${pc.rows[0][1]} ${pc.rows[0][2]} (${p[0]}): ${n} líneas en ${u.rows[0][1]} asientos`);
  }
  // Compras: la cuenta de gasto debe ser la del proveedor
  const dist = await c.execute(`
    SELECT COUNT(*) FROM asientos a
    JOIN facturas_recibidas fr ON fr.id=a.referencia_id
    JOIN proveedores p ON p.id=fr.proveedor_id
    WHERE a.referencia_tipo='factura_recibida' AND a.tipo='compra'
      AND NOT EXISTS (SELECT 1 FROM asientos_lineas al WHERE al.asiento_id=a.id AND al.cuenta_id=p.cuenta_contable_id AND al.debe<>0)`);
  const dN = Number(dist.rows[0][0]);
  if (dN > 0) hallazgos.push(`${dN} asientos de compra sin línea en la cuenta contable del proveedor`);
  resultados.push(hallazgos.length === 0 ? verde('Ninguna línea de asiento usa una cuenta por defecto') : rojo(`Líneas en cuentas por defecto: ${hallazgos.join(' | ')}`));
}

// 11. Saldo 21101 Proveedores = facturas recibidas pendientes de pago
{
  const cta = await c.execute("SELECT id FROM plan_cuentas WHERE codigo='21101'");
  const id = cta.rows[0][0];
  const s = await c.execute('SELECT COALESCE(SUM(haber),0) - COALESCE(SUM(debe),0) FROM asientos_lineas WHERE cuenta_id=?', [id]);
  const saldo = Number(s.rows[0][0]);
  const pend = await c.execute("SELECT COALESCE(SUM(importe_total),0), COUNT(*) FROM facturas_recibidas WHERE estado='pendiente_pago'");
  const esperado = Number(pend.rows[0][0]);
  const diff = saldo - esperado;
  if (Math.abs(diff) < 1) {
    resultados.push(verde(`Saldo 21101 Proveedores = facturas pendientes de pago: $ ${$(saldo)}`));
  } else {
    const sinA = await c.execute("SELECT COUNT(*), COALESCE(SUM(fr.importe_total),0) FROM facturas_recibidas fr WHERE fr.estado NOT IN ('anulada','anulada_nc','rechazada') AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=fr.id AND a.referencia_tipo='factura_recibida' AND a.tipo='compra')");
    const sinN = Number(sinA.rows[0][0]), sinT = Number(sinA.rows[0][1]);
    resultados.push(rojo(`Saldo 21101 = $ ${$(saldo)} vs pendiente de pago $ ${$(esperado)} (${pend.rows[0][1]} facturas): diferencia $ ${$(diff)}. Facturas sin asiento de compra (proveedor sin cuenta): ${sinN} por $ ${$(sinT)}; diferencia restante tras imputarlas: $ ${$(diff + sinT)}`));
  }
}

// 12. Saldo 11301 Deudores por Ventas = facturas emitidas pendientes de cobro
{
  const cta = await c.execute("SELECT id FROM plan_cuentas WHERE codigo='11301'");
  const id = cta.rows[0][0];
  const s = await c.execute('SELECT COALESCE(SUM(debe),0) - COALESCE(SUM(haber),0) FROM asientos_lineas WHERE cuenta_id=?', [id]);
  const saldo = Number(s.rows[0][0]);
  const pend = await c.execute("SELECT COALESCE(SUM(importe_total),0), COUNT(*) FROM facturas_emitidas WHERE estado NOT IN ('cobrada','anulada','rechazada')");
  const esperado = Number(pend.rows[0][0]);
  const diff = saldo - esperado;
  resultados.push(Math.abs(diff) < 1
    ? verde(`Saldo 11301 Deudores por Ventas = facturas emitidas pendientes de cobro: $ ${$(saldo)} (${pend.rows[0][1]} facturas pendientes)`)
    : rojo(`Saldo 11301 = $ ${$(saldo)} vs pendiente de cobro $ ${$(esperado)} (${pend.rows[0][1]} facturas): diferencia $ ${$(diff)}`));
}

// 13. Comprobante ↔ asiento vigente (o reverso)
{
  const { readFileSync } = await import('node:fs');
  const cc = JSON.parse(readFileSync(new URL('../src/lib/control-comprobantes.json', import.meta.url), 'utf8'));
  const contar = async (lista) => {
    const partes = [];
    for (const [nombre, sql] of lista) { const r = await c.execute(sql); const n = Number(r.rows[0][0]); if (n) partes.push(`${n} ${nombre}`); }
    return partes;
  };
  const sin = await contar(cc.sinAsiento), huerf = await contar(cc.sinComprobante);
  resultados.push(!sin.length && !huerf.length
    ? verde('Todo comprobante tiene asiento y todo asiento tiene comprobante vigente (o es un reverso)')
    : rojo(`Comprobante ↔ asiento. Sin asiento: ${sin.join(', ') || 'ninguno'}. Asientos sin comprobante vigente: ${huerf.join(', ') || 'ninguno'}`));
}

// 14. Lotes ejecutados con todas sus OP
{
  const it = (await c.execute(`SELECT COUNT(DISTINCT l.id) AS lotes, COUNT(*) AS items FROM lotes_pago_items li JOIN lotes_pago l ON l.id=li.lote_id JOIN facturas_recibidas fr ON fr.id=li.factura_id
       WHERE l.estado='ejecutado' AND fr.estado NOT IN ('anulada','anulada_nc','rechazada')
         AND NOT EXISTS (SELECT 1 FROM ordenes_pago op WHERE op.id=li.op_id AND op.estado<>'anulada')
         AND NOT EXISTS (SELECT 1 FROM ordenes_pago_items i JOIN ordenes_pago o ON o.id=i.orden_pago_id AND o.estado='pagada' WHERE i.factura_id=li.factura_id)`)).rows[0];
  const par = Number((await c.execute(`SELECT COUNT(DISTINCT l.id) AS lotes FROM lotes_pago_items li JOIN lotes_pago l ON l.id=li.lote_id JOIN ordenes_pago op ON op.id=li.op_id AND op.estado<>'anulada' WHERE l.estado<>'ejecutado'`)).rows[0][0]);
  const varios = Number((await c.execute(`SELECT COUNT(*) AS n FROM lotes_pago_items li JOIN lotes_pago l ON l.id=li.lote_id WHERE l.estado='ejecutado' AND li.factura_id IS NULL`)).rows[0][0]);
  const nIt = Number(it[1]);
  resultados.push(nIt === 0 && par === 0
    ? verde('Todo lote ejecutado tiene sus OP pagadas')
    : rojo(`Lotes: ${nIt} facturas de ${it[0]} lotes ejecutados sin OP pagada (planilla histórica)${par ? `; ${par} lotes con OP sin estar ejecutados` : ''}. Además ${varios} pagos varios sin factura (sueldos, VEP) que no generan OP`));
}

// 15. Recibos con asiento y comisión calculada
{
  const nA = Number((await c.execute(`SELECT COUNT(*) AS n FROM recibos_cobro r WHERE COALESCE(r.anulado,0)=0 AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_tipo='recibo_cobro' AND a.referencia_id=r.id AND a.reversa_de IS NULL AND a.reversado_por IS NULL)`)).rows[0][0]);
  const nC = Number((await c.execute(`SELECT COUNT(DISTINCT f.id) AS n FROM recibos_cobro r JOIN recibos_cobro_items ri ON ri.recibo_id=r.id JOIN facturas_emitidas f ON f.id=ri.factura_id
       WHERE COALESCE(r.anulado,0)=0 AND (f.estado<>'cobrada' OR COALESCE(f.estado_cobro,'')<>'Cobrado' OR COALESCE(f.fecha_cobro,'')='')`)).rows[0][0]);
  resultados.push(nA === 0 && nC === 0 ? verde('Recibos de cobro con asiento y con factura cobrada con fecha (comisión calculada)') : rojo(`Recibos sin asiento: ${nA}. Recibos sin cobro/fecha en la factura (sin comisión): ${nC}`));
}

// 16. Cash Flow real = movimiento neto de bancos + cajas (mes a mes del año)
{
  const { default: ts } = await import('typescript');
  const { readFileSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const src = readFileSync(new URL('../src/lib/cashflow-sistema.ts', import.meta.url), 'utf8');
  const out = join(tmpdir(), 'cashflow-sistema-ctl.mjs');
  writeFileSync(out, ts.transpileModule(src, { compilerOptions: { module: 'ES2020', target: 'ES2020' } }).outputText);
  const lib = await import('file:///' + out.replace(/\\/g, '/') + '?' + Date.now());
  const dbx = { all: async (s, a = []) => (await c.execute({ sql: s, args: a })).rows.map(r => ({ ...r })), get: async (s, a = []) => { const r = (await c.execute({ sql: s, args: a })).rows; return r.length ? { ...r[0] } : null; } };
  const anio = hoy.slice(0, 4);
  const r = await lib.calcularSistema(dbx, { desde: anio + '-01-01', hasta: anio + '-12-31', moneda: 'ARS', hoy });
  const res = lib.resumir(r.items, lib.mesesEntre(anio + '-01-01', anio + '-12-31'), r.saldoInicial.total, hoy, r.anclas);
  const difs = []; let n = 0;
  for (const m of res.meses) {
    if (m.id > mesActual) continue; n++;
    const indep = await lib.movimientoNetoBancoYCajas(dbx, m.id, 'ARS');
    const d = m.real.neto - m.real.sinConciliar - indep;
    if (Math.abs(d) >= 1) difs.push(m.id + ': $ ' + $(d));
  }
  resultados.push(!difs.length ? verde(`Cash Flow real = movimiento neto de bancos + cajas en los ${n} meses de ${anio} (lo sin conciliar se excluye)`) : rojo('Cash Flow real no cuadra con bancos + cajas: ' + difs.join('; ')));
}

// 17. Comprobantes que no impactaron en algún módulo
{
  const partes = [];
  for (const [nombre, sql] of [["facturas cobradas sin asiento de cobro","SELECT COUNT(*) AS n FROM facturas_emitidas f WHERE f.estado='cobrada' AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=f.id AND a.referencia_tipo='factura_emitida' AND a.tipo LIKE '%cobro%' AND a.reversa_de IS NULL AND a.reversado_por IS NULL) AND NOT EXISTS (SELECT 1 FROM recibos_cobro_items ri JOIN recibos_cobro r ON r.id=ri.recibo_id AND COALESCE(r.anulado,0)=0 WHERE ri.factura_id=f.id)"],["facturas cobradas sin fecha de cobro (no entran al Cash Flow real ni a la comisión)","SELECT COUNT(*) AS n FROM facturas_emitidas WHERE estado='cobrada' AND (COALESCE(fecha_cobro,'')='' OR COALESCE(estado_cobro,'')<>'Cobrado')"],["facturas recibidas pagadas sin fecha de pago","SELECT COUNT(*) AS n FROM facturas_recibidas WHERE estado='pagada' AND COALESCE(fecha_pago,'')=''"],["OP pagadas sin asiento de pago vigente","SELECT COUNT(*) AS n FROM ordenes_pago o WHERE o.estado='pagada' AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_tipo IN ('orden_pago','rendicion') AND a.referencia_id=o.id AND a.reversa_de IS NULL AND a.reversado_por IS NULL)"],["retenciones sin número de certificado","SELECT COUNT(*) AS n FROM retenciones_aplicadas WHERE COALESCE(anulada,0)=0 AND COALESCE(certificado_numero,'')=''"]]) { const n = Number((await c.execute(sql)).rows[0][0]); if (n) partes.push(n + ' ' + nombre); }
  resultados.push(!partes.length ? verde('Cobros con asiento y fecha, pagos con fecha y asiento, retenciones con certificado') : rojo('Sin impacto completo: ' + partes.join('; ')));
}

// Imprimir resultados
console.log('\n=== CONTROLES DE CUADRE ===', hoy, '\n');
resultados.forEach(r => console.log(r));

const rojos = resultados.filter(r => r.startsWith('🔴')).length;
const verdes = resultados.filter(r => r.startsWith('✅')).length;
console.log(`\n${verdes} ✅ OK | ${rojos} 🔴 con problemas | ${resultados.length - verdes - rojos} ⬜ pendiente`);
