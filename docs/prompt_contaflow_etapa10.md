# Prompt para Claude Code — Etapa 10: ContaFlow exacto al 23/12/2026 (paquete 2024-2026) + asientos, firma, PDFs y recibos

Reemplaza a `docs/prompt_contaflow_pdf-recibos-asientos.md`.

## Fuente de verdad
Ro dejó un paquete de importación **revisado y conciliado**. Es la fuente de verdad para que ContaFlow quede **exacto al día de hoy**:

`C:\Users\rocio\Downloads\IT CLICK - Importacion ContaFlow\IT CLICK ContaFlow 2024-2026`

| Archivo | Contenido |
|---|---|
| `00_LEEME_y_Control.xlsx` | Criterios de estado, **saldos de control al 23/12/2026** y faltantes conocidos. **Leelo primero.** |
| `01_Maestro_Proveedores.xlsx` | 235 proveedores: CUIT, razón social ARCA, cuenta Tango y nº, CBU, email, carpeta de Drive, deuda hoy. |
| `02_Maestro_Clientes.xlsx` | 40 clientes con empresas fantasía, proyectos y saldo hoy. |
| `03_Facturas_Recibidas_2024-2026.xlsx` | 2.118 comprobantes con estado, F_Pago, saldo pendiente, origen del estado, CAE, archivo de la factura y del comprobante de pago. Hojas "Deuda hoy (pendientes)" y "A revisar". |
| `04_Facturas_Emitidas_2024-2026.xlsx` | 375 comprobantes con estado, F_Cobro y saldo. Hojas "Cobranzas pendientes hoy" y "A revisar". |
| `05_Pagos_Cobros_y_Lotes.xlsx` | Pagos por factura (1.878), cobros por factura (287), OP de Tango 2024-2025, recibos de Tango 2024-2025 y lotes de pago 2026. |
| `06_Bancos_Credicoop_2024-2026.xlsx` | Extracto 2025-2026 (3.090 líneas, con Detalle, Empresa fantasía, Cta Tango y Comentario) y movimientos bancarios 2024 según los libros de Tango. |
| `07_Impuestos.xlsx` | Vencimientos IC, pendientes hoy y pagos de impuestos de Tango 2024-2025. |
| `08_Contabilidad.xlsx` | Plan de cuentas Tango, asiento de apertura al 01/01/2024 y asientos de tesorería de Tango. |
| `PDF/` | Facturas recibidas, comprobantes de pago, facturas emitidas, DDJJ y documentos legales. La columna `Archivo_*` de cada planilla indica la ruta. |
| `Fuentes/` | Archivos originales de ARCA y de Tango, por si hace falta verificar algo. |

**Alcance:** IT Click, Time Out y Glup (todo bajo el CUIT de IT Click). **Libero queda afuera** y **2023 no se carga**.

## Diferencias que encontré entre ContaFlow y el paquete (23/12)
**Facturas recibidas**
- ContaFlow tiene 1.609 y el paquete 2.118. Las 1.607 de ContaFlow están todas en el paquete; en ContaFlow faltan 411 de 2024, 91 de 2026 y 2 de 2025.
- **Pendientes de pago:** ContaFlow tiene 53 y el paquete **19, por $ 21.868.142,41**. De las 53 de ContaFlow, el paquete dice:
  - 16 pagadas;
  - 14 pendientes;
  - 12 a revisar;
  - 7 "No pagar";
  - 4 que son notas de crédito.

**Facturas emitidas**
- ContaFlow tiene 270 y el paquete 375. En ContaFlow faltan 49 de 2024 y 23 de 2026, que son sobre todo NC y facturas anuladas por NC.
- Cobranzas pendientes: ContaFlow tiene 11 y el paquete 12. Falta la 00001-00000002 de HAVAS por $ 88.636,37. Además, la 00000338 está en ContaFlow en estado "vencida", que no existe para las emitidas.

**Otros**
- **2024** no está cargado en ContaFlow: facturas, OP y recibos de Tango, banco según libros y asiento de apertura.
- **Recibos:** hay 1 solo en ContaFlow; el paquete trae 287 cobros por factura y los recibos de Tango 2024-2025.

