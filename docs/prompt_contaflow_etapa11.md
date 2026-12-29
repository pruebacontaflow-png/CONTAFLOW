# Prompt para Claude Code — Etapa 11: reunión 29/12/2026 y ContaFlow alimentándose solo desde enero

## Contexto
Desde **enero de 2027** ContaFlow se usa como sistema todos los días. **No se vuelve a cargar nada en Excel.** El sistema se alimenta así:
- **Automático:** las facturas que los proveedores suben al Drive.
- **Manual:** cualquier comprobante desde su pantalla.
- **Importaciones puntuales:** extractos del banco y comprobantes de ARCA.

Fuente de los pedidos: `REUNION 29.12` (puntos 1 a 20).

Reglas de siempre:
- backup antes de tocar la base;
- cero datos inventados;
- todo con asiento y reverso;
- probar en pantalla con datos reales en modo claro y oscuro;
- commit + push por punto;
- checklist y estado actual actualizados.

---

## Bloque 1 — Cómo se alimenta ContaFlow (prioridad máxima, punto 6)

### 1.1 Facturas de proveedores desde el Drive, todos los días a las 00:00
Hoy existe `scripts/drive-sync.js` (cada 10 minutos, una sola carpeta, modelo `claude-sonnet-4-6`), pero **no está conectado**: no existe `datos/drive-token.json` y la clave de la API de Claude no es válida.

Cómo tiene que quedar:
1. **Carpetas:** los proveedores suben sus facturas a **su propia carpeta del Drive de la empresa** (cuenta info@itclickmedia.com). Configurá en `/configuracion-drive` la **carpeta raíz de proveedores**; el sync recorre **todas sus subcarpetas** (una por proveedor). Que la raíz y las subcarpetas sean configurables, sin hardcodear rutas.
2. **Horario:** corre **todos los días a las 00:00** (hora de Argentina), con un botón "Sincronizar ahora" en `/configuracion-drive`. Como hoy ContaFlow corre en la PC de Ro:
   - dejá una tarea del Programador de tareas de Windows (script `.ps1` + instrucciones en `docs/conexion-google-drive.md`);
   - si a las 00:00 la PC está apagada, la sincronización corre sola al prender la PC o al abrir ContaFlow, y procesa todo lo pendiente desde la última corrida;
   - cuando se publique en un hosting, pasa a ser una tarea programada del servidor.
3. **Qué archivos procesa:** PDF e imágenes (JPG/PNG) nuevos o modificados desde la última corrida. **Saltea los que empiezan con "CXP-"**, porque ya están cargados.
4. **Lectura:** se extraen CUIT del emisor, tipo, punto de venta, número, fecha, vencimiento, neto, IVA, percepciones, total, moneda, CAE y vencimiento del CAE, concepto y período.
   - Usá la API de Claude con un modelo vigente, configurable en `parametros` (no hardcodeado).
   - Validaciones:
     - el CUIT del receptor tiene que ser el de IT Click (30-71475972-4);
     - el emisor tiene que existir en el maestro, y si no, se propone darlo de alta;
     - si ya existe la misma CUIT + tipo + punto de venta + número, es un duplicado y no se carga.
5. **A dónde va:**
   - Si la confianza es alta y todo valida, la factura queda **cargada** con su asiento de compra (cuenta del proveedor), su PDF adjunto, en la cuenta corriente y como candidata del lote, en estado "cargada automáticamente, sin revisar".
   - Si algo no cierra (confianza baja, proveedor nuevo, sin cuenta contable, importes que no suman, receptor distinto, duplicado), va a la **Bandeja de revisión** con el motivo.
   - Nada se carga a medias.
6. **Al cargarse:** el archivo del Drive se **renombra con el prefijo "CXP-"**, como hace hoy el proceso de Ro. Así el proveedor sabe que su factura quedó cargada. Para eso hace falta permiso de escritura en el Drive; si no lo tiene, que lo explique.
   - **Decisión de Ro: ContaFlow hace todo.** El procesamiento y el renombrado los hace ContaFlow, no n8n (ver Bloque 1.6). n8n solo envía mails.
7. **Resumen diario:** después de cada corrida, un aviso en el dashboard: cuántas se cargaron, cuántas quedaron en la bandeja y por qué. Más un registro en una tabla de corridas, con fecha, archivos procesados y errores.
8. **Nota de crédito:** si una NC del proveedor menciona la factura que anula, se imputa sola. Si no, queda en la bandeja.

