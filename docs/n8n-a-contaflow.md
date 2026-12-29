# n8n → ContaFlow: qué tarea pasa a cada lado

**Decisión de Ro (29/12/2026, ajustada el mismo día):** las tareas de carga de facturas, comprobantes de pago y lote las hace ContaFlow. **Siguen en n8n**, sin que ContaFlow las contemple: la solicitud mensual de factura, los reclamos y el colaborador presentado por Sofi. Las retenciones para Sole no se mandan: ella las ve en el sistema. De ContaFlow, n8n solo toma el **aviso de pago**.
ContaFlow decide, calcula, carga, renombra, arma archivos y prepara el texto de cada mail. n8n solo envía el mail (o deja el borrador en Gmail de rocio@itclickmedia.com).

> **Este relevamiento se hizo en modo solo lectura.** No se modificó, desactivó ni borró nada de n8n. Ro lo apaga cuando ContaFlow esté probado.
> Fuente: `C:\Users\rocio\.n8n\database.sqlite` abierto como solo lectura (13 flujos) y `Downloads\workflow_cxp\CxP_Marcar_Facturas_Pagadas.json`. n8n corre en `localhost:5678` y responde.
> No se copió ninguna clave ni credencial a este documento.

Estados: ⬜ pendiente · 🔧 hecho y probado en pantalla, falta que Ro lo prenda · ✅ en uso.

## 0. Cómo conviven los dos sistemas durante la transición

1. **Cada tarea nueva de ContaFlow arranca con su interruptor APAGADO** (Configuración → Automatizaciones). Ro lo prende **cuando apague el flujo equivalente de n8n**. Nunca tienen que correr los dos a la vez (renombrados dobles, mails duplicados, facturas cargadas dos veces).
2. **Prefijo de "ya cargada":** n8n renombra los archivos como **`CXP - nombre.pdf`** (con espacios; lo confirma el nodo "Renombrar archivo en Drive"). El prompt hablaba de "CXP-". ContaFlow usa el prefijo **configurable** (`drive_prefijo_cargado`, por defecto `CXP - `) y **saltea todo archivo que empiece con `CXP -` o `CXP-`**. Así, si por error corrieran los dos, cada uno respeta lo que renombró el otro.
3. **Un solo flujo de n8n queda vivo:** el que lee la bandeja "Mails a enviar" de ContaFlow y crea el borrador / envía (sección 2).

## 1. Los flujos que hay hoy en n8n (13)

