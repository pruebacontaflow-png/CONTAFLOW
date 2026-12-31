# Estado actual de ContaFlow
*Actualizado: 2026-12-11 — corrección tras la revisión crítica del 09/12 (Puntos 0–6). Criterio: ✅ solo lo probado en pantalla; ver `docs/checklist-20-12.md`.*

---

## Etapa 11 — reunión del 29/12/2026, bloques 2 a 10 y cierre (29–30/12/2026)

Ver `docs/checklist-20-12.md` ítem 29 (puntos 1 a 20 de la reunión, con el estado de cada uno y cómo probarlo) y `docs/multiempresa.md`. Resumen de lo que cambió en el sistema:

- **Facturación y cobranzas:** vencimiento de las emitidas tomado del PDF (271) o calculado y marcado (96); filtros por período y por días de vencida (al día, 1-30, 31-60, 61-90, +90) con la columna "Días de vencida" en recibidas y cuentas por cobrar.
- **Dashboard y navegación:** sin "Flujo neto operativo" ni "Flujo operativo contable"; próximos vencimientos a 7/15/30/60/90 días; migas de pan comunes y "Volver a…" en las pantallas de detalle; nueve pantallas recuperaron el menú lateral.
- **Centros de costo:** maestro (45 cargados de las facturas), centro por defecto del proveedor, filtros en facturas recibidas, P&L y Presupuesto. **30/12:** Viáticos, Lucas Jinkis y Barreda unificados (alias + registro de cambios); 163 facturas sin centro asignadas por historial del proveedor y 452 marcadas «A revisar» (filtro en la pantalla A revisar).
- **Contabilidad:** componente `TablaFiltrable` (filtros tipo Excel en cada título) en asientos, facturas recibidas y emitidas, retenciones y comisiones; retenciones sufridas con período.
- **Comercial:** clientes comerciales, proyectado contra real por cliente, top vendedores con cobrado mes a mes, acuerdos solo en PDF y comisiones con filtros y período. **30/12:** los acuerdos pueden ser por importe total (Miniguías 2025 y 2026, finalizados); el Real de un mes que no terminó figura «—».
- **Proveedores:** el banco se completa con los 3 primeros dígitos del CBU según la tabla del BCRA (`src/lib/bancos-bcra.ts`); 163 proveedores con banco; CBU de Cubic Post, Villarreal y Dalceggio actualizados.
- **Multiempresa (punto 20):** selector de empresa arriba de «Inicio» y pantalla **Sistema → Empresas** (solo admin). Una base y una carpeta de archivos por empresa; IT Click (empresa 1) conserva su base y todos sus datos sin cambios. Cada empresa tiene separados facturas, proveedores, bancos, asientos, PDF, Drive y configuración; los usuarios son uno solo para todo el sistema y se les asignan empresas. Probado con una empresa vacía (no ve nada de IT Click y viceversa). Límites: n8n sigue atendiendo solo a IT Click; las claves de Claude y de la app de Google son de toda la instalación; backups juntos (ver `docs/multiempresa.md` §8).
- **Administración:** vencimientos con columna "Concepto" (enlace a la cuenta corriente del proveedor); Presupuesto siempre en formato budget de Time Out con filtro por proyecto.
- **Cash Flow:** proyección del Excel de Mari; el Real de un mes aparece cuando el mes terminó; detalle al hacer clic en cada importe. **30/12:** el cargador también lee la planilla de «Proyección Económica» por cliente (sin saldos de caja); la de 2027 de Mari está cargada y alimenta Dashboard comercial y Clientes comerciales (`docs/cashflow-proyeccion-2027.md`, diferencia $ 0,00).
- **Cheques recibidos (cierre 1):** un cobro puede hacerse con cheque de terceros (queda en cartera, cuenta 11121 Valores a Depositar) y con retenciones certificadas (11408 Ganancias / 11409 IIBB). Al cargar el extracto, el sistema propone registrar el depósito (cartera → banco). Primer uso real: recibo RC-2026-000108 (FC 356 de MDA, 29/12/2026).
- **Base:** columnas nuevas en `vencimientos_fiscales` (concepto, proveedor_id), `facturas_emitidas` (vencimiento_origen), `proveedores` (centro_costo_defecto), tabla `centros_costo`, y `cheques` (tipo, recibo_id, cliente_id, fecha_recepcion, fecha_deposito, linea_extracto_id, asiento_deposito_id); parámetro `cuenta_valores_a_depositar` = 11121. Todo incremental y repetible (migraciones en `src/lib/db.ts`).

Pendiente de la etapa 11 (ver las decisiones en `docs/decisiones-pendientes.md`, secciones 17 y 18): reconectar el Drive con permiso de escritura y cargar una clave de Claude válida; cargar del paquete del 29/12 las 23 facturas recibidas nuevas, la NC de Ali Néstor, los pagos de impuestos del 29/12 y los lotes de enero; que Ro defina el centro de las 452 facturas «A revisar»; confirmar con Mari si «VB» y «MatchMedia» de su planilla son VISIT BUE y MACHMEDIA. Resueltos el 30/12: proyección 2027 de Mari, centros de costo, acuerdos Miniguías y banco de cada proveedor.

## Drive: una sola carpeta madre (31/12/2026)

Ver `docs/checklist-20-12.md` («Drive: carpeta madre y detección del año») y `docs/conexion-google-drive.md` sección 4. En Configuración se conecta **una sola carpeta madre por empresa**; ContaFlow detecta solo la carpeta del año (en enero también la del año anterior; si falta avisa en el Inicio y sigue con la anterior) y reconoce cada subcarpeta por su nombre (facturas, pagos, ventas, impuestos, legal), con corrección a mano por año. Ventas se vincula solo por número de factura; impuestos y legal esperan confirmación en Bandeja → Documentos del Drive. Solo se procesan archivos nuevos o modificados. Código: `src/lib/drive-madre.ts`, `src/lib/drive-documentos.ts`; prueba: `scripts/etapa11/test-carpeta-madre.mjs`.

## Etapa 11 (29/12/2026) — ContaFlow se alimenta solo desde el Drive

Ver `docs/checklist-20-12.md` ítem 28, `docs/n8n-a-contaflow.md` y `docs/como-se-alimenta-contaflow.md`. Corrida diaria 00:00 (facturas y comprobantes), Bandeja de revisión, "Mails a enviar" para n8n, reglas del lote de Ro. Todo arranca apagado; falta reconectar Drive con escritura y la clave de Claude.

## Etapa 10 (23/12/2026) — paquete IT CLICK 2024-2026 cargado y controlado

