# n8n → ContaFlow: qué tarea pasa a cada lado

**Decisión de Ro (29/12/2026):** toda tarea que hoy hace n8n la hace ContaFlow, salvo el **envío de mails**.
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
| 2 | **Comprobantes de Pago → CxP + Aviso** | ⚪ inactivo (cada 15 min, L a V 8-19) | Lee la carpeta Comprobantes → mes, saca el texto de cada comprobante bancario / OP / certificado, lo matchea contra el CxP y el lote, renombra **"Comprobante de Pago - Proveedor - FC Nro X"**, crea subcarpeta por proveedor solo si hay retención, marca "Pagado" en el CxP y deja un borrador del **Aviso de Pago**. | **Todo menos el mail:** lectura, match contra la OP o el lote ejecutado, renombrado, subcarpeta con retención, adjunto a la OP, factura pagada **solo si hay coincidencia** (si no, queda en la Bandeja y no se renombra), y el **texto del aviso** en "Mails a enviar". | Crear el borrador / enviar el aviso | 🔧 | Dejar un comprobante de prueba en Comprobantes → mes y correr "Sincronizar ahora". Probado: 2 vinculados con su OP (uno con retención, en subcarpeta), 1 sin vincular en la Bandeja, 2 avisos en "Mails a enviar". |
| 3 | **Retenciones para Sole (1 y 16)** | 🟢 activo (días 1 y 16, 10 hs) | Junta de la quincena cada certificado de retención, su OP y el comprobante de pago, suma las facturas del proveedor y deja un borrador para Sole con todo adjunto. Tiene una rama manual "Controlar mes en curso" que revisa montos (RG 830, régimen 94) y numeración de certificados. | Genera el **Excel quincenal** de retenciones, deja los PDF (comprobante, factura, OP y certificado) en `C:\Users\rocio\Downloads\RETENCIONES\<año-mes-quincena>\` y prepara el mail. El control de montos y numeración queda como pantalla. | Dejar el borrador con los adjuntos | 🔧 | Se arma sola los días 1 y 16 (o al abrir ContaFlow si la PC estaba apagada). Probado: Excel + 16 PDF copiados a `C:\Users\rocio\Downloads\RETENCIONES\<quincena>\` y mail en "Mails a enviar". Falta cargar el destinatario de Sole en Configuración (n8n lo dejaba sin destinatario). El control de montos RG 830 / numeración de certificados **no** se migró. |
| 4 | **Solicitud de Facturación - Honorarios (mensual)** | 🟢 activo (25 al 31, 10 hs; una vez por mes; **en borrador**) | Arma un mail por persona con honorarios y por proveedor de alquiler, con el link a su carpeta de Drive y el instructivo adjunto. | La **lista de a quién** se le pide (según acuerdos y honorarios vigentes; sin Casamiquela Sheila desde diciembre 2026) y el **texto** de cada mail. | Dejar el borrador (sigue en borrador hasta que Ro decida) | 🔧 | Se arma sola del 25 al 31, una vez por mes y por persona (7 mails de prueba con el texto de Ro y el link de la carpeta de cada uno). La lista inicial sale de los nombres del flujo de n8n y **hay que confirmarla** (Fritzler ⇄ "Micro House"). Falta cargar la ruta del instructivo (`mail_instructivo_ruta`) y una pantalla para editar la lista por proveedor. |
| 5 | **Reclamo de facturas de honorarios (base)** | ⚪ inactivo (días 3 y 8, 10 hs) | Revisa la carpeta de cada persona: si no subió nada desde el 25, deja un recordatorio en borrador. | Detecta los honorarios del mes sin factura **y** los proveedores sin CBU, y prepara el reclamo de cada uno. | Enviar / dejar el borrador | 🔧 (parcial) | Honorarios sin factura del mes anterior: se arma sola los días 3 y 8 (hasta el 10 si la PC estaba apagada). **Falta** el reclamo de proveedores sin CBU y de pagos/acuerdos sin factura: no hay texto definido por Ro. |
| 6 | **Facturación colaboradores (mails de Sofi) → borrador** | 🟢 activo (mail nuevo de Sofi, cada 5 min) | Lee el mail de Sofi ("las pongo en contacto con X, quien…, por un monto de $…"), busca al colaborador en el maestro, si es nuevo lo agrega con su cuenta y **crea su carpeta de Drive**, y deja en borrador la respuesta con el detalle de la factura, los datos de facturación, el instructivo y la factura de ejemplo (con copia a Sofi y a Mari). | El alta del proveedor en el maestro, la **carpeta en el Drive**, el detalle de la factura a pedir y la **respuesta** completa. ContaFlow recibe el texto del mail (pantalla "Colaborador presentado por Sofi" o `POST /api/colaboradores/desde-mail`). | Dejar la respuesta en borrador (sigue en borrador) | ⬜ (ver nota A) | Pendiente: depende de la decisión sobre Gmail. |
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

* **Tipos:** aviso de pago · solicitud de factura · reclamo · retenciones a Sole · respuesta a colaborador.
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
5. Los flujos que hoy están en modo borrador (solicitud de factura y respuesta a colaborador) **siguen en borrador** hasta que Ro decida otra cosa: en ContaFlow el modo de cada tipo se elige en Configuración → Automatizaciones.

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

Orden recomendado: #1 (facturas de proveedores) → #2 (comprobantes de pago) → #3 (retenciones a Sole) → #4/#5 (honorarios) → #6 (Sofi) → #8/#9.