| # | Flujo n8n | Estado en n8n | Qué hace hoy | Qué pasa a ContaFlow | Qué queda en n8n | Estado | Cómo probarlo |
|---|---|---|---|---|---|---|---|
| 1 | **Facturas Proveedores Drive → CxP Claude** | 🟢 activo (cada pocos segundos) | Recorre las subcarpetas de proveedores del Drive, toma los PDF que no empiezan con "CXP -", los pasa a Google Doc para sacar el texto, le pide los datos a Claude (Haiku 4.5), agrega una fila al Google Sheet **CxP**, verifica la fila, renombra el archivo "CXP - …" y verifica el renombrado. | **Todo.** La corrida diaria de las 00:00 (bloque 1.1): lee PDF e imágenes, extrae con la API de Claude (modelo en `parametros`), valida receptor/emisor/duplicado/importes, carga la factura con su asiento o la manda a la Bandeja con el motivo, y renombra "CXP - …". Ya no escribe en el Sheet. | Nada | 🔧 | `/configuracion-drive` → "Sincronizar ahora" (con el interruptor prendido). Probado con carpeta local de prueba: 2 cargadas, 5 a la Bandeja con motivo, 1 duplicada. |
| 2 | **Comprobantes de Pago → CxP + Aviso** | ⚪ inactivo (cada 15 min, L a V 8-19) | Lee la carpeta Comprobantes → mes, saca el texto de cada comprobante bancario / OP / certificado, lo matchea contra el CxP y el lote, renombra **"Comprobante de Pago - Proveedor - FC Nro X"**, crea subcarpeta por proveedor solo si hay retención, marca "Pagado" en el CxP y deja un borrador del **Aviso de Pago**. | **Se activa con el lote** (ajuste de Ro 29/12): cuando el lote está aprobado y se ejecuta, ContaFlow ya calculó la retención y generó las OP; desde ese momento busca en Comprobantes → mes **solo los comprobantes de las OP de ese lote** (corrida de las 00:00 y botón "Buscar comprobantes ahora"), los matchea por proveedor e importe neto, los renombra, crea la subcarpeta si hay retención y los **archiva en el sistema** (OP, lote y cuenta corriente). La búsqueda sigue hasta que están todos y el lote queda "comprobantes completos". Lo que no coincide con una OP de un lote ejecutado va a la Bandeja sin renombrar. Prepara el **texto del aviso de pago** en "Mails a enviar". | Crear el borrador / enviar el aviso | 🔧 | Ejecutar un lote, dejar los comprobantes en Comprobantes → mes y abrir el lote → "Buscar comprobantes ahora". Probado: lote de 4 pagos, 3 vinculados a la corrida y el 4.º con el botón → "Comprobantes completos". |
| 3 | **Retenciones para Sole (1 y 16)** | 🟢 activo (días 1 y 16, 10 hs) | Junta de la quincena cada certificado de retención, su OP y el comprobante de pago y deja un borrador para Sole con todo adjunto. | **Nada se arma ni se manda.** Sole entra a ContaFlow con su usuario de contadora (solo lectura) y ve las retenciones en **Contabilidad → Retenciones practicadas** (filtro por mes y quincena, certificado, OP, comprobante y factura, totales). El Excel se exporta a pedido, no se genera solo. | **Queda en n8n — no se contempla en ContaFlow.** Reemplazado por el acceso de Sole al sistema, sin mail. | ✅ (reemplazado) | Entrar con un usuario contador a Retenciones practicadas: ve todo y no puede modificar nada (probado). |
| 4 | **Solicitud de Facturación - Honorarios (mensual)** | 🟢 activo (25 al 31, 10 hs; una vez por mes; **en borrador**) | Arma un mail por persona con honorarios y por proveedor de alquiler, con el link a su carpeta de Drive y el instructivo adjunto. | Nada. | **Queda en n8n — no se contempla en ContaFlow** (lista de a quién pedir y texto). | ✅ (sigue en n8n) | — |
| 5 | **Reclamo de facturas de honorarios y de datos bancarios (días 3 y 8)** | ⚪ inactivo (días 3 y 8, 10 hs) | Revisa la carpeta de cada persona: si no subió nada desde el 25, deja un recordatorio en borrador. | Nada. | **Queda en n8n — no se contempla en ContaFlow.** | ✅ (sigue en n8n) | — |
| 6 | **Facturación colaboradores (mails de Sofi) → borrador** | 🟢 activo (mail nuevo de Sofi, cada 5 min) | Lee el mail de Sofi, busca al colaborador en el maestro, si es nuevo lo agrega y **crea su carpeta de Drive**, y deja en borrador la respuesta. | Nada del flujo de Sofi. (El alta de proveedores nuevos que propone la corrida de facturas, con su carpeta en el Drive al aprobarlo, **se queda**: es parte de la carga de facturas.) | **Queda en n8n — no se contempla en ContaFlow.** | ✅ (sigue en n8n) | — |
| 7 | **Impuestos de Sole → Calendario + Drive + recibido (base)** | 🟢 activo (mail de Sole con adjuntos) | Cuando entra un mail de Sole con PDF, detecta si es IC o LBO y el impuesto de cada PDF (SICORE, IVA, IIBB, Ganancias, Bs. Pers., Cargas Sociales), guarda el PDF en el Drive, carga una fila por impuesto en el calendario de vencimientos y deja el borrador "confirmo recepción". | ⬜ **Falta decidir** (nota A): el motor ya existe a medias (Impuestos y servicios, DDJJ, Vencimientos). Para que ContaFlow lea ese mail hay que conectarle Gmail. | El borrador "confirmo recepción" | ⬜ | — |
| 8 | **Lote de Pagos → armar solapa (base)** | ⚪ inactivo (manual) | Arma las filas de un lote desde lo vencido y no pagado y crea una solapa en el Google Sheet. | El **lote de ContaFlow con las reglas de Ro** (sección 3). Exportación opcional: planilla CSV (coma decimal, punto de miles). | Nada | 🔧 | Lote de pagos → nuevo lote (candidatos) y, en el lote, botón "Planilla (CSV)". |
| 9 | **Maestro: alta de proveedores nuevos (base)** | ⚪ inactivo (L a V, 9 hs) | Busca proveedores con facturas en el CxP que no están en "Proveedores y Cuentas" y los agrega con cuenta Tango según el servicio y la carpeta de Drive. | La corrida diaria propone el alta del proveedor nuevo (queda en la Bandeja con el motivo) y crea su carpeta en el Drive al aprobarlo. | Nada | 🔧 | Factura de un CUIT que no está en el maestro → Bandeja → "Dar de alta este proveedor" (probado). La cuenta contable y la carpeta de Drive se completan después. |
| 10 | **Facturas Clientes Drive → CxC Claude** | ⚪ inactivo (cada 40 s) | Igual que el #1 pero para facturas **emitidas** (carpetas por cliente/proyecto), con anulación de NC en el Sheet CxC. | ⬜ Las emitidas se cargan desde ContaFlow (ARCA / carga manual). Queda fuera de este ciclo. | Nada | ⬜ (inactivo) | — |
| 11 | **Facturas Clientes Drive → CxP Claude** | ⚪ inactivo (cada 1 min) | Versión vieja del #1. | Reemplazado por el #1. | Nada | ✅ (obsoleto) | — |
| 12 | **ARCA - EXCEL** | ⚪ inactivo | Cuando cae un Excel de ARCA en el Drive, identifica al cliente por CUIT y agrega las filas a la planilla del cliente. | Lo cubre la **importación de Mis Comprobantes** de ContaFlow (1.4: sigue siendo un archivo). | Nada | ✅ (cubierto) | Importación → ARCA. |
| 13 | **Renombrar Facturas Existentes CxC (one-time)** | ⚪ inactivo (manual, una sola vez) | Renombraba de una vez las facturas viejas de clientes. | No hace falta. | Nada | ✅ (obsoleto) | — |