Ver `docs/control-paquete-2024-2026.md` (tabla paquete vs ContaFlow para cada control) y `docs/checklist-20-12.md` ítem 25. Los 6 saldos de control del paquete coinciden al centavo; los controles de cuadre en rojo quedan explicados uno por uno (proveedores sin cuenta contable, apertura de clientes 2023 por $ 9.300.000, 162 OP sin línea de extracto, diferencias de importe puntuales y datos que faltan: extracto de diciembre 2026, PDFs 2024-2025).


## Corrección del 11/12/2026 (revisión crítica)

| Punto | Descripción | Estado | Resultado |
|-------|-------------|--------|-----------|
| 0 | Backup de `contaflow.db` antes de tocar nada | ✅ Hecho | `backups/contaflow-2026-12-09_16-32.db` (integridad OK); antes de la prueba de lotes: `backups/contaflow-pre-test-lotes-2026-12-11-23-20.db` |
| 1 | Asientos de compra por la cuenta del proveedor (nunca una cuenta por defecto) | ✅ Probado en pantalla | Se borraron los 800 asientos a 42209 y se regeneraron 446 con la cuenta de cada proveedor. Las 355 facturas de los 58 proveedores sin cuenta quedan **pendientes de imputar**. /proveedores tiene el filtro "Sin cuenta contable"; al asignar la cuenta se regenera el asiento y al quitarla se borra (script `regenerar-asientos-fr.mjs`; lógica en `regenerarAsientosProveedor`). |
| 2 | Asientos de cobro de las 134 facturas emitidas | ✅ Hecho (por script y control) | 134 asientos Debe banco (11154) / Haber 11301 con `fecha_cobro`. 11301 queda en $0,06 (redondeo) = 0 facturas pendientes de cobro. **Pendiente:** extractos. Hay 1 sola línea conciliada sin OP ni cobro (Suscripción Periódico Acción, $4.690, con la cuenta 433 asignada a mano) y la tabla de reglas está vacía, así que no se generó asiento de conciliación bancaria; para comisiones, impuesto a los débitos y créditos y SIRCREB hay que cargar las reglas. |
| 3 | Permisos de lotes y circuito completo | ✅ Probado en pantalla | Columna `permisos` creada al abrir la app. Circuito armar → enviar → aprobar sacando una factura → ejecutar → OPs → legajo → archivo banco probado con admin y con un contador con y sin permiso. Se corrigieron 6 fallas (ver checklist). Datos de prueba eliminados. |
| 4 | Scripts sueltos | ✅ Hecho | `check-movements`, `check-params`, `fix-params` y `setup-params-asientos` se subieron como diagnóstico. |
| 5 | Controles de cuadre nuevos | ✅ Hecho / 🔴 12 rojos | Se agregaron 3 controles (cuenta por defecto, saldo 21101, saldo 11301) en `scripts/run-controles.mjs` y en la pantalla de controles. 4 ✅ / 12 🔴, cada rojo explicado en el checklist. |
| 6 | Documentación y push | ✅ Hecho | Checklist reescrito con el criterio "solo lo probado en pantalla": 3 ítems ✅ probados hoy, 1 ⚠️ parcial y el resto "sin probar en pantalla". |

### Lo que hoy está en rojo y por qué (resumen)
- **355 facturas sin asiento** y **saldo de 21101 desfasado**: faltan cuentas contables en 58 proveedores; además hay un desfasaje de $54.561.194,98 en la carga histórica (OPs sin facturas, facturas en varias OPs, NC) para revisar con la contadora.
- **41100 Ventas**: las 134 ventas históricas van a una sola cuenta de ingresos; falta definir el criterio de imputación.
- **Banco, cajas, OPs sin conciliar, facturas pagadas sin OP, ARCA, vencidas**: datos de la carga histórica o extractos faltantes (enero–junio 2026); no son errores de código. Detalle en el checklist.

---

---

## Tabla de puntos — sprint 20/12 (revisión diciembre)

| Punto | Descripción | Estado | Cómo probarlo |
|-------|-------------|--------|---------------|
| 1 | Correcciones pendientes (estado "pagada", PDF OP con datos impositivos, Fondo fijo) | ✅ Hecho | Ver checklist-20-12.md ítems 6–8 |
| 2 | Lote de pagos completo (candidatos, NC, una línea por proveedor, circuito aprobación, ejecutar OPs, archivo banco) | ✅ Hecho | /lote-pagos |
| 3 | Tesorería: nueva estructura bancos, extractos filtro por mes, conciliación con asiento, docs/conexion-banco.md | ✅ Hecho | /bancos, /extractos |
| 4 | Dashboard con links a origen, aging CxC/CxP, botón "Agregar al lote" | ✅ Hecho | /dashboard |
| 5 | Proveedores: maestro rediseñado, NC imputa factura, estado rechazada | ✅ Hecho | /proveedores |
| 6 | Contabilidad: periodo_contable, Sumas y saldos, Excel retenciones, backup diario doc | ✅ Hecho | /asientos → Retenciones, Sumas y Saldos |
| 7 | Facturación: recibos de cobro + asiento, tipo de cambio, alerta legales por plazo | ✅ Hecho | /recibos, /tipo-cambio |

## Sprint revisión — 8 puntos de feedback (09/12/2026)

| Punto | Descripción | Estado | Resultado |
|-------|-------------|--------|-----------|
| R1 | Prueba real del circuito lote → OPs | ✅ Hecho | Verificado en DB |
| R2 | Generar asientos para todos los movimientos existentes | ⚠️ Corregido el 11/12 | Los 800 asientos de compra a 42209 eran incorrectos. Hoy: 1.279 asientos (446 compras por cuenta del proveedor, 134 ventas, 134 cobros, 565 pagos); 355 FR pendientes de imputar |
| R3 | Permisos armar_lotes / aprobar_lotes en /usuarios | ✅ Corregido y probado el 11/12 | Admin = todos; el contador es solo lectura **hasta que se le asignen permisos** (antes no se podían asignar a nadie) |
| R4 | Legajo PDF del lote (carátula + OPs + retenciones) | ✅ Hecho | /api/lotes-pagos/[id]/legajo → PDF unificado con pdf-lib |
| R5 | Tarjeta corporativa (modo manual) | ✅ Hecho | /tarjetas → gastos por tarjeta, match con factura, sin_comprobante flag |
| R6 | Reporte ARCA vs contabilidad (158 comprobantes) | ✅ Hecho | /conciliacion → "Reporte CAE (Excel)" → 5 hojas; 134 FE con CAE, 801 FR (12 sin CAE) |
| R7 | Script backup diario probado + instrucciones Windows Task Scheduler | ✅ Hecho | scripts/backup-contaflow.ps1, DB 2.3 MB, integridad OK. Ver docs/backup-diario.md |
| R8 | Controles de cuadre corridos y documentados | ✅ Actualizado el 11/12 | 4 OK / 12 rojos explicados en checklist-20-12.md. Asientos: 1279 balanceados |