### 1.2 Comprobantes de pago desde el Drive
Ro sube los comprobantes de pago (y las OP y certificados de retención) a la carpeta **Comprobantes → mes** del Drive.
- Con la misma corrida de las 00:00, leé esos comprobantes (importe, fecha, CBU o proveedor, número de factura en el nombre si existe).
- Proponé el vínculo con la OP o el lote ejecutado correspondiente, y adjuntalo.
- **Nunca marques pagada una factura solo por el comprobante**: si no hay una OP o un lote que coincida, va a la bandeja.

### 1.6 ContaFlow reemplaza a n8n (decisión de Ro, 29/12/2026)
**Toda tarea que hoy está automatizada con n8n la tiene que hacer ContaFlow, salvo el envío de mails.**
- ContaFlow decide, calcula, carga, renombra, arma archivos y prepara el texto de cada mail.
- n8n solo envía, o deja el borrador en Gmail de rocio@itclickmedia.com.

**Primero, el inventario:**
- Relevá **en modo solo lectura** los flujos que tiene n8n en la PC de Ro: n8n corre en `localhost:5678`, con sus datos en `C:\Users\rocio\.n8n`, y hay una exportación en `Downloads\workflow_cxp\CxP_Marcar_Facturas_Pagadas.json`.
- **No modifiques, desactives ni borres nada de n8n.** Ro lo apaga cuando ContaFlow esté probado.
- Armá `docs/n8n-a-contaflow.md` con una fila por flujo: qué hace, qué parte pasa a ContaFlow, qué queda en n8n (solo el mail), estado (⬜ / 🔧 / ✅) y cómo probarlo.

**Lo que ya sabemos que hay en n8n y cómo tiene que quedar:**

| Tarea de n8n hoy | Qué hace ContaFlow | Qué queda en n8n |
|---|---|---|
| **Comprobantes de pago** (Ro los sube sin renombrar a Drive → Comprobantes → carpeta del mes) | Los lee en la corrida diaria y los matchea contra el lote u OP. Los renombra **"Comprobante de Pago - Proveedor - FC Nro X"** en la misma carpeta, y crea una subcarpeta por proveedor **solo cuando hay retención** (con la OP y el certificado). Adjunta el comprobante a la OP y la factura queda pagada **solo si hay coincidencia con una OP o un lote**. Los que no coinciden no se renombran y van a la bandeja. Prepara el **aviso de pago**. | Enviar el aviso de pago (o dejarlo en borrador) |
| **Lote de pagos** desde lo vencido y no pagado | El lote de ContaFlow con las reglas de Ro: ordenado por empresa y, dentro de cada una, por mes de más viejo a más nuevo; una línea por proveedor **y por proyecto** con el total que sale por banco; las facturas a **Libero Contenidos** con el comentario "SE PAGA DESDE EL BCO LBO"; **nunca** lo facturado a **CROSSLATAM LLC**; desde el lote posterior a diciembre 2026, sin **Casamiquela Sheila** ni **Ali Néstor Andrés**. Exportación opcional a la solapa del Google Sheet donde hoy se revisan los lotes (coma decimal, punto de miles), para la transición. | Nada |
| **Solicitud de Factura mensual** (del 25 al 27 de cada mes, honorarios) | Arma la lista de a quién pedir factura del mes según los acuerdos y honorarios vigentes (sin Shei desde diciembre 2026) y el texto de cada mail. | Enviar o dejar en borrador (hoy en modo borrador) |
| **Reclamo de facturas y de datos bancarios** a proveedores | Detecta los pagos o acuerdos del mes sin factura y los proveedores sin CBU, y prepara el reclamo. | Enviar el mail |
| **Retenciones para Sole** (las dos fechas quincenales) | Genera el Excel quincenal de retenciones y deja en `C:\Users\rocio\Downloads\RETENCIONES` los PDF (comprobantes de pago, facturas y comprobantes de retención) listos para adjuntar. Prepara el mail. | Dejar el borrador del mail con los adjuntos |
| **Colaborador presentado por Sofi (Time Out)** | Si es un proveedor nuevo, lo da de alta en el maestro y **crea su carpeta en el Drive** de la empresa para que suba sus facturas. Prepara la respuesta. | Dejar la respuesta en borrador |
| **Carga de documentos al Drive** | La corrida diaria del bloque 1.1 lee las facturas de las carpetas de proveedores, las carga y las renombra "CXP-". | Nada |
| **Budget Time Out (editorial y comercial) y comisiones** | El real de cada rubro del budget y de las comisiones sale de ContaFlow (Presupuesto en formato budget de Time Out, punto 17, y comisiones con la regla del 4% de lo cobrado). Si el Google Sheet del budget tiene que seguir actualizado, ContaFlow escribe las columnas "Real" respetando su formato. | Nada |
| **Gastos Snack Play / Urban Play para Mari** | Es de Zeppelin, no de IT Click. Queda en n8n hasta que Zeppelin exista como empresa en ContaFlow (Bloque 10). Anotalo. | Todo, por ahora |
| Cualquier otro flujo que aparezca en el inventario | Aplicá la misma regla: ContaFlow hace la tarea y n8n solo el mail. | Solo el mail |