### Otras tareas de la lista de Ro que **no están** entre los 13 flujos de este n8n

| Tarea | Qué hace ContaFlow | Qué queda en n8n | Estado |
|---|---|---|---|
| **Budget Time Out (editorial y comercial) y comisiones** | El "Real" de cada rubro del budget y de las comisiones sale de ContaFlow (Presupuesto en formato budget de Time Out, punto 17 del Bloque 8, y comisiones con la regla del 4% de lo cobrado). Si el Google Sheet del budget tiene que seguir actualizado, ContaFlow escribe las columnas "Real" respetando su formato. | Nada | ⬜ depende del Bloque 8 (no hay un flujo de n8n con ese nombre en esta PC: confirmar dónde corre). |
| **Gastos Snack Play / Urban Play para Mari** | Es de **Zeppelin**, no de IT Click. | **Todo, por ahora.** | ⬜ Queda en n8n hasta que Zeppelin exista como empresa en ContaFlow (Bloque 10). No aparece entre los 13 flujos de esta PC: probablemente corre en otro n8n. |

> **Nota A — mails que entran.** Los flujos #6 y #7 se disparan cuando **llega** un mail (de Sofi o de Sole). Para que ContaFlow los lea solo hay que conectarle Gmail (mismo permiso de Google de la conexión del Drive, con lectura de correo). Mientras tanto, ContaFlow ya sabe hacer el trabajo cuando recibe el texto: Ro lo pega en una pantalla, o n8n se lo reenvía con `POST /api/colaboradores/desde-mail`. **Decisión pendiente de Ro:** ¿se conecta Gmail a ContaFlow o n8n sigue siendo "el que escucha" estos dos mails?