---

---

## Stack

| Aspecto | Detalle |
|---|---|
| Framework | Next.js 14 App Router, TypeScript |
| DB | SQLite vía `@libsql/client` (async, sin binarios nativos) |
| Path a DB | `{cwd}/contaflow.db`; Windows: `file:/${path.replace(/\\/g, '/')}` |
| Auth | next-auth v4 · CredentialsProvider · JWT · bcryptjs · 8 h de sesión |
| UI | Tailwind CSS + Radix UI; sin shadcn CLI |
| Libs | recharts, xlsx, papaparse, lucide-react, uuid, date-fns, multer (declarado pero no activo) |
| Paleta | Azul `#185fa5` · Verde `#0F6E56` · Rojo `#993C1D` · Ámbar `#854F0B` |
| Formato | `Intl.NumberFormat('es-AR')` · fechas `dd/mm/aaaa` |
| PDFs | Guardados en `{cwd}/facturas-pdf/` |

---

## Base de datos — tablas existentes

| Tabla | Descripción | Estado |
|---|---|---|
| `proveedores` | CUIT (UNIQUE), razon_social, categoria, email, telefono, condicion_iva, activo | ✅ |
| `clientes` | CUIT (UNIQUE), razon_social, categoria, email, condicion_iva, activo | ✅ |
| `facturas_recibidas` | Comprobantes de compras + todos los campos de Fase 1 (neto_gravado, percep_iva, percep_iibb, hash_pdf, drive_*) y Fase 2 (fecha_pago, numero_op, comprobante_pago_path, certificado_retencion_path) | ✅ |
| `facturas_emitidas` | Comprobantes de ventas + mismos campos ampliados que recibidas (sin fecha_pago) | ✅ |
| `cuentas_bancarias` | banco, tipo, moneda, saldo_actual (saldo manual) | ✅ |
| `movimientos_bancarios` | Movimientos manuales de saldo | ✅ |
| `movimientos` | Genérico (cashflow) | ✅ |
| `vencimientos_fiscales` | Vencimientos con fecha y estado | ✅ |
| `usuarios` | username (UNIQUE), password_hash, rol, proveedor_id, activo | ✅ |
| `retenciones_config` | tipo (ganancias_sicore/iibb_agip/iibb_arba), descripcion, codigo_regimen, alicuota, minimo_no_imponible, acumula_mensual — **seed de ejemplo, revisar con contadora** | ✅ |
| `ordenes_pago` | proveedor_id, fecha, numero, importe_bruto, total_retenciones, importe_neto, cuenta_bancaria_id, estado, comprobante_path | ✅ |
| `ordenes_pago_items` | Relación OP ↔ facturas con importe | ✅ |
| `retenciones_aplicadas` | Por OP: tipo, descripcion, base_calculo, alicuota, importe, certificado_numero | ✅ |
| `plan_cuentas` | 33 cuentas sembradas (FACPCE base): tipo, codigo (UNIQUE), nombre, parent_id, imputable, activo | ✅ |
| `periodos_contables` | UNIQUE(anio, mes), cerrado, fecha_cierre, cerrado_por | ✅ |
| `asientos` | fecha, descripcion, tipo (manual/auto), referencia_id, referencia_tipo, anio, mes, estado | ✅ |
| `asientos_lineas` | asiento_id, cuenta_id, descripcion, debe, haber | ✅ |
| `facturas_iva_detalle` | factura_id, tabla (recibidas/emitidas), alicuota, base_imponible, importe | ✅ |
| `parametros` | Mappings cuenta↔código: iva_credito, proveedores, banco_default, retenciones_pagar, iva_debito, creditos_clientes, y las cuentas "por defecto" gastos_default (42209) y ventas_default (41100). **`gastos_default` ya no se usa en asientos**; el control de cuadre avisa si alguna línea usa una cuenta por defecto | ✅ |
| `extractos_bancarios` | cuenta_bancaria_id, fecha_desde/hasta, saldo_inicial/final, total_debitos/creditos, nombre_archivo | ✅ |
| `extractos_lineas` | extracto_id, fecha, descripcion, debito, credito, saldo, categoria, cuenta_contable_id, conciliado, referencia_tipo/id | ✅ |
| `reglas_clasificacion` | nombre, patron, tipo_match (contiene/empieza/termina/exacto), categoria, cuenta_contable_id, prioridad, activo | ✅ |

---

## Rutas de API

| Ruta | Métodos | Fase |
|---|---|---|
| `/api/auth/[...nextauth]` | GET/POST | base |
| `/api/dashboard` | GET | base |
| `/api/proveedores` | GET/POST | base |
| `/api/proveedores/[id]` | GET/PUT/DELETE | base |
| `/api/clientes` | GET/POST | base |
| `/api/clientes/[id]` | GET/PUT/DELETE | base |
| `/api/facturas-recibidas` | GET/POST | base |
| `/api/facturas-recibidas/[id]` | GET/PUT/DELETE | base |
| `/api/facturas-recibidas/[id]/revisar` | PUT | base |
| `/api/facturas-recibidas/[id]/pdf` | GET | base |
| `/api/facturas-emitidas` | GET/POST | base |
| `/api/facturas-emitidas/[id]` | GET/PUT/DELETE | base |
| `/api/facturas-emitidas/[id]/pdf` | GET | base |
| `/api/bancos` | GET/POST | base |
| `/api/bancos/[id]` | GET/PUT/DELETE | base |
| `/api/vencimientos` | GET/POST | base |
| `/api/vencimientos/[id]` | GET/PUT/DELETE | base |
| `/api/cashflow` | GET | proyección de facturas y vencimientos; ahora con `desde`, `hasta`, `moneda` y `tc` |
| `/api/cashflow/proyeccion`, `/comparacion`, `/plantilla` | GET, GET, POST | proyección del Excel, real bancario y carga con versión (22/12) |
| `/api/reportes` | GET (Excel) | base |
| `/api/importacion` | POST (CSV/Excel) | base |
| `/api/conciliacion` | GET/POST | base |
| `/api/usuarios` | POST | base |
| `/api/usuarios/[id]` | PUT | base |
| `/api/usuarios/proveedor` | GET | base |
| `/api/ingesta/comprobantes` | POST (multipart, x-api-key) | Fase 1 |
| `/api/pdfs/[filename]` | GET | Fase 1 |
| `/api/pdf/[...path]` | GET | Fase 1 |
| `/api/bandeja` | GET/POST | Fase 1 |
| `/api/bandeja/[id]` | GET/PUT | Fase 1 |
| `/api/portal/facturas` | GET/POST | Fase 2 |
| `/api/portal/facturas/[id]/descargar` | GET | Fase 2 |
| `/api/portal/proveedor` | GET | Fase 2 |
| `/api/portal/cuenta-corriente` | GET | Fase 2 |
| `/api/ordenes-pago` | GET/POST | Fase 3 |
| `/api/ordenes-pago/[id]` | GET/PUT/DELETE | Fase 3 |
| `/api/ordenes-pago/[id]/pagar` | POST | Fase 3 |
| `/api/retenciones-config` | GET/POST | Fase 3 |
| `/api/retenciones-config/[id]` | PUT/DELETE | Fase 3 |
| `/api/cuentas-corrientes` | GET | Fase 3 |
| `/api/libro-iva` | GET | Fase 4 |
| `/api/asientos` | GET/POST | Fase 4 |
| `/api/asientos/[id]` | GET/DELETE | Fase 4 |
| `/api/periodos` | GET/POST | Fase 4 |
| `/api/periodos/[id]` | GET/PUT | Fase 4 |
| `/api/plan-cuentas` | GET/POST | Fase 4 |
| `/api/plan-cuentas/[id]` | PUT/DELETE | Fase 4 |
| `/api/parametros` | GET/PUT | Fase 4 |
| `/api/extractos` | GET/POST (CSV/XLSX import) | Fase 5 |
| `/api/extractos/[id]` | GET/DELETE | Fase 5 |
| `/api/extractos/[id]/aplicar-reglas` | POST | Fase 5 |
| `/api/extractos/[id]/autoconcilar` | POST | Fase 5 |
| `/api/extractos/[id]/lineas/[lineaId]` | PUT | Fase 5 |
| `/api/reglas-clasificacion` | GET/POST | Fase 5 |
| `/api/reglas-clasificacion/[id]` | PUT/DELETE | Fase 5 |