**Cómo se conectan los mails:**
1. ContaFlow tiene una **bandeja de "Mails a enviar"** (tabla y pantalla) con:
   - tipo (aviso de pago, solicitud de factura, reclamo, retenciones a Sole, respuesta a colaborador);
   - destinatario (sale del email del maestro de proveedores);
   - asunto y cuerpo;
   - adjuntos (rutas);
   - modo (borrador o envío);
   - estado (pendiente / borrador creado / enviado / error).
2. Los textos replican **exactamente** el formato de los mails que Ro ya mandó: mismas negritas, subrayados y resaltados, y la firma "Rocio Spina / Asistente de Administración" (nunca la firma de Time Out). Por ejemplo, el aviso de pago:
   - Asunto: "Aviso de Pago"
   - Cuerpo: "Hola, buenos días." (o "buenas tardes") / "Informamos que en el día de la fecha hemos realizado el pago de la(s) FC Nro X (y Y)." / "Adjuntamos comprobante bancario." (agregar "y retención" si corresponde) / "Cualquier duda o inquietud, a disposición" / "Saludos,"
   - Sin importes, ni números de OP ni de retención.
3. **n8n solo lee esa bandeja** por la API de ContaFlow (`GET /api/mails/pendientes` y `POST /api/mails/{id}/estado`, con API key en `.env.local`), crea el borrador o envía desde rocio@itclickmedia.com y marca el estado.
   - Dejá documentado en `docs/n8n-a-contaflow.md` cómo configurar ese único flujo de n8n.
   - **No lo crees ni lo actives vos:** lo arma Ro con Claude.
   - Los flujos que hoy están en modo borrador (solicitud de factura y respuesta a colaborador) siguen en borrador hasta que Ro decida.
4. **Mientras dure la transición,** cada tarea nueva de ContaFlow arranca con un **interruptor apagado** en Configuración. Ro lo prende cuando apague el flujo equivalente de n8n, así nunca corren los dos a la vez (renombrados dobles, mails duplicados).

### 1.3 Carga manual
Todo se puede cargar a mano desde su pantalla, sin depender del Drive:
- factura recibida, con PDF opcional;
- factura emitida;
- NC y ND;
- OP;
- recibo;
- rendición;
- movimiento de caja;
- DDJJ.

Revisá que cada alta manual genere lo mismo que la automática (asiento, cuenta corriente, Cash Flow, etc.).

### 1.4 Importaciones que siguen siendo archivo
- **Extracto bancario:** se importa el Excel del Credicoop, mensual o semanal, como hoy, y se concilia.
- **ARCA:** Mis Comprobantes recibidos y emitidos, para el cruce mensual.

### 1.5 Requisitos de Ro
Dejá en `/configuracion-drive` un panel "Estado de la conexión" en verde o rojo para:
- la conexión con el Drive de info@itclickmedia.com;
- la clave de la API de Claude (hoy inválida: Ro tiene que cargar una nueva en `.env.local`; **nunca la pidas por chat ni la escribas en archivos versionados**);
- la tarea programada de las 00:00;
- la carpeta raíz de proveedores configurada.

---

## Bloque 2 — Facturación y cobranzas (puntos 1 y 3)
1. **Facturas emitidas:**
   - filtro por **período** (mes/año, y desde/hasta);
   - la **fecha de vencimiento** se toma del vencimiento que figura en la factura, en el PDF o en el dato de ARCA. Solo si la factura no lo tiene, se calcula con el plazo del acuerdo o del cliente, y se marca "calculado".
   - Corregí las ya cargadas donde el dato exista.
2. **Días de vencida:** en **facturas recibidas** y en **cuentas por cobrar**, un filtro por días de vencida igual al del dashboard (al día, 1-30, 31-60, 61-90, más de 90) y la columna "días de vencida".

## Bloque 3 — Dashboard (puntos 2 y 4)
1. Sacar del dashboard **"Flujo neto operativo"** y **"Flujo operativo contable"**.
2. **Próximos vencimientos:** un desplegable para elegir el horizonte (7, 15, 30, 60 o 90 días). La lista y los totales se actualizan según lo elegido.

## Bloque 4 — Navegación (punto 5)
En Extractos bancarios, y en general en las pantallas de detalle, un acceso **"Inicio"** arriba, y si corresponde "Volver a extractos". Así no hay que ir hacia atrás varias veces. Usá un breadcrumb común en todo el sistema.

