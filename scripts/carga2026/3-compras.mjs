// Punto 3: facturas recibidas 2026 (solapa CxP). Sin --aplicar solo muestra. Volver a correrlo no duplica.
import fs from 'fs';
import { db, APLICAR, hoja, libAsientos, EXCEL_CXP, txt, soloDigitos, norm, fecha, periodo, pesos } from './comun.mjs';

const EMPRESA = 'IT CLICK VIDEO S.A.';
const TIPOS = { '11 - Factura C': 'Factura C', '1 - Factura A': 'Factura A', '2 - Nota de Débito A': 'Nota de Débito A', 'Invoice': 'Invoice (exterior)' };
const masDias = (f, d) => new Date(Date.parse(f + 'T12:00:00Z') + d * 86400000).toISOString().slice(0, 10);

const provs = (await db.execute('SELECT id, razon_social, nombre_en_cxp, cuit, cuenta_contable_id FROM proveedores')).rows;
// Cruce: nombre en ContaFlow → nombre en el maestro y su CUIT → variante de nombre confirmada a mano
const maestro = hoja(EXCEL_CXP, 'Proveedores y Cuentas').slice(1);
const ALIAS = { [norm('MORELLO MARIA FLORENCIA')]: norm('MORELLO FLORENCIA') };
const buscar = nombre => {
  const n = ALIAS[norm(nombre)] || norm(nombre);
  const m = provs.filter(p => norm(p.nombre_en_cxp) === n || norm(p.razon_social) === n);
  if (m.length === 1) return m[0];
  const fm = maestro.find(r => norm(r[0]) === n);
  const cuit = fm ? soloDigitos(fm[6]) : '';
  return (cuit.length === 11 && provs.find(p => soloDigitos(p.cuit) === cuit)) || null;
};
const existentes = (await db.execute(
  `SELECT fr.id, fr.punto_venta, fr.numero, fr.tipo_comprobante, fr.importe_total, fr.fecha_emision, fr.estado, p.cuit, p.id AS pid
   FROM facturas_recibidas fr JOIN proveedores p ON p.id=fr.proveedor_id`)).rows;
const clave = (cuit, pid, pv, num) => `${soloDigitos(cuit) || 'id' + pid}|${Number(pv)}|${num}`;
const porClave = new Map();
for (const e of existentes) porClave.set(clave(e.cuit, e.pid, e.punto_venta, Number(e.numero)), e);

const filas = hoja(EXCEL_CXP, 'CxP').slice(1);
const R = { total: filas.length, cargar: [], otraEmpresa: [], duplicadas: [], sinProveedor: [], sinNumero: [], avisos: [] };