---

## Páginas de UI

| Página | Ruta | Fase |
|---|---|---|
| Login | `/login` | base |
| Dashboard | `/dashboard` | base |
| Proveedores | `/proveedores` | base |
| Clientes | `/clientes` | base |
| Facturas Recibidas | `/facturas-recibidas` | base |
| Facturas Emitidas | `/facturas-emitidas` | base |
| Saldos Bancarios | `/bancos` | base |
| Vencimientos | `/vencimientos` | base |
| Cash Flow | `/cashflow` | Proyección contra real, carga de Excel, exportación XLS/XLSX (22/12) |
| Reportes (Excel) | `/reportes` | base |
| Importación CSV/Excel | `/importacion` | base |
| Conciliación ARCA | `/conciliacion` | base |
| Portal proveedor | `/portal-proveedor` | Fase 2 |
| Bandeja de revisión | `/bandeja` | Fase 1 |
| Órdenes de pago | `/ordenes-pago` | Fase 3 |
| Cuentas corrientes | `/cuentas-corrientes` | Fase 3 |
| Config. retenciones | `/retenciones-config` | Fase 3 |
| Libro IVA | `/libro-iva` | Fase 4 |
| Plan de cuentas | `/plan-cuentas` | Fase 4 |
| Asientos | `/asientos` | Fase 4 |
| Períodos contables | `/periodos` | Fase 4 |
| Extractos bancarios | `/extractos` | Fase 5 |
| Detalle de extracto | `/extractos/[id]` | Fase 5 |
| Reglas de clasificación | `/reglas-clasificacion` | Fase 5 |

---

## Sidebar — grupos y ítems

| Grupo | Ítems |
|---|---|
| General | Dashboard, Saldos Bancarios, Vencimientos, Cash Flow |
| Compras | Bandeja de revisión, Proveedores, Facturas Recibidas, Órdenes de pago, Cuentas Corrientes, Extractos bancarios, Conciliación ARCA |
| Ventas | Clientes, Facturas Emitidas |
| Contador | Libro IVA, Plan de cuentas, Asientos, Períodos, Reportes, Importación, Config. retenciones, Reglas de clasif. |

---

## Roles y permisos

| Aspecto | Estado |
|---|---|
| Roles existentes | `admin`, `contador`, `proveedor` |
| middleware.ts | ✅ Redirige por rol |
| Portal proveedor aislado | ✅ `proveedor_id` siempre del JWT, nunca de params |
| UI oculta acciones por rol | ✅ (admin ve botones de edición; contador no) |
| Permisos de lotes (`usuarios.permisos`, JSON) | ✅ `armar_lotes` y `aprobar_lotes`, asignables a admin/contador desde /usuarios; viajan en la sesión (cambios al volver a iniciar sesión). El admin tiene todos. Probado en pantalla el 11/12 |
| **Bloqueo a nivel de API** | ⚠️ Solo `admin` está validado en algunas rutas; `contador` puede mutar via API directa |
| Tabla de auditoría | ❌ No implementada |
| 2FA | ❌ No implementada |

---

## Lógica de negocio — estado detallado

### Retenciones (Fase 3)
- **Tabla `retenciones_config`**: ✅ tipos ganancias_sicore / iibb_agip / iibb_arba
- **Cálculo al crear OP**: ⚠️ aplica alícuota sobre `importe_bruto` total; **no descuenta IVA de la base**, no aplica MNI, no acumula por proveedor en el mes
- **Certificados de retención**: ⚠️ guarda `certificado_numero` en tabla pero no genera PDF ni permite export Excel por período

### Pagos (Fase 3)
- **Múltiples facturas por OP**: ✅ vía `ordenes_pago_items`
- **Pagos parciales / adelantos**: ❌ no implementado; cada ítem imputa el importe completo de la factura
- **Estado de facturas**: ✅ al pagar una OP se marcan las facturas incluidas como `pagada`

### Cuentas corrientes (Fase 3)
- **Vista básica**: ✅ `/cuentas-corrientes` muestra saldo por proveedor
- **Historia completa con saldo corrido**: ❌ sin movimiento a movimiento con saldo acumulado
- **Antigüedad de deuda**: ❌ no implementado

### Cierre de período (Fase 4)
- **Bloqueo de asientos**: ✅ `POST /api/asientos` verifica que el período no esté cerrado
- **Bloqueo de facturas/OPs/movimientos bancarios**: ❌ solo bloquea asientos; facturas y OPs se pueden cargar en períodos cerrados
- **Verificación de balance**: ✅ el cierre valida Σdebe = Σhaber del período (tolerancia $0.01)

