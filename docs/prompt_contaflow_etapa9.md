# Prompt para Claude Code — ContaFlow etapa 9: carga completa del año 2026 desde la carpeta de Ro

## Origen de los datos
La carpeta es `C:\Users\rocio\Downloads\AÑO 2026\00. Año 2026` (unos 2.000 archivos, 219 MB).

- **NO modifiques, muevas ni renombres nada de esa carpeta.** Es el original de Ro.
- Los archivos que ContaFlow necesite guardar se copian a `facturas-pdf/2026/...` o a `datos/2026/...`. Las dos carpetas están en .gitignore y **no se suben a GitHub**.

## Reglas
Son las de siempre:
- backup de `contaflow.db` antes de cada bloque;
- cero datos inventados;
- estados solo desde `estados.ts`;
- todo comprobante con su asiento (borrador) y reverso si se modifica.

Además:
- Si un dato no se puede cruzar con certeza, **no se fuerza**: va a una lista de "a revisar" en `docs/carga-2026.md`, con archivo y motivo.
- Commit + push por bloque.
- Al final de cada bloque, una tabla en `docs/carga-2026.md` con lo cargado, lo salteado y la conciliación contra la fuente.

## Qué hay en la carpeta
| Carpeta / archivo | Contenido |
|---|---|
| `01. Facturas de Proveedores - 2026/` | 910 archivos en 113 subcarpetas (una por proveedor). Los PDF de ARCA se llaman `CXP - <CUIT>_<tipo>_<PV>_<número>.pdf`. Hay algunos .jpeg y un .docx. |
| `02. Pago de Proveedores - 2026/` | 832 comprobantes de pago en carpetas por mes (ENERO…DICIEMBRE), con nombre `Comprobante de Pago - <Proveedor> - FC Nro <X> (y Y…)`. Algunas subcarpetas por proveedor tienen OP y certificado de retención. |
| `03. Facturación y Ventas/` | 172 archivos en 24 carpetas por cliente (Matanza, Visit BUE, Foto Multa, MDA, Minor Hotels, etc.). En Foto Multa hay Excel mensuales de La Matanza. |
| `04. Impuestos y Contabilidad/` | DDJJ de IVA (mensuales, presentaciones, Libro IVA Digital, compensación, plan de pagos IVA 08/2026), IIBB (local hasta 04/2026 y CM desde 07/2026), SICORE (F.144 mensuales, VEP, pago a cuenta), Bienes Personales acciones y participaciones 2024, BALANCES 2024 y 2025. |
| `05. Legal y Societario/` | Estatuto, constancia de CUIT, constancia de inscripción en Convenio Multilateral, A404. |
| `BANCO IT CLICK/Banco Credicoop 2026 IT CLICK.xlsx` | Extracto 02/01/2026 al 31/07/2026, 999 líneas con Comentarios y Empresa Fantasía. El saldo inicial calculado es $23.418.251,19, igual al cierre 2025 que ya está en ContaFlow. |
| `BANCO IT CLICK/Extracto bancario - Julio a Noviembre de 2026 - IT CLICK VIDEO SA.xlsx` | Extracto julio a noviembre, en 5 hojas. |
| `Cuentas por Pagar y Cobrar IC - TO 2026.xlsx` | CxP / CxC; ya cargado el 16/12. |
| `Lote de Pagos - 2026.xlsx` | Los lotes de pago del año, por solapa. |
| `Comisiones - Time Out ARG.xlsx` | Comisiones comerciales. |
| `Budget Time Out 2026 - Comercial & Editorial.xlsx` | Presupuesto comercial y editorial. |
| `Control de Cajas Chicas y  GUIAS - 2026.xlsx` | Cajas chicas y guías. |
| `2026_Calendario Impuestos_ LBO_IC.xlsx` | Vencimientos y planes de pago. |

---

## Bloque 1 — Bancos (primero: destraba la conciliación)
1. **Extractos de enero a junio 2026:** importá desde `Banco Credicoop 2026 IT CLICK.xlsx` solo esas líneas.
2. **Julio a noviembre:** reemplazá el extracto #2 (julio-septiembre, con el saldo inicial mal tipeado) por el archivo de julio a noviembre. Usá la función de reimportar, que avisa y reemplaza.
3. **Julio duplicado:** julio está en los dos archivos. Usá el de julio-noviembre y verificá que las líneas de julio coincidan entre los dos archivos. Si no coinciden, anotalo.
4. **Saldos encadenados:** el saldo tiene que encadenar sin saltos desde $23.418.251,19 (31/12/2025) hasta el cierre de noviembre. Informá cualquier salto.
5. **Comentarios y Empresa Fantasía:** cargalos en la línea. Aplicá las reglas de conciliación (comisiones, impuesto a los débitos y créditos, SIRCREB) y generá sus asientos.

## Bloque 2 — PDF de facturas de proveedores
1. Vinculá cada PDF a su factura recibida 2026 por CUIT + tipo + punto de venta + número, que salen del nombre `CXP - <CUIT>_<tipo>_<PV>_<número>.pdf`. Los que no siguen ese formato, cruzalos por carpeta de proveedor y número, solo si el resultado es único.
2. Copialos a `facturas-pdf/2026/<proveedor>/` y guardá la ruta en la factura, para que funcionen el ojito del aging y de la cuenta corriente.
3. **Informá:**
   - facturas 2026 sin PDF;
   - PDF sin factura en ContaFlow, que pueden ser facturas que faltan cargar.