## Bloque 5 — Centros de costo (punto 7)
- Maestro de **centros de costo** (alta, baja y modificación), cargado inicialmente con los que ya existen en las facturas (campo `centro_costo`), sin inventar.
- Asociar un centro de costo por defecto a cada proveedor. Al cargar su factura (manual o automática) se completa solo y se puede cambiar.
- Reportes y filtros por centro de costo en facturas recibidas, P&L y Presupuesto.

## Bloque 6 — Contabilidad (puntos 8 y 9)
1. **Retenciones sufridas:** filtro por fecha o período (desde/hasta y mes) y totales del filtro.
2. **Asientos contables:** filtros en los títulos de cada columna, **como en Excel**: lista de valores con buscador, rango de fechas e importes, varias columnas a la vez, y un botón "Quitar filtros". Hacé un componente de tabla reutilizable y aplicalo también en las otras grillas grandes.

## Bloque 7 — Comercial (puntos 10 a 15)
1. **Dashboard comercial (punto 10):** ver por cliente lo **proyectado** (acuerdos y presupuesto) contra lo **real** (facturado y cobrado), y los **gastos comerciales**, con filtro por período y detalle al hacer clic.
2. **Clientes comerciales (punto 11):** una pantalla o solapa con los clientes y su información comercial: acuerdos, comercial asignado, facturación, cobranza, saldo y proyectado contra real.
3. **Top comisiones (punto 12):** se puede desplegar para ver lo **cobrado mes a mes** por cada comercial.
4. **Sacar el cartel "Comisiones vendedores" (punto 13):** ya está unificado en "Top vendedores".
5. **Acuerdos comerciales (punto 14):** se descargan **solo en PDF**, con el diseño propio. Sacar la descarga en Word.
6. **Comisiones (punto 15):** filtros en los títulos y por período, mes a mes.

## Bloque 8 — Administración (puntos 16 y 17)
1. **Vencimientos:**
   - nueva columna **"Concepto"** entre "Descripción" y "Tipo", con los valores Proveedor / Impuesto / Seguro / Servicio / Otro, filtrable;
   - si es un proveedor, el clic lleva a su **cuenta corriente**;
   - lo mismo en la vista **calendario**.
2. **Presupuesto:** siempre en formato **budget de Time Out** (los rubros y la estructura de la planilla del budget), no por cuenta contable, y con **filtro por proyecto**.

## Bloque 9 — Cash Flow (puntos 18 y 19)
1. **La proyección es 100% la de Mari** (el Excel que carga ella).
   - La columna **Real** de un mes aparece **recién cuando el mes terminó**, desde los primeros días del mes siguiente, con lo que efectivamente pasó en ese mes (salido del sistema: banco + cajas, como ya cuadra).
   - Mientras el mes está en curso, se ve solo la proyección.
   - Si no hay Excel de Mari para un año, se muestra la proyección del sistema con un aviso "Sin proyección cargada".
   - Revisá que con el Excel de Mari los números coincidan al peso con su planilla. Si no coinciden, explicá por qué.
2. **Clic en cada fila** muestra el detalle: los comprobantes del real, y en la proyección las líneas del Excel que la forman.

## Bloque 10 — Multiempresa (punto 20)
Arriba de "Inicio", un **selector de empresa** para trabajar con más de una empresa con el mismo sistema.
- Base: cada empresa con sus propios datos separados (empresa_id en todas las tablas, o una base por empresa; elegí la opción más segura y explicala en `docs/multiempresa.md`).
- Usuarios con acceso a una o varias empresas.
- PDFs y asientos con los datos de la empresa elegida.
- **IT Click Video S.A. queda como la empresa 1 con todos los datos actuales, sin perder nada.**
- Antes de migrar: backup y plan escrito. Probá creando una empresa de prueba vacía, verificá que no vea datos de IT Click y borrala al terminar.

---

## Orden sugerido
1. Bloque 1 (alimentación y reemplazo de n8n, incluido el 1.6). Es lo que necesitamos para enero.
2. Bloques 2, 3, 4 y 9.
3. Bloques 5 a 8.
4. Bloque 10 (multiempresa), al final, con plan y backup.

## Al terminar
- `docs/n8n-a-contaflow.md` con cada flujo y su estado.
- `docs/como-se-alimenta-contaflow.md`: una guía corta para Ro y Mari, sin jerga técnica:
  - qué entra solo y a qué hora;
  - qué se carga a mano;
  - qué se importa;
  - dónde ver qué quedó para revisar;
  - qué hacer si la PC estuvo apagada.
- Checklist con una sección "Etapa 11" y los controles de cuadre corridos.
- git push.