### Asientos automáticos (Fase 4)
- **`lib/asientos-auto.ts`**: ✅ funciones `crearAsientoCompra`, `crearAsientoVenta`, `crearAsientoPago` definidas
- **Llamado desde flujos**: ❌ las funciones existen pero no se invocan desde las rutas de facturas/OPs; los asientos se cargan solo manualmente

### Libro IVA (Fase 4)
- **Compras y ventas**: ✅ filtro por año/mes, columnas por alícuota, totales, export Excel
- **Base: `facturas_recibidas`/`emitidas`**: ✅ usa los campos neto_gravado, percepcion_iva, percepcion_iibb

### Extractos bancarios (Fase 5)
- **Import CSV/XLSX**: ✅ detección automática de columnas por keywords
- **Auto-conciliación**: ✅ cruza con `ordenes_pago` (débitos) y `facturas_emitidas` (créditos) por monto ±$1 y fecha ±5 días
- **Reglas de clasificación**: ✅ prioridad DESC, primer match gana; se aplican en import y bajo demanda
- **Mapeo de columnas guardado por banco**: ❌ no implementado; se detecta dinámicamente cada vez
- **Detección de duplicados por hash/contenido**: ❌ no implementado; puede importar el mismo extracto dos veces

---

## Brechas identificadas (pendientes para Bloque A)

| # | Área | Brecha |
|---|---|---|
| A1 | Retenciones | Base = neto sin IVA; aplicar MNI; acumular por proveedor/mes; importar padrón ARBA/AGIP con fechas de vigencia |
| A2 | Certificados | Numeración correlativa; generación PDF; export Excel por período/impuesto |
| A3 | Pagos | Imputación parcial a múltiples facturas; anticipos a proveedores |
| A4 | CC | Historia completa con saldo corrido; antigüedad de deuda |
| A5 | Períodos | Bloqueo de facturas, OPs, cobros y movimientos bancarios en períodos cerrados |
| A6 | Asientos auto | Invocar `asientos-auto.ts` desde facturas recibidas, emitidas, OPs y cobros; exportar Libro Diario y Mayor |
| A7 | Extractos | Guardar mapeo de columnas por banco; hash/contenido para detectar duplicados al importar |
| A8 | Permisos API | Validar rol `contador` como solo-lectura en todos los endpoints de mutación |
| A9 | WAL/backup/audit | WAL mode + busy_timeout en SQLite; script de backup; tabla `auditoria` (usuario, fecha, accion, entidad, valor_anterior, valor_nuevo) |

---

## Invariantes del proyecto

1. **Ningún valor impositivo hardcodeado** — alícuotas, mínimos, regímenes, códigos: todos en tablas de configuración editables
2. **`proveedor_id` del JWT** — nunca de parámetros del cliente
3. **Migraciones incrementales e idempotentes** — `CREATE TABLE IF NOT EXISTS` + `tryAlter()` para columnas; `INSERT OR IGNORE` para seeds; backup de `contaflow.db` antes de cada migración
4. **Comprobante recibido mal cargado**: se edita mientras el período esté abierto y no esté pagado; cada cambio va al registro de auditoría (pendiente implementar). Un comprobante emitido con CAE no se edita: se corrige con nota de crédito.
5. **Datos reales** (`datos/`, PDFs, `.env.local`) nunca al repositorio git
6. **Decisiones dependientes de la contadora**: configuradas como editables en tablas, documentadas en `docs/decisiones-pendientes.md`
7. **UI siempre en español**; formato argentino para números y fechas

---

## Archivos clave

| Archivo | Contenido |
|---|---|
| `src/lib/db.ts` | Schema completo + todas las migraciones + seeds |
| `src/lib/auth.ts` | next-auth config, JWT con rol y proveedor_id |
| `src/lib/asientos-auto.ts` | Funciones para asientos automáticos (definidas, pendiente integrar) |
| `src/lib/utils.ts` | `formatCurrency`, `formatDate` |
| `src/components/Sidebar.tsx` | Navegación completa con 4 grupos |
| `docs/decisiones-pendientes.md` | Preguntas pendientes para la contadora |
| `docs/api-ingesta.md` | Contrato del endpoint de ingesta para n8n |

## Sprint 20/12 (actualización 15/12/2026)
Ver `docs/checklist-20-12.md` (sección "Actualización 15/12/2026"). Hecho: lotes con NC y asiento de pago, pestañas del lote, saldo inicial de fondo fijo, reglas de conciliación, reimportación de extractos sin duplicar, OPE de rendiciones, NC imputada desde pantalla, exclusión de Ganancias del proveedor. Pendiente de probar en pantalla: libros (11), reporte ARCA (12), vencimientos (13), recibos (14), tarjeta (16).

## Pruebas 17/12/2026 (ítems 11–16) y controles de cuadre al 18/12

Detalle completo en `docs/checklist-20-12.md` ("Prueba 17/12/2026"). Resumen: libros (11), reporte ARCA (12), recibos de cobro (14) y tarjeta corporativa (16) probados en pantalla con datos 2025 y 2026 y corregidos; vencimientos (13) probado en lo que existe; la liquidación borrador se implementó el 18/12 (ver abajo) y **falta cargar el calendario oficial**. Además: importar o borrar un extracto actualiza `saldo_actual` del banco, y el pago manual de OP genera el asiento en borrador.

Controles de cuadre (`node scripts/run-controles.mjs`, 18/12): **4 ✅ / 12 🔴**, antes 3 ✅ / 13 🔴. Pasó a ✅ "Saldo banco = extracto" ($33.709.270,66). Los 12 rojos restantes son los de la carga 2026 (ver checklist): OPs sin conciliar (5), pagadas sin OP (835), diferencias ARCA (200), cajas de fondo fijo (4), FR sin asiento (102), vencidas (40), cuentas por defecto 41100/42209, saldo 21101 y diferencia de 11301 ($46.400,06).

## Liquidación borrador de impuestos y tarjeta única (18/12/2026)

- Pestaña "Liquidación borrador" en /impuestos-servicios (`src/components/LiquidacionImpuestos.tsx`; lógica en `src/lib/liquidacion-impuestos.ts`; APIs `/api/liquidacion-impuestos`, `.../config`, `.../jurisdiccion`). IVA mensual, SICORE por quincena y mes, IIBB Convenio Multilateral por asignación directa (CABA 3% en `parametros.iibb_alicuota_caba`; Buenos Aires `iibb_alicuota_ba` vacía hasta que la confirme la contadora). Todo en borrador, por `periodo_contable`, con detalle y comparación contra las DDJJ.
- El Libro IVA se calcula en `src/lib/libro-iva.ts` (compartido por la ruta y la liquidación).
- Tablas/campos nuevos: `liquidaciones_impuestos` (copias guardadas, estado borrador) y `facturas_emitidas.jurisdiccion` ('CABA' | 'BA' | '').
- Tarjetas: una sola pantalla, /tarjetas; /tarjeta-corporativa redirige; APIs `/api/gastos-tarjeta` y `/api/tarjetas-corporativas` eliminadas.
- Falta: calendario oficial ARCA/AGIP, retenciones de IVA/IIBB sufridas, alícuota de Buenos Aires, jurisdicción de las ventas.

