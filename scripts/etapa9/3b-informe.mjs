// Agrega a docs/carga-2026.md la sección del bloque 3 a partir de datos/2026/bloque3.json y de la base.
import fs from 'fs';
import { db, pesos } from './comun.mjs';
const j = JSON.parse(fs.readFileSync('datos/2026/bloque3.json', 'utf8'));
const r = j.resumen;
const f = n => '$' + pesos(n);
const uno = async (sql) => (await db.get(sql));
const saldo21101 = (await uno(`SELECT ROUND(SUM(l.haber)-SUM(l.debe),2) s FROM asientos_lineas l JOIN asientos a ON a.id=l.asiento_id JOIN plan_cuentas c ON c.id=l.cuenta_id
  WHERE c.codigo='21101' AND a.reversa_de IS NULL AND a.reversado_por IS NULL`))?.s;
const tabla = (cab, filas) => `| ${cab.join(' | ')} |\n|${cab.map(() => '---').join('|')}|\n${filas.map(x => `| ${x.join(' | ')} |`).join('\n')}\n`;
const porProv = (lista, fmt) => Object.entries(lista.reduce((a, x) => { (a[x.proveedor] ||= []).push(fmt(x)); return a; }, {})).sort().map(([p, v]) => `- **${p}** (${v.length}): ${v.join(' · ')}`).join('\n');
const motivoCorto = m => m.replace(/(\d+)\.(\d+)/g, (_, a, b) => `${a},${b}`);

let md = `
## Bloque 3 — Órdenes de pago 2026

Una OP (origen \`planilla_2026\`) por cada pago real identificado. Solo se generó cuando las facturas menos las retenciones **certificadas** dan lo pagado (tolerancia de $1 por redondeo). No se calculó ninguna retención.

${tabla(['Qué', 'Cantidad'], [
    ['Órdenes de pago generadas (OP 2026-0002 a 2026-0567)', r.pagos],
    ['Facturas canceladas (total o en parte)', r.facturasCanceladas],
    ['Importe neto pagado', f(r.importeNeto)],
    ['Retenciones con certificado', f(r.retenciones)],
    ['Conciliadas con su línea del extracto', r.conExtracto],
    ['Sin conciliar', `${r.sinExtracto} (${r.posterioresAlExtracto} posteriores al último día del extracto)`],
    ['Con comprobante adjunto', (await uno(`SELECT COUNT(*) n FROM ordenes_pago WHERE origen='planilla_2026' AND comprobante_paths<>''`)).n],
  ])}
Cómo se identificó cada una: ${Object.entries(r.porFuente).map(([k, v]) => `${k} ${v}`).join(', ')}.

**Cuenta 21101:** saldo ${f(saldo21101)}. El control contra las facturas pendientes todavía no cierra; el detalle está en "Controles de cuadre" al final.

### A revisar: comprobantes que no generaron OP (${j.revisar.length})
${tabla(['Archivo (dentro de 02. Pago de Proveedores)', 'Importe', 'Motivo'], j.revisar.map(x => [x.archivo.replace(/\|/g, '/'), x.importe ? f(x.importe) : '—', motivoCorto(x.motivo)]))}
### A revisar: diferencias de importe en OP generadas (${j.diferencias.length})
La diferencia queda como saldo en 21101.

${tabla(['Proveedor', 'Fecha', 'Pagado', 'Diferencia'], j.diferencias.map(x => [x.proveedor, x.fecha, f(x.neto), f(x.diferencia)]))}
### Facturas con pago parcial (siguen pendientes)
${tabla(['Proveedor', 'Factura', 'Total', 'Saldo'], j.conSaldo.map(x => [x.proveedor, x.numero, f(x.total), f(x.saldo)]))}
### Facturas 2026 figuradas como pagadas y sin OP (${j.sinOP.length}, ${f(j.sinOP.reduce((s, x) => s + Number(x.total), 0))})
Su estado "pagada" viene de la planilla de Cuentas por Pagar; no se encontró un pago que se pueda cruzar con certeza.

${porProv(j.sinOP, x => `${x.numero} ${f(x.total)}${x.fecha_pago ? ' (' + x.fecha_pago + ')' : ''}`)}

### Pagadas con OP pero sin comprobante guardado (${j.sinComprobante.length - j.sinOP.length} facturas)
El pago se ve en el extracto o en la OP de Tango, pero no hay archivo de transferencia.

${porProv(j.sinComprobante.filter(x => !j.sinOP.some(s => s.proveedor === x.proveedor && s.numero === x.numero && s.fecha === x.fecha)), x => x.numero)}

### Pagos del extracto a proveedores sin factura identificada (${j.lineasSinFactura.length})
${tabla(['Fecha', 'Importe', 'Proveedor', 'Comentario del extracto'], j.lineasSinFactura.map(x => [x.fecha, f(x.debito), x.proveedor.replace(/\|/g, '/'), (x.comentario || '').replace(/\|/g, '/')]))}
### Certificados de retención sin usar (${j.certificadosSinUsar.length})
${j.certificadosSinUsar.map(x => `- ${x.archivo} (${x.fecha}, ${f(x.importe)})`).join('\n')}

### Archivos de la carpeta de pagos que no son pagos a proveedores (${j.otros.length})
${j.otros.map(x => `- ${x.archivo}: ${x.motivo}`).join('\n')}
`;
fs.appendFileSync('docs/carga-2026.md', md);
console.log('ok', md.length, saldo21101);
process.exit(0);
