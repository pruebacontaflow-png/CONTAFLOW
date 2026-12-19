// Agrega a docs/carga-2026.md la sección del bloque 4 a partir de datos/2026/bloque4.json.
import fs from 'fs';
import { pesos, red } from './comun.mjs';
const j = JSON.parse(fs.readFileSync('datos/2026/bloque4.json', 'utf8'));
const r = j.resumen;
const f = n => '$' + pesos(n);
const tabla = (cab, filas) => `| ${cab.join(' | ')} |\n|${cab.map(() => '---').join('|')}|\n${filas.map(x => `| ${x.map(v => String(v).replace(/\|/g, '/')).join(' | ')} |`).join('\n')}\n`;
const matanza = j.otroEmisor.filter(o => o.cuitNombre === '30712063552');
const fb = matanza.filter(o => o.tipo === 'Factura B'), nc = matanza.filter(o => o.tipo !== 'Factura B');
const md = `
## Bloque 4 — Facturación y ventas

${tabla(['Qué', 'Cantidad'], [
  ['Facturas 2026 con PDF vinculado', r.deEllos2026],
  ['Facturas 2026 sin PDF', r.sinPdf2026],
  ['Excel de Foto Multa adjuntados a su factura', r.adjuntosFotoMulta],
  ['Cobros conciliados con el extracto', `${r.cobrosConciliados} (${f(r.importeConciliado)})`],
  ['— con diferencia por retención sufrida', `${r.conRetencion} (${f(r.retenciones)})`],
  ['Cobros a revisar', r.cobrosARevisar],
  ['Facturas 2026 cobradas sin crédito identificado', r.cobradas2026SinLinea],
])}
### La Matanza, punto de venta 00002: no se cargan
El emisor de los PDF es Libero Contenidos S.A. (CUIT 30-71206355-2), no IT Click. Son ${fb.length} facturas B (${fb.map(o => o.num).join(', ')}) y ${nc.length} nota de crédito B: neto ${f(red(fb.reduce((s, o) => s + o.total, 0) - nc.reduce((s, o) => s + o.total, 0)))}.

### Foto Multa
Cada planilla se adjuntó a la factura a Tránsito Seguro cuyo total y neto figuran en ella.

${tabla(['Planilla', 'Factura', 'Período', 'Total'], j.adjuntos.map(a => [a.archivo.split('/').pop(), a.numero, a.periodo, f(a.total)]))}
${j.adjuntosSin.map(a => `- A revisar: ${a.archivo}: ${a.motivo}.`).join('\n')}

### A revisar: retenciones sufridas sin registrar
El extracto muestra menos que la factura, con el mismo cliente y número. Se concilió y se anotó la diferencia en la línea. **No hay certificados, así que no se generó ningún asiento.** El asiento de cobro que ya existía imputa el total al banco, por lo que la cuenta 11154 queda por encima del extracto en este importe.

${tabla(['Cliente', 'Factura', 'Fecha', 'Facturado', 'Cobrado', 'Diferencia'], j.conDiferencia.map(x => [x.cliente, x.numeros, x.fecha, f(x.facturado), f(x.cobrado), f(x.diferencia)]))}
### A revisar: créditos sin conciliar
${tabla(['Fecha', 'Importe', 'Comentario', 'Motivo'], j.cobrosRevisar.map(x => [x.fecha, f(x.importe), x.comentario, x.motivo]))}
### Facturas 2026 cobradas sin crédito identificado (${j.sinLinea.length})
${tabla(['Cliente', 'Factura', 'Total', 'Fecha de cobro cargada'], j.sinLinea.map(x => [x.cliente, `${x.tipo} ${x.numero}`, f(x.total), x.cobro || '—']))}
### A revisar: comprobantes de IT Click en la carpeta que no están cargados
${j.sinFactura.map(x => `- ${x.archivo}: ${x.motivo}`).join('\n')}

### A revisar: importe del PDF distinto del cargado
${j.distintoImporte.map(x => `- ${x.archivo}: en ContaFlow la factura ${x.numero} de ${x.cliente} es por ${f(x.total)}`).join('\n') || 'Ninguno.'}

### Comprobantes de otro emisor (Libero Contenidos), fuera de la carga
${j.otroEmisor.filter(o => o.cuitNombre !== '30712063552').map(x => `- ${x.archivo}`).join('\n')}

### Fecha de cobro distinta entre la planilla y el banco (${j.fechaDistinta.length})
No se cambió la fecha cargada.

${tabla(['Cliente', 'Factura', 'Planilla', 'Extracto'], j.fechaDistinta.map(x => [x.cliente, x.numero, x.planilla, x.extracto]))}`;
fs.appendFileSync('docs/carga-2026.md', md);
console.log('ok', md.length);
process.exit(0);