filas.forEach((r, i) => {
  const nro = i + 2;
  const [f0, tipo0, num0, nombre, per, concepto, proyecto, cc, area, neto0, imp0, total0, moneda0, estado0, fpago0, empresa, extra] = r;
  const ref = `fila ${nro} · ${txt(nombre)} · ${txt(num0)} · $ ${pesos(total0)}`;
  if (txt(empresa) !== EMPRESA) { R.otraEmpresa.push(`${ref} ${txt(moneda0) !== 'ARS' ? '(' + txt(moneda0) + ') ' : ''}— ${txt(empresa)}`); return; }
  const p = buscar(nombre);
  if (!p) { R.sinProveedor.push(ref); return; }
  let m = txt(num0).match(/^(\d+)[A-Z](\d+)$/) || txt(num0).match(/^(\d{4})(\d{8})$/);
  if (!m) { R.sinNumero.push(ref); return; }
  const pv = m[1].padStart(5, '0'), numero = m[2].slice(-8).padStart(8, '0');
  const tipo = TIPOS[txt(tipo0)];
  if (!tipo) { R.sinNumero.push(ref + ' (tipo desconocido ' + tipo0 + ')'); return; }
  const neto = Number(neto0) || 0, iva = Number(imp0) || 0, total = Number(total0) || 0;
  const k = clave(p.cuit, p.id, pv, Number(numero));
  const ya = porClave.get(k);
  if (ya && (ya.tipo_comprobante === tipo || Math.abs(Number(ya.importe_total) - total) < 1)) {
    R.duplicadas.push(`${ref} — ya está como ${ya.tipo_comprobante} del ${ya.fecha_emision || 'mismo archivo'} (estado ${ya.estado || 'cargada'})${ya.tipo_comprobante !== tipo ? `; el Excel dice ${tipo}` : ''}`);
    return;
  }
  const emision = fecha(f0);
  if (!emision) { R.sinNumero.push(ref + ' (sin fecha)'); return; }

  const est = txt(estado0);
  let estado = 'pendiente_pago', estadoPago = '', fechaPago = '', conciliar = 0;
  const com = [];
  if (txt(extra)) com.push(txt(extra));
  if (est === 'Pagado') {
    estado = 'pagada'; estadoPago = 'Pagado'; conciliar = 1;
    fechaPago = fecha(fpago0);
    if (!fechaPago) {
      const fs_ = (txt(fpago0).match(/\d{1,2}\/\d{1,2}\/\d{4}/g) || []).map(fecha).sort();
      fechaPago = fs_.at(-1) || '';
      com.push(`Pagada en dos fechas: ${txt(fpago0)} (se registra la última)`);
    }
    if (!fechaPago) R.avisos.push(`${ref}: pagada sin fecha de pago legible («${txt(fpago0)}»)`);
    com.push('Pagada según planilla CxP 2026, sin OP: pendiente de conciliar');
  } else if (est === 'No Pagado') {
    estadoPago = 'No Pagado';
    if (txt(fpago0)) com.push(`F. Pago en la planilla: ${fecha(fpago0) || txt(fpago0)}`);
  } else if (est === 'NO PAGAR') {
    estadoPago = 'NO PAGAR';
  } else if (est === 'Pagado Parcial') {
    estadoPago = 'Pagado Parcial';
    com.push(`Pagado parcial (fechas en planilla: ${txt(fpago0)}). Revisar saldo`);
    R.avisos.push(`${ref}: pagado parcial, queda pendiente por el total`);
  } else { R.sinNumero.push(ref + ` (estado desconocido ${est})`); return; }

  const dif = +(total - neto - iva).toFixed(2);
  if (Math.abs(dif) > 0.05) { R.avisos.push(`${ref}: neto $ ${pesos(neto)} + impuestos $ ${pesos(iva)} ≠ total (diferencia $ ${pesos(dif)}); se carga el total`); com.push(`En la planilla neto + impuestos ≠ total (dif. ${pesos(dif)})`); }
  if (tipo === 'Factura A' && iva && Math.abs(iva / neto - 0.21) > 0.002) R.avisos.push(`${ref}: impuestos = ${(iva / neto * 100).toFixed(1)} % del neto (no 21 %): revisar percepciones/exentos`);

  const item = {
    ref, pid: Number(p.id), conCuenta: !!p.cuenta_contable_id, proveedor: p.razon_social,
    fila: {
      proveedor_id: Number(p.id), tipo_comprobante: tipo, punto_venta: pv, numero, fecha_emision: emision,
      fecha_vencimiento: masDias(emision, 30), // misma convención que la carga 2025: el Excel no trae vencimiento
      importe_neto: neto, tipo_iva: iva ? '21%' : 'no_gravado', importe_iva: iva, importe_total: total,
      neto_gravado: iva ? neto : 0, neto_no_gravado: iva ? (Math.abs(dif) > 0.05 ? dif : 0) : total,
      concepto: txt(concepto), periodo: periodo(per), proyecto: txt(proyecto), centro_costo: txt(cc), area: txt(area),
      periodo_contable: emision.slice(0, 7), moneda: txt(moneda0) || 'ARS', cuit_emisor: txt(p.cuit),
      estado, estado_pago: estadoPago, fecha_pago: fechaPago, pendiente_conciliar: conciliar,
      comentario_admin: com.join(' · '), origen: 'importacion_2026',
    },
  };
  R.cargar.push(item);
  porClave.set(k, { tipo_comprobante: tipo, importe_total: total });
});

let insertadas = 0, asientos = 0; const sinAsiento = [];
if (APLICAR) {
  const { asientoCompra } = libAsientos();
  for (const it of R.cargar) {
    const cols = Object.keys(it.fila);
    const res = await db.execute({ sql: `INSERT INTO facturas_recibidas (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, args: cols.map(c => it.fila[c]) });
    const id = Number(res.lastInsertRowid); insertadas++;
    if (!it.conCuenta) { sinAsiento.push(`${it.ref} — proveedor sin cuenta`); continue; }
    if (it.fila.moneda !== 'ARS') { sinAsiento.push(`${it.ref} — en ${it.fila.moneda} sin tipo de cambio`); continue; }
    await asientoCompra(id);
    const u = await db.execute({ sql: `UPDATE asientos SET estado='borrador' WHERE referencia_id=? AND referencia_tipo='factura_recibida'`, args: [id] });
    if (u.rowsAffected) asientos++; else sinAsiento.push(`${it.ref} — el asiento no cerró`);
  }
}

const resumen = {
  filas: R.total, a_cargar: R.cargar.length, insertadas, asientos,
  otra_empresa: R.otraEmpresa.length, duplicadas: R.duplicadas.length, sin_proveedor: R.sinProveedor.length, no_interpretadas: R.sinNumero.length,
  sin_cuenta: R.cargar.filter(i => !i.conCuenta).length,
};
console.log(resumen);
for (const k of ['otraEmpresa', 'duplicadas', 'sinProveedor', 'sinNumero', 'avisos']) if (R[k].length) console.log(`\n== ${k}\n` + R[k].join('\n'));
const sc = {}; R.cargar.filter(i => !i.conCuenta).forEach(i => sc[i.proveedor] = (sc[i.proveedor] || 0) + 1);
console.log('\n== proveedores sin cuenta', JSON.stringify(sc));
if (APLICAR) fs.writeFileSync('backups/carga2026-compras.json', JSON.stringify({ resumen, ...R, cargar: undefined, sinAsiento, sc }, null, 1));
