// Punto 4: facturas emitidas 2026 (solapa CxC), solo lo facturado por IT Click. Sin --aplicar solo muestra.
import fs from 'fs';
import { db, APLICAR, hoja, libAsientos, EXCEL_CXP, txt, norm, fecha, periodo, pesos } from './comun.mjs';

const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const filas = hoja(EXCEL_CXP, 'CxC').slice(2);
const clientes = (await db.execute('SELECT id, razon_social, cuit FROM clientes')).rows;
const existentes = (await db.execute('SELECT tipo_comprobante, punto_venta, numero, importe_total, fecha_emision FROM facturas_emitidas')).rows;
const clave = (tipo, pv, n) => `${tipo}|${Number(pv)}|${Number(n)}`;
const vistas = new Map(existentes.map(e => [clave(e.tipo_comprobante, e.punto_venta, e.numero), e]));

const R = { total: filas.length, cargar: [], soloLBO: [], sinEmitir: [], duplicadas: [], avisos: [], clientesNuevos: [] };
filas.forEach((r, i) => {
  const nro = i + 3;
  const [, empresa, razon, proyecto, ff, tipo0, num0, concepto, per, ffLbo, nroLbo, netoLbo, , totalLbo, neto0, imp0, total0, estado0, fcobro0] = r;
  if (!txt(razon)) return;
  const totalIC = r2(total0);
  const ref = `fila ${nro} · ${txt(razon)} · ${txt(num0) || txt(nroLbo) || 'sin número'} · ${periodo(per)}`;
  if (!totalIC) {
    R.soloLBO.push({ ref: `${ref} · $ ${pesos(totalLbo)}`, total: r2(totalLbo), pv2: /^00002/.test(txt(nroLbo)) });
    return;
  }
  const nums = [...txt(num0).matchAll(/(\d{5})([ABC])(\d{8})/g)];
  const emision = fecha(ff);
  if (!nums.length || !emision) { R.sinEmitir.push({ ref: `${ref} · $ ${pesos(totalIC)}`, total: totalIC }); return; }
  const [, pv, letra, numero] = nums[0];
  const tipo = `Factura ${letra}`;
  if (txt(tipo0) && txt(tipo0) !== tipo) R.avisos.push(`${ref}: la columna Tipo dice «${txt(tipo0)}» y el número es de ${tipo}`);
  const k = clave(tipo, pv, numero);
  const ya = vistas.get(k);
  if (ya) { R.duplicadas.push(`${ref} · $ ${pesos(totalIC)} — ya está (${ya.fecha_emision}, $ ${pesos(ya.importe_total)})`); return; }

  const neto = r2(neto0), iva = r2(totalIC - neto); // redondeo a centavos: neto + IVA = total
  if (Math.abs(iva - r2(imp0)) > 0.02) R.avisos.push(`${ref}: neto + impuestos ≠ total`);
  const com = txt(estado0);
  let estado = 'cobro_pendiente', estadoCobro = 'No cobrado', fechaCobro = '';
  if (com === 'Cobrado') {
    estado = 'cobrada'; estadoCobro = 'Cobrado'; fechaCobro = fecha(fcobro0);
    if (!fechaCobro) R.avisos.push(`${ref}: cobrada sin fecha legible («${txt(fcobro0)}»): sin asiento de cobro`);
    else if (fechaCobro < emision) R.avisos.push(`${ref}: la fecha de cobro (${fechaCobro}) es anterior a la de la factura (${emision})`);
  } else if (com !== 'No cobrado') { R.avisos.push(`${ref}: estado «${com}» no reconocido: queda pendiente`); }
  if (nums.length > 1) R.avisos.push(`${ref}: la fila trae dos números (${txt(num0)}); se cargó como una sola factura ${numero} por el total`);
  if (r2(totalLbo)) R.avisos.push(`${ref}: la fila tiene además factura de LBO ${txt(nroLbo)} por $ ${pesos(totalLbo)}; se cargó el importe de IT Click $ ${pesos(totalIC)}${iva ? '' : ' (sin IVA)'} a nombre de ${txt(razon)}: confirmar receptor e IVA`);

  R.cargar.push({ ref, razon: txt(razon), fila: {
    tipo_comprobante: tipo, punto_venta: pv, numero, fecha_emision: emision, fecha_vencimiento: '',
    importe_neto: neto, tipo_iva: iva ? '21%' : 'no_gravado', importe_iva: iva, importe_total: totalIC,
    neto_gravado: iva ? neto : 0, neto_no_gravado: iva ? 0 : totalIC, concepto: txt(concepto),
    periodo: periodo(per), proyecto: txt(proyecto), linea_negocio: txt(empresa), periodo_contable: emision.slice(0, 7),
    estado, estado_cobro: estadoCobro, fecha_cobro: fechaCobro, origen: 'importacion_2026',
  } });
  vistas.set(k, { fecha_emision: 'mismo archivo', importe_total: totalIC });
});