## Carga 2026 (16/12/2026)

Backup previo: `backups/contaflow-pre-carga-2026-2026-12-16-17-49.db`. Listas completas de lo no cargado y de lo que hay que revisar: `docs/decisiones-pendientes.md`, puntos 10 a 13.

### Cuántas se cargaron y cuántas no

| | Cargadas | No cargadas | Por qué |
|---|---:|---:|---|
| Cuentas a proveedores | 25 | 4 | Cuenta de pasivo (21112 / 21701): la define la contadora |
| Proveedores nuevos | 11 | — | 3 quedaron sin cuenta (maestro: 21701) |
| Facturas recibidas (785 filas) | 780 | 5 | 2 CROSSLATAM (USD), 1 LIBERO CONTENIDOS, 2 de 2025 que ya estaban (WOW, FERRERO) |
| Facturas emitidas (138 filas) | 112 | 26 | 18 facturadas solo por LBO, 8 sin número ni fecha todavía (DAK) |

- Recibidas: 759 pagadas (sin OP, pendientes de conciliar), 21 pendientes (18 «No Pagado», 2 «NO PAGAR», 1 pago parcial). 753 con asiento de compra; 27 sin asiento por proveedor sin cuenta.
- Emitidas: 101 cobradas, 11 pendientes. 112 asientos de venta y 100 de cobro, en borrador (una cobrada no tiene fecha legible).
- **Confirmar primero:** 11 facturas 00002B a La Matanza ($ 349.600.000) figuran en las columnas de LBO y no se cargaron (punto 13).

### Totales por mes para comparar con el Excel

El período contable es el mes de la fecha de la factura. «Excel» es la suma directa de la solapa; «Cargado» se lee de la base.

### Compras (solapa CxP, por mes de la fecha de factura, en pesos)

| Mes | Excel: filas | Excel: neto | Excel: total | Cargadas | Neto cargado | Total cargado | Diferencia en total |
|-----|---:|---:|---:|---:|---:|---:|---:|
| Ene 2025 | 1 | 3.500.000,00 | 4.235.000,00 | 0 | 0,00 | 0,00 | 4.235.000,00 |
| Nov 2025 | 1 | 550.000,00 | 550.000,00 | 0 | 0,00 | 0,00 | 550.000,00 |
| Ene 2026 | 64 | 73.854.624,26 | 80.990.080,81 | 64 | 73.854.624,26 | 80.990.080,81 | 0,00 |
| Feb 2026 | 72 | 69.023.698,30 | 77.054.064,94 | 72 | 69.023.698,30 | 77.054.064,94 | 0,00 |
| Mar 2026 | 88 | 94.025.524,35 | 103.827.039,38 | 88 | 94.025.524,35 | 103.827.039,38 | 0,00 |
| Abr 2026 | 82 | 123.330.569,15 | 136.445.469,48 | 82 | 123.330.569,15 | 136.445.469,48 | 0,00 |
| May 2026 | 63 | 83.081.029,93 | 93.672.698,24 | 63 | 83.081.029,93 | 93.672.698,24 | 0,00 |
| Jun 2026 | 71 | 63.117.040,10 | 67.523.611,05 | 71 | 63.117.040,10 | 67.523.611,05 | 0,00 |
| Jul 2026 | 65 | 63.978.770,16 | 68.622.869,35 | 65 | 63.978.770,16 | 68.622.869,35 | 0,00 |
| Ago 2026 | 62 | 64.299.997,10 | 67.912.876,89 | 62 | 64.299.997,10 | 67.912.876,89 | 0,00 |
| Sep 2026 | 83 | 166.676.618,93 | 191.659.889,02 | 82 | 166.531.308,93 | 191.514.579,02 | 145.310,00 |
| Oct 2026 | 60 | 124.992.215,76 | 141.419.273,43 | 60 | 124.992.215,76 | 141.419.273,43 | 0,00 |
| Nov 2026 | 51 | 84.394.348,92 | 96.315.041,75 | 51 | 84.394.348,92 | 96.315.041,75 | 0,00 |
| Dic 2026 | 20 | 29.657.724,96 | 29.967.113,76 | 20 | 29.657.724,96 | 29.967.113,76 | 0,00 |
| **Total** | 783 | 1.044.482.161,92 | 1.160.195.028,11 | 780 | 1.040.286.851,92 | 1.155.264.718,11 | 4.930.310,00 |

### Ventas (solapa CxC, columnas «de IC», por mes de la fecha de factura)

| Mes | Excel: filas | Excel: neto | Excel: total | Cargadas | Neto cargado | Total cargado | Diferencia en total |
|-----|---:|---:|---:|---:|---:|---:|---:|
| Ene 2026 | 16 | 148.149.785,03 | 159.885.366,43 | 16 | 148.149.785,03 | 159.885.366,43 | 0,00 |
| Feb 2026 | 13 | 134.846.960,18 | 147.059.081,82 | 13 | 134.846.960,18 | 147.059.081,81 | 0,01 |
| Mar 2026 | 8 | 79.088.670,51 | 85.833.696,32 | 8 | 79.088.670,51 | 85.833.696,32 | 0,00 |
| Abr 2026 | 8 | 70.655.362,66 | 78.280.755,40 | 8 | 70.655.362,66 | 78.280.755,40 | -0,00 |
| May 2026 | 7 | 31.798.952,08 | 34.618.093,39 | 7 | 31.798.952,08 | 34.618.093,39 | 0,00 |
| Jun 2026 | 11 | 81.433.255,15 | 95.550.619,87 | 11 | 81.433.255,15 | 95.550.619,87 | -0,00 |
| Jul 2026 | 10 | 92.388.249,81 | 111.434.042,27 | 10 | 92.388.249,81 | 111.434.042,28 | -0,01 |
| Ago 2026 | 10 | 65.292.746,19 | 77.378.738,90 | 10 | 65.292.746,19 | 77.378.738,90 | 0,00 |
| Sep 2026 | 10 | 71.712.250,24 | 86.401.466,79 | 10 | 71.712.250,24 | 86.401.466,79 | 0,00 |
| Oct 2026 | 9 | 70.907.084,10 | 85.441.831,76 | 9 | 70.907.084,10 | 85.441.831,77 | -0,01 |
| Nov 2026 | 5 | 24.290.694,22 | 29.036.000,01 | 5 | 24.290.694,22 | 29.036.000,01 | 0,00 |
| Dic 2026 | 5 | 11.446.600,00 | 13.480.030,00 | 5 | 11.446.600,00 | 13.480.030,00 | 0,00 |
| **Total** | 112 | 882.010.610,17 | 1.004.399.722,96 | 112 | 882.010.610,17 | 1.004.399.722,97 | -0,01 |
| Sin número ni fecha (no cargadas) | 8 | 53.553.719,00 | 64.799.999,99 | — | — | — | — |

