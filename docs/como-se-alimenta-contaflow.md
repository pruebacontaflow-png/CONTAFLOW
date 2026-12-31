# Cómo se alimenta ContaFlow (guía corta para Ro y Mari)

## Lo que entra solo
| Qué | Cuándo | Dónde se ve |
|---|---|---|
| **Facturas de proveedores** que se suben al Drive (carpeta del año → «Facturas de Proveedores» → carpeta de cada proveedor) | Todas las noches a las 00:00 | Inicio → "Lo que entró solo desde el Drive". Las que no pasaron las validaciones quedan en **Bandeja** con el motivo. |
| **Comprobantes de pago** (carpeta Comprobantes → mes) | Cuando se **ejecuta un lote**, y todas las noches a las 00:00 hasta que están todos | Se archivan en la OP, el lote y la cuenta corriente. El lote muestra "comprobantes 3 de 4" y, al final, "comprobantes completos". Los que no coinciden con una OP de un lote ejecutado quedan en Bandeja → "Comprobantes de pago". |
| **Facturas emitidas, impuestos y legal** (carpetas «Facturación y Ventas», «Impuestos» y «Legal» del año) | Todas las noches a las 00:00 | El PDF de una factura emitida se vincula solo por su número. Impuestos y Legal esperan tu confirmación en **Bandeja → Documentos del Drive**. |
| **Aviso de pago** | Cuando la OP recibe su comprobante | Mails a enviar (n8n lo envía o deja el borrador) |

**Retenciones para Sole:** no se manda nada. Sole entra con su usuario de contadora (solo lectura) a **Contabilidad → Retenciones practicadas** (filtro por mes y quincena, certificados, OP, comprobantes, totales y exportación a Excel a pedido).
**Siguen en n8n (ContaFlow no las toca):** solicitud mensual de factura, reclamos de facturas y datos bancarios, y colaborador presentado por Sofi.

Una factura "cargada automáticamente" queda marcada **"sin revisar"** en Inicio hasta que alguien la marque como revisada.
Todo esto arranca **apagado**: se prende en Configuración → Google Drive y tareas, tarea por tarea, y solo después de apagar el flujo equivalente en n8n.

## La carpeta del año nuevo (una vez por año)
En Configuración se conectó **una sola carpeta madre**. Cada año hay que crear adentro la carpeta del año nuevo **con los mismos nombres que la de 2026, cambiando solo el año**:
`00. Año 2027` → `01. Facturas de Proveedores - 2027`, `02. Pago de Proveedores - 2027` (con una carpeta por mes), `03. Facturación y Ventas`, `04. Impuestos y Contabilidad`, `05. Legal y Societario`.
ContaFlow la encuentra solo (el nombre tiene que llevar el año). **En enero revisa también la del año anterior**; si todavía no creaste la nueva, sigue con la anterior y avisa en el Inicio «No se encontró la carpeta 2027 en el Drive». Detalle y cómo corregir un nombre a mano: `docs/conexion-google-drive.md`, sección 4.

## Lo que sigue siendo manual
- Cargar facturas **emitidas** (ARCA o carga manual).
- Aprobar en la Bandeja lo que el sistema no pudo cargar (proveedor nuevo, importes que no suman, receptor distinto, nota de crédito parcial, confianza baja).
- Vincular a mano los comprobantes de pago que no matchearon.
- Revisar los avisos de pago (n8n solo los toma de "Mails a enviar" y deja el borrador o los envía).
- Completar el email de los proveedores que no lo tienen (quedan como "Falta el email").

## Lo que se importa con un archivo
Extractos bancarios y Mis Comprobantes de ARCA: siguen siendo archivos (Importación).

## Dónde ver lo que falta revisar
1. **Inicio → "Lo que entró solo desde el Drive"**: resumen de la última corrida y de las "cargadas sin revisar".
2. **Bandeja**: facturas con motivo y comprobantes sin vincular.
3. **Mails a enviar**: avisos de pago pendientes, con error o sin email.
3. **Lote de pagos → lote ejecutado**: cuántos comprobantes le faltan.
4. **Google Drive y tareas → Estado de la conexión**: verde/rojo de Drive, clave de Claude, tarea de las 00:00 y carpeta raíz, más el historial de corridas.

## Si la PC estuvo apagada
No hay que hacer nada: al prenderla la tarea programada corre sola y, si no alcanzó, ContaFlow completa la corrida de hoy al abrirlo. Si se apagó varios días, se procesa todo lo que haya en el Drive y los comprobantes de los lotes ejecutados se buscan en esa corrida.
