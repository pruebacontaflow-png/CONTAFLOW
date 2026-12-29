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
   - **Ojo con n8n:** hoy hay un flujo de n8n en la PC de Ro que también procesa y renombra. Que no se pisen: o ContaFlow toma la tarea y n8n deja de renombrar, o n8n envía a `/api/ingesta/comprobantes` y ContaFlow carga. **Documentá las dos opciones en `docs/conexion-google-drive.md` y no apagues nada de n8n.** Lo decide Ro.
7. **Resumen diario:** después de cada corrida, un aviso en el dashboard: cuántas se cargaron, cuántas quedaron en la bandeja y por qué. Más un registro en una tabla de corridas, con fecha, archivos procesados y errores.
8. **Nota de crédito:** si una NC del proveedor menciona la factura que anula, se imputa sola. Si no, queda en la bandeja.

### 1.2 Comprobantes de pago desde el Drive
Ro sube los comprobantes de pago (y las OP y certificados de retención) a la carpeta **Comprobantes → mes** del Drive.
- Con la misma corrida de las 00:00, leé esos comprobantes (importe, fecha, CBU o proveedor, número de factura en el nombre si existe).
- Proponé el vínculo con la OP o el lote ejecutado correspondiente, y adjuntalo.
- **Nunca marques pagada una factura solo por el comprobante**: si no hay una OP o un lote que coincida, va a la bandeja.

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
1. Bloque 1 (alimentación). Es lo que necesitamos para enero.
2. Bloques 2, 3, 4 y 9.
3. Bloques 5 a 8.
4. Bloque 10 (multiempresa), al final, con plan y backup.

## Al terminar
- `docs/como-se-alimenta-contaflow.md`: una guía corta para Ro y Mari, sin jerga técnica:
  - qué entra solo y a qué hora;
  - qué se carga a mano;
  - qué se importa;
  - dónde ver qué quedó para revisar;
  - qué hacer si la PC estuvo apagada.
- Checklist con una sección "Etapa 11" y los controles de cuadre corridos.
- git push.