let insertadas = 0, asientosVenta = 0, asientosCobro = 0; const sinAsiento = [];
const nuevos = new Map();
for (const it of R.cargar) {
  const c = clientes.find(x => norm(x.razon_social) === norm(it.razon));
  if (!c && !nuevos.has(norm(it.razon))) nuevos.set(norm(it.razon), it.razon);
}
R.clientesNuevos = [...nuevos.values()];

if (APLICAR) {
  const { asientoVenta } = libAsientos();
  const cta = async codigo => Number((await db.execute({ sql: 'SELECT id FROM plan_cuentas WHERE codigo=?', args: [codigo] })).rows[0].id);
  const param = async clave => (await db.execute({ sql: 'SELECT valor FROM parametros WHERE clave=?', args: [clave] })).rows[0].valor;
  const cBanco = await cta(await param('cuenta_banco_default'));
  const cDeudores = await cta(await param('cuenta_creditos_clientes'));
  for (const it of R.cargar) {
    let c = clientes.find(x => norm(x.razon_social) === norm(it.razon));
    if (!c) {
      const cuit = 'SIN-CUIT-' + norm(it.razon).replace(/ /g, '-'); // el archivo no trae CUIT de clientes
      const res = await db.execute({ sql: `INSERT INTO clientes (razon_social, cuit, condicion_iva) VALUES (?,?,'')`, args: [it.razon, cuit] });
      c = { id: Number(res.lastInsertRowid), razon_social: it.razon, cuit }; clientes.push(c);
    }
    const fila = { cliente_id: Number(c.id), cuit_receptor: String(c.cuit).startsWith('SIN-CUIT') ? '' : c.cuit, ...it.fila };
    const cols = Object.keys(fila);
    const res = await db.execute({ sql: `INSERT INTO facturas_emitidas (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, args: cols.map(k => fila[k]) });
    const id = Number(res.lastInsertRowid); insertadas++;
    await asientoVenta(id);
    const u = await db.execute({ sql: `UPDATE asientos SET estado='borrador' WHERE referencia_id=? AND referencia_tipo='factura_emitida' AND tipo='automatico_venta'`, args: [id] });
    if (u.rowsAffected) asientosVenta++; else sinAsiento.push(`${it.ref} — venta`);
    if (fila.estado === 'cobrada' && fila.fecha_cobro) {
      // Mismo formato que los cobros de 2025: Debe banco / Haber deudores, en borrador
      const desc = `Cobro ${fila.tipo_comprobante} ${fila.numero}`;
      const f = fila.fecha_cobro;
      const a = await db.execute({ sql: `INSERT INTO asientos (fecha,descripcion,tipo,estado,referencia_id,referencia_tipo,anio,mes) VALUES (?,?,'cobro','borrador',?,'factura_emitida',?,?)`, args: [f, desc, id, Number(f.slice(0, 4)), Number(f.slice(5, 7))] });
      const sql = 'INSERT INTO asientos_lineas (asiento_id,cuenta_id,descripcion,debe,haber) VALUES (?,?,?,?,?)';
      await db.execute({ sql, args: [a.lastInsertRowid, cBanco, desc, fila.importe_total, 0] });
      await db.execute({ sql, args: [a.lastInsertRowid, cDeudores, desc, 0, fila.importe_total] });
      asientosCobro++;
    }
  }
}

const suma = a => pesos(a.reduce((s, x) => s + x.total, 0));
const resumen = {
  filas: R.total, a_cargar: R.cargar.length, insertadas, asientosVenta, asientosCobro,
  cobradas: R.cargar.filter(i => i.fila.estado === 'cobrada').length,
  solo_LBO: `${R.soloLBO.length} ($ ${suma(R.soloLBO)})`, sin_emitir: `${R.sinEmitir.length} ($ ${suma(R.sinEmitir)})`,
  duplicadas: R.duplicadas.length, clientes_nuevos: R.clientesNuevos.length,
};
console.log(resumen);
console.log('\n== solo LBO\n' + R.soloLBO.map(x => x.ref + (x.pv2 ? '  [PV 00002]' : '')).join('\n'));
console.log('\n== sin emitir\n' + R.sinEmitir.map(x => x.ref).join('\n'));
for (const k of ['duplicadas', 'avisos', 'clientesNuevos']) console.log(`\n== ${k}\n` + R[k].join('\n'));
if (APLICAR) fs.writeFileSync('backups/carga2026-ventas.json', JSON.stringify({ resumen, ...R, cargar: undefined, sinAsiento }, null, 1));
