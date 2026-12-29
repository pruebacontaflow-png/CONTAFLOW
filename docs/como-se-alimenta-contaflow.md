# Cómo se alimenta ContaFlow (guía corta para Ro y Mari)

## Lo que entra solo
| Qué | Cuándo | Dónde se ve |
|---|---|---|
| **Facturas de proveedores** que se suben al Drive (carpeta de cada proveedor) | Todas las noches a las 00:00 | Inicio → "Lo que entró solo desde el Drive". Las que no pasaron las validaciones quedan en **Bandeja** con el motivo. |
| **Comprobantes de pago** (carpeta Comprobantes → mes) | Todas las noches a las 00:00 | Se vinculan con su OP; los que no, quedan en Bandeja → "Comprobantes de pago". |
| **Mail de retenciones para Sole** | Días 1 y 16 | Mails a enviar (con el Excel y los PDF también en `Descargas\RETENCIONES`) |
| **Solicitud mensual de factura** (honorarios y alquiler) | Del 25 al 31 | Mails a enviar |
| **Reclamo** de honorarios sin factura | Días 3 y 8 | Mails a enviar |

Una factura "cargada automáticamente" queda marcada **"sin revisar"** en Inicio hasta que alguien la marque como revisada.
Todo esto arranca **apagado**: se prende en Configuración → Google Drive y tareas, tarea por tarea, y solo después de apagar el flujo equivalente en n8n.

## Lo que sigue siendo manual
- Cargar facturas **emitidas** (ARCA o carga manual).
- Aprobar en la Bandeja lo que el sistema no pudo cargar (proveedor nuevo, importes que no suman, receptor distinto, nota de crédito parcial, confianza baja).
- Vincular a mano los comprobantes de pago que no matchearon.
- Revisar los mails y mandarlos (n8n solo los toma de "Mails a enviar" y deja el borrador o los envía).
- Completar el email de los proveedores que no lo tienen (quedan como "Falta el email").

## Lo que se importa con un archivo
Extractos bancarios y Mis Comprobantes de ARCA: siguen siendo archivos (Importación).

## Dónde ver lo que falta revisar
1. **Inicio → "Lo que entró solo desde el Drive"**: resumen de la última corrida y de las "cargadas sin revisar".
2. **Bandeja**: facturas con motivo y comprobantes sin vincular.
3. **Mails a enviar**: pendientes, con error o sin email.
4. **Google Drive y tareas → Estado de la conexión**: verde/rojo de Drive, clave de Claude, tarea de las 00:00 y carpeta raíz, más el historial de corridas.

## Si la PC estuvo apagada
No hay que hacer nada: al prenderla la tarea programada corre sola y, si no alcanzó, ContaFlow completa la corrida de hoy al abrirlo. Si se apagó varios días, se procesa todo lo que haya en el Drive y los mails se arman una sola vez.