## 2. Cómo se conectan los mails (el único flujo de n8n que queda)

ContaFlow tiene una bandeja **"Mails a enviar"** (menú Administración → Mails a enviar) con: tipo, destinatario, asunto, cuerpo, adjuntos, modo (borrador / envío) y estado (pendiente / borrador creado / enviado / error).

* **Tipo:** solo el **aviso de pago** (se prepara cuando la OP de un lote ejecutado recibe su comprobante).
* **Destinatario:** sale del email del maestro de proveedores. Si falta, el mail queda en "Falta el email" y no se ofrece a n8n.
* **Textos:** replican el formato de los mails que Ro ya mandó (mismas negritas, subrayados y resaltados) con la firma **Rocio Spina / Asistente de Administración** (nunca la de Time Out). El aviso de pago no lleva importes, ni números de OP ni de retención.
* **Adjuntos:** son rutas de archivos de esta PC (por ejemplo `C:\Users\rocio\Downloads\RETENCIONES\…`).

### Configurar el único flujo de n8n (lo arma Ro con Claude; ContaFlow no lo crea ni lo activa)

1. **Disparador:** programado, cada 5 o 10 minutos (o el que quiera Ro).
2. **Leer pendientes:** nodo HTTP `GET http://localhost:3000/api/mails/pendientes` con el encabezado `x-api-key: <MAILS_API_KEY>`.
   La clave está en `C:\Users\rocio\Documents\contaflow\.env.local` (línea `MAILS_API_KEY=`). **No se escribe en este documento ni en el chat.** En n8n se guarda como credencial "Header Auth".
   Devuelve una lista: `id`, `tipo`, `destinatario`, `cc`, `asunto`, `cuerpo_html`, `adjuntos` (rutas), `modo` (`borrador` | `envio`).
3. **Por cada mail:** leer los archivos de `adjuntos` con "Read Binary File"; nodo Gmail (cuenta rocio@itclickmedia.com): si `modo = borrador` → *Crear borrador*; si `modo = envio` → *Enviar*. El cuerpo es HTML listo: se pasa tal cual.
4. **Avisar el resultado:** nodo HTTP `POST http://localhost:3000/api/mails/{id}/estado` con el mismo `x-api-key` y el cuerpo `{ "estado": "borrador_creado" | "enviado" | "error", "detalle": "texto opcional" }`.
5. Los flujos de n8n de solicitud de factura, reclamos y Sofi **no se tocan**: siguen como están, con sus propios borradores.

## 3. El lote de pagos con las reglas de Ro (flujo #8) — hecho

* Ordenado por **empresa** y, dentro de cada una, por **mes de más viejo a más nuevo**.
* Una línea por **proveedor y por proyecto**, con el total que sale por banco.
* Facturas a **Libero Contenidos**: comentario **"SE PAGA DESDE EL BCO LBO"**.
* **Nunca** lo facturado a **CROSSLATAM LLC**.
* Desde el lote posterior a diciembre 2026, sin **Casamiquela Sheila** ni **Ali Néstor Andrés**.
* Exportación opcional (planilla CSV con coma decimal y punto de miles, para pegar en el Google Sheet durante la transición).
* Las exclusiones (CROSSLATAM, Libero, Casamiquela, Ali) están en el código y en `proveedores.excluir_lote_desde`; el banco de cada línea sale del maestro de proveedores, que hoy no lo tiene cargado (aparece "SIN BANCO").

## 4. Qué tiene que hacer Ro para apagar n8n, flujo por flujo

1. Probar la tarea en ContaFlow (columna "Cómo probarlo").
2. **Apagar el flujo equivalente en n8n.**
3. Prender el interruptor de la tarea en ContaFlow (Configuración → Automatizaciones).
4. Anotar la fecha en la columna Estado (⬜ → ✅).

Orden recomendado: #1 (facturas de proveedores) → #2 (comprobantes de pago, junto con el lote) → #8/#9. Los flujos #3, #4, #5 y #6 no se migran.
