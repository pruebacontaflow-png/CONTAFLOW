// Agrega a docs/carga-2026.md la sección del bloque 5 a partir de datos/2026/bloque5.json.
import fs from 'fs';
import { pesos, red } from './comun.mjs';
const j = JSON.parse(fs.readFileSync('datos/2026/bloque5.json', 'utf8'));
const f = n => (n == null ? '—' : '$' + pesos(n));
const tabla = (cab, filas) => `| ${cab.join(' | ')} |\n|${cab.map(() => '---').join('|')}|\n${filas.map(x => `| ${x.join(' | ')} |`).join('\n')}\n`;
const c = j.comparacion;
const orden = [...j.filas].sort((a, b) => a.tipo.localeCompare(b.tipo) || a.periodo.localeCompare(b.periodo));
const md = `
## Bloque 5 — Impuestos 2026

${tabla(['Qué', 'Cantidad'], [['DDJJ de IVA (12/2025 a 11/2026)', 9], ['DDJJ de IIBB (3 locales CABA y 5 de Convenio Multilateral)', 8], ['DDJJ de SICORE (F.744)', 10], ['Vencimientos de IT Click cargados', `${j.venc.length} (${j.venc.filter(v => v.estado === 'pendiente').length} pendientes)`], ['Vencimientos de LBO (solo listados abajo)', j.lbo.length]])}
El Convenio Multilateral rige desde **07/2026** (primer CM03 en la carpeta). Antes, IIBB contribuyente local CABA. Los importes salen de los PDF y cada formulario se validó con su propia aritmética; no quedó ningún importe ilegible.

### DDJJ cargadas
${tabla(['Impuesto', 'Período', 'Determinado', 'Saldo a favor', 'A ingresar', 'Presentación', 'Estado'], orden.map(x => [x.tipo, x.periodo, f(x.determinado), x.aFavor ? f(x.aFavor) : '—', f(x.monto), x.pres, x.estado]))}
Para IVA, "determinado" es el saldo a pagar y "saldo a favor" el saldo técnico que pasa al mes siguiente.

### Liquidación borrador contra DDJJ — IVA
${tabla(['Período', 'Débito ContaFlow', 'Débito DDJJ', 'Crédito ContaFlow', 'Crédito DDJJ', 'Resultado ContaFlow', 'Resultado DDJJ'], c.iva.map(x => [x.periodo, f(x.debito), f(x.debitoDDJJ), f(x.credito), f(x.creditoDDJJ), f(x.resultado), f(x.ddjj)]))}
Resultado positivo = a pagar; negativo = a favor. Las diferencias de débito y crédito son comprobantes que están en la DDJJ y no en los libros de ContaFlow, o imputados a otro período contable. El resultado de cada mes además arrastra el saldo anterior: después de un mes sin DDJJ (02, 05 y 06) la liquidación toma 0, y por eso 07 difiere tanto.

### SICORE: retenciones de las OPs contra F.744
${tabla(['Período', 'Según fecha de OP', 'Según fecha de certificado', 'F.744', 'Diferencia (OP − F.744)'], c.sicore.map(x => [x.periodo, f(x.ops), f(x.porCertificado), f(x.ddjj), f(x.dif)]))}
**A revisar:** 04/2026 (el F.744 declara $1.244.075,96 más que las OPs cargadas) y 01/02 (parecen retenciones imputadas a un mes distinto). En el resto, faltan retenciones de pagos que no están en la planilla.

### IIBB
La liquidación borrador no es comparable: ${c.iibb.sinJurisdiccion} ventas de 09/2026 (y de los otros meses) no tienen jurisdicción asignada (neto del mes ${f(c.iibb.neto)}), no hay alícuota de Buenos Aires confirmada y no hay retenciones de IIBB sufridas cargadas. Todas las DDJJ 2026 dan saldo a favor.

### A revisar
- DDJJ que no están en la carpeta: IVA 02, 05 y 06/2026; IIBB 02, 03, 05 y 06/2026; SICORE 05 y 08/2026.
- Pagos en el extracto sin DDJJ que los explique: SICORE $572.657,28 (03/02), $912.015,30 (09/06), $305.298,13 (14/08), $349.725,69 (09/09), y tres menores del 10 y 11/03 ($14.968,85, $1.409,50, $9.241,34); IIBB $3.759.406,11 (11/03) y $670.339,52 (14/04).
- Planes de IVA 02/2026 (9 cuotas) e IVA 07/2026 (4 cuotas): figuran en el calendario y en el extracto, pero no está el PDF del plan. Sus cuotas sí quedaron en Vencimientos.
- SICORE 11/2026: el pago del 14/12 sale del calendario; falta el extracto de diciembre.
- No se crearon asientos de pagos de impuestos ni se marcaron esas líneas como conciliadas (igual que en 2025).
- No se generaron filas 2026 de SIRCREB, percepciones bancarias ni impuesto a los débitos (en 2025 salieron del extracto; este bloque no las pedía).

### Calendario: filas sin fecha, no cargadas
${j.sinFecha.map(x => `- ${x.concepto} — ${x.periodo}: ${x.nota || x.estado}`).join('\n')}

### Calendario de LBO (Libero Contenidos), no cargado
${tabla(['Concepto', 'Período', 'Vencimiento', 'Importe', 'Estado'], j.lbo.map(x => [x.concepto, x.periodo, x.fecha || '—', f(x.importe), x.estado]))}`;
fs.appendFileSync('docs/carga-2026.md', md);
console.log('ok', md.length, red(1));
process.exit(0);