## Reglas
- Backup de `contaflow.db` antes de cada bloque.
- **No modifiques, muevas ni renombres nada de la carpeta del paquete.**
- Los PDF que ContaFlow necesite se copian a `facturas-pdf/...`, que no se sube a GitHub.
- Todo comprobante con su asiento (borrador) y reverso si cambia. Nunca se borran asientos.
- **Estados:** manda el paquete. ContaFlow no inventa pagos ni cobros. Lo que el paquete pone en "Revisar" **no cuenta como deuda ni como cobranza pendiente**: queda en estado "a revisar" en ContaFlow, visible en una lista, fuera de los candidatos del lote y de la deuda.
- **Signos:** las notas de crédito restan siempre. En el "Resumen por año" del paquete algunos totales de NC figuran en positivo (2025 y 2026 emitidas, 2026 recibidas); al importar, tomalas en negativo y avisame si en la hoja de detalle el signo no es consistente.
- **No dupliques:** la clave es CUIT + tipo + punto de venta + número. Lo que ya existe se actualiza con el estado, la fecha y los archivos del paquete. Lo que falta, se agrega.
- Commit + push por bloque. Probá en pantalla con datos reales, abriendo los PDF.

---

## Bloque A — Sincronizar con el paquete
1. **Maestros:**
   - actualizá proveedores y clientes con el paquete (CUIT, razón social ARCA, cuenta Tango, CBU, email, carpeta de Drive, empresas fantasía y proyectos);
   - no pises datos cargados a mano en ContaFlow que el paquete tenga vacíos;
   - asigná la cuenta contable de cada proveedor desde `Nro_Cuenta_Tango`, salvo las cuentas de pasivo 21112 y 21701, que siguen pendientes para la contadora.
2. **Contabilidad base:**
   - verificá el plan de cuentas contra `08_Contabilidad` (agregá solo las cuentas que falten);
   - cargá el **asiento de apertura al 01/01/2024**.
3. **Facturas recibidas 2024-2026:**
   - agregá las que faltan y actualizá estado, F_Pago, saldo y archivos de todas;
   - las "Anulada por NC" quedan anuladas e imputadas a su NC;
   - PDF desde `Archivo_factura`; los de 2025 todavía no están en el paquete, así que quedan sin PDF.
4. **Facturas emitidas 2024-2026:**
   - lo mismo: agregá las que faltan (incluidas las NC) y actualizá estado, F_Cobro y saldo;
   - corregí la 00000338;
   - las 8 de DAK "Sin facturar" **no** se cargan como factura: anotalas en Cash Flow proyectado o en pendientes de facturar, según exista el lugar.
5. **Pagos:** por cada fila de "Pagos por factura" y de "OP Tango 2024-2025" que no tenga OP en ContaFlow, generá la OP histórica con:
   - sus facturas, fecha e importe;
   - el comprobante (`Archivo_comprobante_pago`);
   - el asiento de pago.

   Conciliala con la línea del extracto cuando coincida en importe y fecha. Las OP que ya existen no se duplican. Las OP que ContaFlow tiene de más, sin respaldo en el paquete, listalas sin borrarlas.
6. **Lotes 2026:** cotejá los lotes de ContaFlow contra "Lotes de pago 2026" y vinculalos a sus OP.
7. **Bancos:**
   - verificá que el extracto 2025-2026 de ContaFlow coincida línea a línea con el del paquete;
   - el saldo al 30/11/2026 tiene que dar **$ 53.563.637,60**;
   - completá Detalle, Empresa fantasía, Cta Tango y Comentario donde falten;
   - cargá **2024 según los libros de Tango** como cuenta "Credicoop (libros Tango 2024)" o como extracto marcado de esa fuente, sin mezclarlo con extractos reales;
   - dejá anotada la diferencia de **$ 1.063.029,21** entre el saldo de libros al 31/12/2024 y el extracto del 01/01/2025, y el salto del 01/07/2026. **No las ajustes.**
8. **Impuestos:** cargá o actualizá vencimientos, pendientes hoy y pagos de impuestos de Tango 2024-2025. Deben quedar como **vencidos sin pagar**:
   - el anticipo de Ganancias de $ 970.780,51 (vencimiento 15/12);
   - el pago a cuenta de SICORE de $ 162.044,27 (vencimiento 22/12).

