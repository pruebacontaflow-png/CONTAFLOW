// Agrega a docs/carga-2026.md la sección del bloque 6 a partir de datos/2026/bloque6.json.
import fs from 'fs';
import { pesos } from './comun.mjs';
const j = JSON.parse(fs.readFileSync('datos/2026/bloque6.json', 'utf8'));
const f = n => '$' + pesos(n);
const tabla = (cab, filas) => `| ${cab.join(' | ')} |\n|${cab.map(() => '---').join('|')}|\n${filas.map(x => `| ${x.join(' | ')} |`).join('\n')}\n`;
const c = j.cajas, l = j.lotes, co = j.comisiones, b = j.budget;
const sinOp = {};
for (const [hoja, quien, , importe] of l.sinOp) { const a = (sinOp[hoja] ||= []); a.push(`${quien} (${f(importe)})`); }
const md = `
## Bloque 6 — Planillas de gestión

${tabla(['Planilla', 'Cargado', 'Salteado', 'Control contra el origen'], [
  ['Cajas chicas', `4 saldos iniciales y ${c['Time Out Pesos'].movimientos + c['Control Mari'].movimientos} movimientos 2026`, 'Solapa "Control Moto" (detalle de viajes, no mueve saldo)', `Time Out Pesos ${f(c['Time Out Pesos'].saldoFinal)} y Control Mari ${f(c['Control Mari'].saldoFinal)}, iguales a la planilla; las 4 cajas cuadran`],
  ['Guías', `${j.guias.movimientos2026} egresos 2026 y el ingreso inicial de ${j.guias.ingresoInicial}`, '—', `Stock final ${j.guias.stockFinal}, igual a la planilla (reemplaza el egreso único de 709)`],
  ['Comisiones', `${co.filas} filas 2026 (${f(co.importe)}: ${f(co.facturado)} facturado y ${f(co.pendiente)} sin factura) y las 2 de 12/2025 enganchadas a su factura`, 'Diciembre 2026 (sin calcular)', 'Cruzan con las facturas de los comerciales salvo marzo'],
  ['Budget Time Out', `${b.rubros} rubros (Presupuesto → "Time Out (budget)")`, 'Solapa "Hoja 1" (copia de enero)', `Ingresos ${f(b.ingresosPresupuesto)} presupuestados / ${f(b.ingresosRealPlanilla)} reales; egresos ${f(b.egresosPresupuesto)} / ${f(b.egresosRealPlanilla)}. Los totales de la planilla cierran con sus renglones`],
  ['Lote de pagos', `${l.lotes} lotes ejecutados, ${l.renglones} renglones, ${f(l.total)}`, 'Solapa 29.12.2026 (futura), Hoja 14, Hoja 26, Tabla dinámica', `${l.conOp} renglones unidos a su OP y ${l.conFactura} a su factura`],
])}
### A revisar
${tabla(['Archivo', 'Motivo'], j.revisar)}
### Renglones de lotes sin OP asociada (${l.sinOp.length})
Impuestos, seguros, sueldos en efectivo y pagos sin comprobante cargado. Están en el lote, sin vínculo a una OP.

${tabla(['Lote', 'Renglones'], Object.entries(sinOp).map(([h, x]) => [h, x.join('; ')]))}`;
fs.appendFileSync('docs/carga-2026.md', md);
console.log('ok', md.length);
process.exit(0);