La diferencia de compras ($ 4.930.310) son las dos de 2025 que ya estaban (4.235.000 + 550.000) y la de LIBERO CONTENIDOS (145.310). En ventas solo hay centavos de redondeo.

### Controles de cuadre: antes y después

| Control | Antes | Después | Por qué |
|---|---|---|---|
| Asientos debe = haber | ✅ 1279 | ✅ 2524 | |
| Retenciones del mes | ✅ | ✅ | |
| Estados de facturas emitidas | ✅ | ✅ | |
| Saldo 11301 = pendiente de cobro | ✅ dif. $ 0,06 | 🔴 dif. $ 46.400,06 | La factura 00001B00000152 (Asunto Impreso, $ 46.400) figura cobrada en «Octubre», sin día: no tiene asiento de cobro |
| Facturas sin asiento | 🔴 355 | 🔴 102 | 75 de 2025 y 27 de 2026, todas de proveedores sin cuenta |
| Pagadas sin OP | 🔴 76 | 🔴 835 | Las 759 pagadas de 2026 no traen OP |
| Saldo 21101 = pendiente de pago | 🔴 $ -443 M | 🔴 $ 1.049 M | Las pagadas de 2026 tienen asiento de compra pero no de pago (sin OP): el pasivo queda inflado hasta que se concilien |
| Vencidas sin pagar | 🔴 30 | 🔴 39 | Vencimiento estimado en emisión + 30 días (el Excel no lo trae) |
| Cuentas por defecto | 🔴 | 🔴 más líneas | 41100 es la única cuenta de ventas, y 42209 es la cuenta que el maestro asigna a varios proveedores (a la vez es la «por defecto»): revisar el criterio del control |
| Saldo banco, OPs sin conciliar, ARCA, 4 cajas | 🔴 | 🔴 sin cambios | No dependen de esta carga |

Salida completa de `node scripts/run-controles.mjs` después de la carga:

```
=== CONTROLES DE CUADRE === 2026-12-16 
🔴 Saldo banco ≠ extracto: diferencia $ 10.291.019,47
🔴 5 OPs pagadas sin conciliar con extracto
🔴 835 facturas con estado pagada sin OP pagada
🔴 200 diferencias pendientes con ARCA
✅ Sin retenciones en 2026-12
🔴 Caja "Time Out Pesos": diferencia $ 20.560 (sin saldo inicial cargado)
🔴 Caja "Time Out USD": diferencia $ 25 (sin saldo inicial cargado)
🔴 Caja "Glup! Streaming USD": diferencia $ 20.300 (sin saldo inicial cargado)
🔴 Caja "Control Mari": diferencia $ 500.000 (sin saldo inicial cargado)
✅ 2524 asientos balanceados (debe = haber)
🔴 Sin asiento: 102 FR
🔴 39 facturas vencidas con estado pendiente_pago
✅ Estados de facturas emitidas son válidos
🔴 Líneas en cuentas por defecto: 41100 Ventas (cuenta_ventas_default): 246 líneas en 246 asientos | 42209 Otros Gastos de Administración (cuenta_gastos_default): 446 líneas en 446 asientos
🔴 Saldo 21101 = $ 1.049.048.505,37 vs pendiente de pago $ 73.833.567,64 (55 facturas): diferencia $ 975.214.937,73. Facturas sin asiento de compra (proveedor sin cuenta): 102 por $ 69.251.525,68; diferencia restante tras imputarlas: $ 1.044.466.463,41
🔴 Saldo 11301 = $ 65.372.030,09 vs pendiente de cobro $ 65.325.630,03 (11 facturas): diferencia $ 46.400,06
3 ✅ OK | 13 🔴 con problemas | 0 ⬜ pendiente
```

### No verificado

Las pantallas no se revisaron con los datos nuevos (la sesión de la app había vencido). Los totales y controles se verificaron contra la base.

Quedan 29 asientos históricos de 2025 (fecha día 1) imputados al mes anterior por el error de fechas ya corregido; no se modificaron.

---

## Etapa 8 — reunión 18/12 (18/12/2026)

Detalle por punto, cómo probar y controles de cuadre: `checklist-20-12.md`, sección «Etapa 8». Decisiones abiertas: `decisiones-pendientes.md`, punto 14.

- **Asientos:** nunca se borran; se reversan (`src/lib/asientos-reverso.ts`). Vigente = sin `reversa_de` ni `reversado_por`.
- **OP:** editar, anular, buscador y pago en efectivo desde una caja (`src/lib/ordenes-pago.ts`). Permiso `editar_anular_op`.
- **Cuentas corrientes:** proveedores y clientes con el mismo cálculo (`src/lib/cuenta-corriente.ts`).
- **Nuevo:** NC interna, legajo de proveedores, numeración correlativa, tipo de cambio Banco Nación, /pyl, /presupuesto, menú reorganizado.
- **Asistente:** consulta y propone cambios que confirma un admin (`src/lib/asistente/`, tabla `asistente_cambios`). Requiere una `ANTHROPIC_API_KEY` válida.
- **Integraciones:** investigadas, no implementadas (`integraciones.md`).

Controles de cuadre: **3 ✅ / 14 🔴**, igual que antes de la etapa. La próxima prioridad es la clave de la API y las cuentas contables que faltan.

## Carga completa 2026 — etapa 9 (18/12/2026)

Cargados los 7 bloques (ver `carga-2026.md`). Nuevo: tablas `presupuesto_linea` y `empresa_documentos`; vista «Time Out (budget)» en /presupuesto; /legajo-empresa.

Controles de cuadre: **7 ✅ / 10 🔴**. Lo que más pesa: 102 facturas de proveedores sin cuenta contable, 92 facturas pagadas sin OP, 200 diferencias ARCA de 2025 y 14 facturas 2025 con OPs en cuotas asentadas por el total.

## Cash Flow: proyección contra real (22/12/2026)