## Bloque B — Asiento visible en todo lo conciliado
En Extractos → Conciliados, **toda** línea conciliada tiene el botón "Asiento". Hoy las vinculadas a una OP solo muestran "Orden de pago #NNN".
- vinculada a una OP: el asiento de pago de la OP;
- vinculada a un cobro: el asiento de cobro;
- por regla: el asiento de la regla.

El link a la OP o al recibo queda al lado. Si alguna no tiene asiento, generalo (borrador) o informalo en Controles.

## Bloque C — Firma de Lucas Jinkis en las OP y en los recibos
- La imagen está en `datos/firmas/firma-lucas-jinkis.png` (PNG transparente, 199×129). `datos/` no se sube a GitHub, así que la firma **no va al repositorio**.
- Cargala desde ese archivo al generar el PDF; si no existe, la línea de firma queda vacía, sin error.
- Va centrada sobre "Lucas Jinkis / Presidente / Por IT CLICK VIDEO SA" en el **PDF de la OP** y del **recibo de cobro**, proporcional y sin deformarla.
- En el comprobante de retención no va. Dejá un parámetro para activarla.

## Bloque D — PDFs prolijos (OP, comprobante de retención y recibo)
Los títulos de sección están desfasados de su banda gris:
- "AGENTE DE RETENCIÓN", "SUJETO RETENIDO" y "DATOS DE LA RETENCIÓN" quedan arriba de la banda;
- los datos se le superponen;
- la etiqueta "ORIGINAL" tapa el título "COMPROBANTE DE RETENCIÓN".

Corregilo así:
- título centrado verticalmente en su banda, con un margen fijo antes de los datos;
- datos en columnas etiqueta / valor que no pisan las bandas;
- la etiqueta ORIGINAL o DUPLICADO en su propio lugar, sin tapar nada;
- líneas separadoras parejas.

Unificalo en `src/lib/pdf/base.ts` con una función común de sección. Probalo con nombres largos e importes grandes.

## Bloque E — Recibos de cobro (modelo como la OP) y recibos reales 2024-2026
**PDF del recibo**, con el mismo modelo que la OP:
- encabezado azul de IT CLICK VIDEO SA y "RECIBO DE COBRO" RC-AAAA-NNNNNN;
- fecha;
- cliente (razón social, CUIT, condición de IVA);
- facturas canceladas (tipo, número, fecha, importe);
- medio de cobro (banco y referencia de la transferencia, o efectivo);
- retenciones sufridas, si las hay;
- total en números y en letras;
- firma de Lucas.

**Recibos reales:**
- generá un recibo por cada cobro de "Cobros por factura" y de "Recibos Tango 2024-2025" (paquete 05), con el **importe que efectivamente entró por banco**;
- vinculalo a la línea del extracto: en el Comentario del extracto figuran el cliente y el número de factura;
- asiento de cobro sin duplicar el que ya exista;
- si entró menos que la factura, la diferencia solo es retención sufrida si hay certificado; si no, queda como saldo y va a la lista a revisar;
- las facturas cobradas sin cobro identificado no llevan recibo: van a revisar.

## Bloque F — Control final contra el paquete
Corré los controles y armá `docs/control-paquete-2024-2026.md` con una tabla **paquete contra ContaFlow** para cada saldo de control de `00_LEEME_y_Control`:

| Control | Valor del paquete |
|---|---|
| Deuda con proveedores | 19 facturas, $ 21.868.142,41, y el detalle por proveedor de la hoja "Deuda por proveedor" |
| Cobranzas pendientes | $ 65.414.266,40, y el detalle por cliente |
| Saldo Credicoop al 30/11/2026 | $ 53.563.637,60 |
| "Resumen por año" | Cantidad y total por año, tipo y estado |
| A revisar | 71 recibidas ($ 22.902.003,92) y 15 emitidas ($ 49.679.315,33) |

**Todo tiene que coincidir.** Cada diferencia se explica comprobante por comprobante. Corregí lo que sea error de ContaFlow y anotá lo que sea un tema del paquete para que Ro lo revise.

Además:
- corré los Controles de cuadre y explicá cada rojo;
- actualizá el checklist y el estado actual;
- git push.