## Bloque 3 — Pagos: OP por cada pago real
Hoy hay 835 facturas "pagadas sin OP" y el saldo de 21101 Proveedores no cierra.
1. **Cruce de cada comprobante de pago:** por proveedor (normalizá nombres contra el maestro: los archivos usan "Apellido Nombre" o nombre de fantasía), número(s) de FC del nombre del archivo y mes de la carpeta, contra:
   - las facturas pagadas de 2026;
   - la fecha de pago del CxP;
   - `Lote de Pagos - 2026.xlsx`.
2. **Con cruce seguro:** generá la OP histórica (origen `planilla_2026`) con:
   - las facturas canceladas;
   - la fecha de pago;
   - el banco;
   - el comprobante adjunto;
   - la retención de Ganancias, si hay certificado en la subcarpeta del proveedor o figura en el F.144 de SICORE del mes. **No recalcules ni inventes retenciones**: usá el certificado.

   Esa OP genera su asiento (Debe 21101 / Haber banco y 21410) y queda pendiente de conciliar.
3. **Conciliación:** conciliá cada OP con su línea del extracto (bloque 1) por importe y fecha (±3 días hábiles). Si hay más de una candidata, queda a revisar.
4. **Informá:**
   - pagos sin factura;
   - facturas pagadas sin comprobante;
   - diferencias de importe.

   Al terminar, el control "saldo 21101 = facturas pendientes" se tiene que acercar. Explicá la diferencia que quede.

## Bloque 4 — Facturación y ventas
1. Vinculá los PDF de facturas emitidas de `03. Facturación y Ventas/` a sus facturas 2026 por número.
2. Conciliá los cobros con los créditos del extracto. En el extracto, el Comentario dice "Cobranza <cliente> - FC Nro X".
3. Las 11 facturas de La Matanza con punto de venta 00002 ($349.600.000) que están en las columnas de LBO: confirmá en los PDF quién es el emisor (CUIT) y cargalas solo si son de IT Click (CUIT 30-71475972-4).
4. Los Excel mensuales de Foto Multa son el detalle del servicio a La Matanza: guardalos como adjuntos de la factura del mes. No son facturas.

## Bloque 5 — Impuestos 2026
Cargá las DDJJ 2026 en Impuestos, igual que las de 2025:
- IVA mensual, con su presentación y pago;
- IIBB (local de 12/2025 a 04/2026 y Convenio Multilateral desde 07/2026). **Con esto queda resuelto desde cuándo rige el CM.** Usá el formulario para ver qué meses hay y anotá los que faltan (05 y 06/2026);
- SICORE (F.144 y presentaciones), con VEP y pago a cuenta;
- compensación de saldo de IVA 01/2026;
- plan de pagos de IVA 08/2026, con sus cuotas en Vencimientos, indicando en notas "cuota X de Y".

Para cada DDJJ guardá período, importe determinado, saldo a favor, fecha de presentación y PDF adjunto. Cuando el PDF no permita leer un importe con certeza, dejalo vacío y en la lista a revisar.

Después:
- compará la liquidación borrador de ContaFlow contra cada DDJJ y mostrá las diferencias;
- cargá el calendario de `2026_Calendario Impuestos_ LBO_IC.xlsx` en Vencimientos, **solo lo de IT Click**. Lo de LBO, listalo aparte.

Balances 2024 y 2025, y Bienes Personales acciones y participaciones 2024: guardalos como documentos de la empresa (ver bloque 7).

## Bloque 6 — Planillas de gestión
1. **Comisiones comerciales:** cargalas en el módulo de comisiones y cruzalas con las facturas de comisiones de los comerciales.
2. **Budget Time Out 2026 (comercial y editorial):** cargalo en el submódulo Presupuesto como presupuesto 2026 y comparalo contra el real del P&L. Ojo: es de Time Out como línea de negocio; respetá cómo se identifica en ContaFlow (Empresa Fantasía / línea de negocio).
3. **Control de Cajas Chicas y Guías:**
   - usalo para los **saldos iniciales de las 4 cajas** del fondo fijo (con su fecha) y para los movimientos de 2026;
   - con eso los 4 controles de caja tienen que pasar a verde;
   - las guías, cargalas en Ventas guías / stock si corresponde.
4. **Lote de Pagos 2026:** cargá los lotes históricos como lotes ejecutados vinculados a sus OPs del bloque 3.

## Bloque 7 — Documentación de la empresa
Creá un "Legajo de la empresa" en Administración, igual que el legajo de proveedores, con:
- estatuto;
- constancia de CUIT;
- inscripción en Convenio Multilateral;
- A404;
- balances 2024 y 2025;
- Bienes Personales acciones y participaciones 2024.

Cada documento con tipo, fecha y PDF.

---

## Pendientes chicos de la etapa 8
- La factura emitida 00000338 quedó en estado "vencida", que no existe para las emitidas: corregila.
- Generá el asiento de la línea "Suscripción al Periódico Acción" que quedó sin asiento.

## Al terminar
- `docs/carga-2026.md` completo, con la tabla por bloque y las listas a revisar.
- Controles de cuadre corridos y cada rojo explicado.
- Checklist actualizado y git push.