Cambio de Mari aplicado y probado en pantalla (rama `mejora/cashflow-excel`, mergeada a `master`). Nueva tabla `cashflow_planes` (una versión por carga, la activa es la última de cada año). `db.ts` inicializa una sola vez y crea las tablas que faltaban en instalaciones nuevas; el listado de Lotes de Pagos muestra un mensaje cuando falla la carga o vence la sesión. Todavía no hay una proyección real cargada: la carga Ro o Mari con su Excel. Controles de cuadre sin cambios: **7 ✅ / 10 🔴**.

## Modo claro / oscuro / automático (22/12/2026)

Pedido de Ro: opción de apariencia para todo ContaFlow, con el estilo del Dashboard Comercial como modo oscuro.

- **Pantalla:** Sistema → **Configuración** (`/configuracion`), sección «Apariencia» con Claro / Oscuro / Automático y vista previa. Pensada para sumar más secciones.
- **Preferencia por usuario:** columna `usuarios.tema` ('claro' | 'oscuro' | 'auto', por defecto 'claro'), API `/api/usuario/tema` (GET/PUT, solo sobre el usuario con sesión). Se aplica al ingresar y se guarda en el navegador (`localStorage['contaflow-tema']`); un script en `<head>` (`src/lib/tema/tema.ts`) fija `data-theme` antes del primer dibujo, así que no hay parpadeo. `TemaProvider` (`src/lib/tema/TemaProvider.tsx`) mantiene el estado, escucha el esquema del sistema en modo Automático y revierte si falla el guardado.
- **Colores:** variables en `src/app/globals.css` (`:root` = claro, `[data-theme="oscuro"]` = oscuro). Familias: `--color-*` (marca, positivo, negativo, advertencia con variantes `-light` y `-text`), `--c-*` (superficies, líneas, hover, menú lateral, overlay, campos, textos), `--tint-*`, `--chart-*`. Para colores de texto sobre fondo usar siempre las variantes `-text` (cumplen AA en los dos modos). Tailwind: `darkMode: ["selector", '[data-theme="oscuro"]']`.
- **Migración:** 2.345 colores fijos pasados a variables en 68 archivos (script de una sola vez, no se conserva). Los gráficos (Recharts) tienen reglas propias para ejes, grillas, leyendas y tooltips en oscuro.
- **No cambia:** PDF y Excel (siempre claros, se generan en el servidor).
- **Prueba:** ver ítem 22 de `docs/checklist-20-12.md`.

## Todo conectado — integración interna (22/12/2026)

Pedido de Ro: un solo sistema; lo que se carga una vez impacta en todos los módulos sin depender de Excel. Detalle y matriz de eventos en `docs/integraciones-internas.md`; prueba en el ítem 23 de `docs/checklist-20-12.md`.

- **Cash Flow del sistema** (`/cashflow`, una sola pantalla con el diseño de Mari; usa el Excel del año si está cargado y, si no, el sistema): `src/lib/cashflow-sistema.ts`, `src/lib/cashflow-diseno.ts`, `/api/cashflow/proyeccion`, `/api/cashflow/sistema` (detalle), `ProyeccionExcel.tsx`. Real = extractos + OP + cobros + DDJJ + cajas sin duplicar; proyección automática desde facturas, lotes, vencimientos, servicios y acuerdos. El Excel de Mari es opcional.
- **Cobros:** `src/lib/cobros.ts` (`registrarRecibo`, `anularRecibo`) deja la factura cobrada con fecha (la comisión del 4 % se calcula sola) y deshace todo al anular.
- **Lotes:** `src/lib/lotes-ejecucion.ts` (`ejecutarLote`) es el único camino a «ejecutado»; el servidor valida el orden de estados.
- **Conciliación:** `src/lib/propuestas-conciliacion.ts` + `/api/extractos/[id]/propuestas` + `PropuestasExtracto.tsx`: propone generar el recibo o ejecutar el lote, siempre con confirmación.
- **Impuestos:** `src/lib/impuestos-pagos.ts` vincula la DDJJ pagada con el débito del extracto y su vencimiento.
- **Controles de cuadre:** 4 nuevos (lotes con OP, recibos con asiento y comisión, Cash Flow = bancos + cajas, impacto en todos los módulos). Estado: 9 ✅ / 12 🔴.

## Etapa 10 — correcciones con las respuestas de Ro (23/12/2026)

Detalle en `docs/control-paquete-2024-2026.md` (sección 0) y en el ítem 26 de `docs/checklist-20-12.md`; decisiones abiertas en `docs/decisiones-pendientes.md`, punto 16.

- **Puntos 1 a 6, 10 y 11** corregidos con reverso de asiento (scripts `scripts/etapa10/cor-*.mjs`, que simulan salvo `--aplicar`): Hitcowork en USD, Pitocco con NC, Azar Matarrese, Durand anulada por NC, FE Libero con dos recibos, ERA como ND A, Asunto Impreso con su recibo, OMD con retención IIBB.
- **Retenciones sufridas (punto 7):** tabla `retenciones_sufridas` ampliada (`certificado_path`, `fuente`, `observaciones`, `factura_id`, `cuenta_codigo`); el asiento del recibo reparte entre 11408 / 11409 / 11413 (`asentarRecibo` en `cor-comun.mjs`). Pantalla **Retenciones sufridas** (`/retenciones-sufridas`, API `/api/retenciones-sufridas`): certificados con su PDF, clasificadas por Tango y «Certificados a pedir» por cliente.
- **A revisar:** nueva sección «Para confirmar» (tabla `a_confirmar`).
- **Controles:** los 6 saldos del paquete siguen coincidiendo al centavo; Controles de cuadre 9 ✅ / 12 🔴.

## Etapa 10 — cierre de los «Para confirmar» y La Matanza (23/12/2026)

Detalle en `docs/control-paquete-2024-2026.md` (sección 0) y en el ítem 27 de `docs/checklist-20-12.md`.

- **Hitcowork:** retención Ganancias reg. 94 en la OP 164 y saldo de $ 1.000 como «Diferencia a definir» (`estado_pago` que empieza con «Diferencia a definir»: la excluyen los lotes, el Cash Flow y el Dashboard lo cuenta por saldo).
- **E.R.A. OP 632:** retención de $ 50.554,71 con certificado y PDF; **FE 303 y 332** a Libero; **Azar** como pago anticipado.
- **Retenciones sufridas:** 30 certificados de La Matanza 2026 cargados; 8 recibos de Tango a nivel de recibo (`recibo_id = 0` + `recibo_tango`, sin asiento); pantalla con la sección «Por recibo de Tango».
- **Controles:** saldos del paquete al centavo salvo los $ 1.000 de Hitcowork; Controles de cuadre 9 ✅ / 12 🔴.
