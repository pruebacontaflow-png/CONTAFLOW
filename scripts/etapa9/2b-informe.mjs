// Agrega a docs/carga-2026.md la sección del bloque 2 a partir de datos/2026/bloque2.json.
import fs from 'fs';
const j = JSON.parse(fs.readFileSync('datos/2026/bloque2.json', 'utf8'));
const porCarpeta = lista => Object.entries(lista.reduce((a, x) => { const [c, ...r] = x.archivo.split('/'); (a[c] ||= []).push(r.join('/')); return a; }, {}));
const sin = j.sinFactura.filter(x => x.motivo === 'sin factura en ContaFlow');
const otros = j.sinFactura.filter(x => x.motivo !== 'sin factura en ContaFlow');
const nro = x => (x.numero ? x.numero.split('-').map((n, i) => n.padStart(i ? 8 : 5, '0')).join('-') : 'número no leído');
let md = `
## Bloque 2 — PDF de facturas de proveedores

| Qué | Cantidad |
|---|---|
| Archivos en la carpeta | 910 |
| Facturas vinculadas a su PDF | ${j.vinculadas} (las 780 de 2026 y 8 de 2025) |
| — por CUIT y número | ${j.porMetodo['CUIT + número'] || 0} |
| — por CUIT, número e importe (punto de venta distinto) | ${j.porMetodo['CUIT + número + importe (punto de venta distinto)'] || 0} |
| — por número e importe (el PDF no trae el CUIT) | ${j.porMetodo['número + importe'] || 0} |
| — por carpeta y número | ${j.porMetodo['carpeta + número'] || 0} |
| — imagen o escaneado, verificado a ojo | ${j.porMetodo['verificado a ojo'] || 0} |
| Facturas 2026 sin PDF | ${j.sinPdf.length} |
| Comprobantes sin factura en ContaFlow | ${sin.length} |
| Otros archivos sin vincular | ${otros.length} |

Copias en \`facturas-pdf/2026/<proveedor>/\`.

### A revisar: punto de venta distinto entre la planilla y el comprobante
Se vinculó el PDF; el dato cargado no se cambió.

| Proveedor | Cargado | Punto de venta del PDF |
|---|---|---|
${j.pvDistinto.map(x => `| ${x.proveedor} | ${x.cargado} | ${String(x.pvComprobante).padStart(5, '0')} |`).join('\n')}

### A revisar: comprobantes que no están cargados como factura
Pueden ser facturas que faltan cargar (incluye algunas de 2025 y algunas a nombre de otra empresa).

`;
for (const [c, f] of porCarpeta(sin)) md += `- **${c}** (${f.length}): ${sin.filter(x => x.archivo.startsWith(c + '/')).map(x => nro(x) + (x.itclick ? '' : ' ⚠️')).join(', ')}\n`;
md += `\n⚠️ = el PDF no muestra el CUIT de IT Click.\n\n### Otros archivos sin vincular\n${otros.map(x => `- ${x.archivo}: ${x.motivo}`).join('\n')}\n`;
if (j.duplicados.length) md += `\n### Archivos repetidos para una misma factura (se usó uno)\n${j.duplicados.map(v => '- ' + v.join(' · ')).join('\n')}\n`;
fs.appendFileSync('docs/carga-2026.md', md);
console.log('sin factura', sin.length, 'sin ⚠️', sin.filter(x => x.itclick).length);
