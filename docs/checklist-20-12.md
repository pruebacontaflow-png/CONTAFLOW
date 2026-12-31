# Checklist de aceptación — ContaFlow al 20/12/2026

> Actualizado el 18/12/2026 (la tabla principal incluye los ítems 1 a 10 probados el 15/12 y los 11 a 16 probados el 17 y 18/12). Criterio: **✅ solo si se probó en pantalla** (navegador, con usuario real de la app). Lo que antes estaba marcado "Hecho" sin esa prueba pasa a **⬜ Sin probar en pantalla**: puede funcionar, pero no está verificado.

---

## ¿Cómo probar?

Levantar la app (`npm run dev`), loguearse como admin (y como contador para las restricciones), y seguir el caso de prueba de cada ítem.

---

| # | Ítem | Estado | Cómo probarlo / qué se probó |
|---|------|--------|------------------------------|
| 1 | Todo lo del dashboard lleva a su origen | ✅ Probado en pantalla 15/12 | Los links filtran de verdad (vencidas, vencen en 7 días, agregar vencidos al lote). Las cifras del dashboard coinciden con la suma de las líneas de extracto. |
| 2 | Bancos: tarjeta por banco, datos de la cuenta con PDF, extracto filtrable por mes | ✅ Probado en pantalla 15/12 | Tarjeta por banco, datos de la cuenta y extracto por mes. Se corrigió "Actualizado: Invalid Date". Edición de saldo con historial probada. |
| 3 | Conciliar una línea genera su asiento | ✅ Probado en pantalla 15/12 | Comisión, impuesto a los débitos y SIRCREB generan asiento (Debe contrapartida / Haber 11154) en borrador; desconciliar lo borra. Reglas de conciliación cargadas. |
| 4 | Lote: armar → enviar a aprobar → aprobar (sacando factura) → ejecutar → ver OPs → legajo → archivo banco | ✅ Probado en pantalla 11/12 | Ver detalle abajo ("Prueba del circuito de lotes"). Legajo PDF y archivo banco se descargaron y validaron por contenido (PDF válido de 16 KB; CSV con neto, retención y Nº de OP); **no se abrieron visualmente**. |
| 5 | Las NC no aparecen como pago y una línea por proveedor | ✅ Probado en pantalla 15/12 | Las NC a favor restan del pago del proveedor; una línea por proveedor con desplegable; validaciones y "Sacar". |
| 6 | OP manual con retención régimen 94 y PDF con datos impositivos | ✅ Probado en pantalla 15/12 | OP manual con retención régimen 94 y PDF abierto a la vista. Se corrigió que el nombre largo del proveedor pisaba el CUIT. Hay proveedores sin CBU ni condición de Ganancias cargados (dato del proveedor, no se inventó). |
| 7 | Rendición en efectivo → OPE → egreso en fondo fijo | ✅ Probado en pantalla 15/12 | Se corrigió el error 500 al generar la OPE (nunca había funcionado). Aparece como egreso "Rendición efectivo". **No descuenta de ninguna caja** (decisión abierta, ver decisiones-pendientes). |
| 8 | Fondo fijo por moneda con saldos correctos | ✅ Probado en pantalla 15/12 | ARS $561.250 y USD 19 en pantalla. **Ojo:** el control de cuadre marca diferencias en las 4 cajas (ver más abajo). |
| 9 | Facturas anuladas por NC y estado "rechazada" | ✅ Probado en pantalla 15/12 | Se corrigió que no se podía cargar ni imputar una NC desde la pantalla; ahora la original queda "Anulada (NC)". Estado "rechazada" probado. |
| 10 | Maestro de proveedores con columnas y exclusiones | ✅ Probado en pantalla 15/12 | Columnas Código·Razón Social·CUIT·Servicio·CBU·Estado. Se corrigió el drawer: no había forma de cargar condición de Ganancias ni certificado de exclusión y el cálculo de retención lo ignoraba; ahora se carga, se muestra y se aplica (OP manual y lote). |
| 10b | Proveedores: filtro "Sin cuenta contable" y asignar cuenta regenera el asiento | ✅ Probado en pantalla 11/12 | /proveedores → botón "Sin cuenta contable (58)" → editar proveedor → "Cuenta contable (gastos)" → Guardar: se generó el asiento de compra (Debe cuenta del proveedor / Haber 21101). Al volver a "Sin asignar" el asiento se borra. Se revirtió el dato de prueba. |
| 11 | Libro Diario, IVA Ventas/Compras, Mayores y Sumas y saldos | ✅ Probado en pantalla 17/12 (datos 2025 y 2026) | Ver "Prueba 17/12". Se abrieron los Excel (los libros no tienen PDF) y se cruzaron contra la base. 3 fallas corregidas. |
| 12 | Reporte ARCA contra contabilidad y exportable a Excel | ✅ Probado 17/12 | Excel de 5 hojas abierto y cruzado; conciliación probada con un TXT armado a propósito (85 conciliadas, 1 con diferencia, 2 solo ARCA, 3 solo sistema). 4 fallas corregidas. Las 2026 no tienen CAE (se cargaron de la planilla). |
| 13 | Calendario de impuestos y liquidación borrador | ⚠️ Parcial 18/12 (liquidación implementada) | **Probado en pantalla:** /vencimientos (17/12) y la pestaña **"Liquidación borrador"** de /impuestos-servicios (18/12): IVA, SICORE e IIBB CM con paso a paso, detalle y comparación contra las DDJJ 2025. **Falta:** calendario oficial ARCA/AGIP (`vencimientos_fiscales` vacía, no se inventaron fechas), retenciones de IVA/IIBB sufridas (no hay dónde cargarlas), alícuota de Buenos Aires (la confirma la contadora) y asignar la jurisdicción de las ventas. Ver "Liquidación borrador 18/12". |
| 14 | Recibos de cobro | ✅ Probado en pantalla 17/12 | Nuevo recibo → 2 facturas → emitir: asiento Debe banco / Haber clientes, facturas "cobradas", PDF abierto a la vista. 4 fallas corregidas (el PDF no existía). |
| 15 | Permisos de lotes por usuario y usuario contadora | ✅ Probado en pantalla 11/12 | Ver detalle abajo. Se corrigieron tres fallas: el contador estaba bloqueado por rol y no se le podían asignar permisos, la sesión no llevaba los permisos y los botones solo miraban si era admin. |
| 16 | Tarjeta corporativa | ✅ Probado en pantalla 17/12 y 18/12 (/tarjetas) | Crear tarjeta (**daba error 500**), gasto con match de factura, gasto sin comprobante, barra de uso con alerta. **18/12:** las dos pantallas se unificaron en /tarjetas (editar y desactivar tarjeta, editar gasto; /tarjeta-corporativa redirige; menú sin duplicado). |
| 17 | Asientos: todos los movimientos tienen asiento, debe = haber | ⚠️ Parcial | `node scripts/run-controles.mjs`: 1.279 asientos balanceados (verde). **No todos los movimientos tienen asiento:** 355 facturas recibidas (proveedores sin cuenta contable) quedan pendientes de imputar. No se revisó en pantalla /asientos. |
| 18 | Backup diario con script probado | ⬜ Sin probar en esta revisión | `scripts/backup-contaflow.ps1`; ver docs/backup-diario.md. El 11/12 se hicieron backups manuales (`backups/contaflow-2026-12-09_16-32.db`, `backups/contaflow-pre-test-lotes-2026-12-11-23-20.db`). Pendiente: configurar en la PC de producción. |
| 19 | Controles de cuadre | 🔴 12 rojos de 16 (18/12) | 4 ✅ / 12 🔴. Banco = extracto pasó a ✅. Ver "Controles de cuadre al 18/12". |
| 20 | Todo subido a GitHub | ✅ Verificado | `git push` a `master` al día (último commit al cierre: ver "Commits"). |
| 21 | Cash Flow: proyección desde Excel contra real (cambio de Mari) | ✅ Probado en pantalla 22/12 | Rama `mejora/cashflow-excel`, parche `datos/parches/ContaFlow-CashFlow.patch` (14 archivos). Con un Excel de prueba armado a mano (borrado después, sin datos reales): vista previa y guardado versionado por año (la versión anterior queda guardada), en `.xls` y `.xlsx`; filtros ARS/USD con tipo de cambio de prueba y validación de valores inválidos; gráfico de ingresos (verde) y egresos (rojo); grupos Caja / Banco / Egresos operativos / Egresos financieros que se pliegan y despliegan; real bancario 2026 contra los extractos cargados (los totales de enero a junio y de julio a noviembre coinciden con los de los extractos); XLS y XLSX descargados y abiertos, con los mismos importes que la pantalla. Lotes de Pagos: las cuatro pestañas y el mensaje con la sesión vencida. **Límites:** la captura de referencia no llegó al chat, así que se comparó contra la descripción del prompt; esta versión no tiene botón para descargar la plantilla; la proyección real la tienen que cargar Ro o Mari. |
| 22 | Modo claro / oscuro / automático (pedido de Ro, 22/12) | ✅ Probado en pantalla 22/12 | Nueva pantalla **Sistema → Configuración → Apariencia** con las tres opciones y vista previa. La preferencia se guarda **por usuario** (`usuarios.tema`, por defecto «claro»), se aplica al ingresar y se recuerda en el navegador para que no parpadee al cargar. Oscuro = paleta del Dashboard Comercial; Claro = como hasta ahora; Automático = sigue a Windows/navegador (probado cambiando el esquema en vivo). Los PDF (OP, retenciones, recibos, legajos) y los Excel exportados siguen siempre claros. Ver "Modo claro / oscuro — prueba 22/12". |

---

## Prueba del circuito de lotes y permisos (11/12/2026, en pantalla)

Usuarios: `admin`, y un usuario de prueba `test_lotes` (rol Contador) creado desde /usuarios. Backup previo: `backups/contaflow-pre-test-lotes-2026-12-11-23-20.db`.

| Paso | Usuario | Resultado |
|------|---------|-----------|
| Contador **sin permisos**: ve /lote-pagos | test_lotes | Sin botón "Nuevo lote"; la API devuelve 403 al crear, ejecutar, sacar ítem y eliminar. Puede leer legajo y archivo banco (200). |
| Asignar permiso "Armar lotes" | admin | /usuarios → botón Permisos (ahora disponible también para contador) → guardado; el chip "Armar" aparece en la tabla. Se aplica al volver a iniciar sesión. |
| Armar lote (3 facturas) | test_lotes | Aparece "Nuevo lote"; se creó el lote con 3 pagos. Solo ve "Enviar a aprobar" y "Legajo PDF" (sin Rechazar ni Eliminar). |
| Enviar a aprobar | test_lotes | Estado "Pend. aprobación". No ve "Aprobar"; la API devuelve 403 al aprobar y al sacar facturas. |
| Aprobar **sacando una factura** | admin | Aparece el botón "Sacar" por ítem (función nueva: antes no existía). Se sacó una factura: el lote pasó de 3 a 2 pagos y el total se recalculó. La factura sacada quedó intacta (pendiente de pago). "Aprobar" → estado Aprobado, con "Aprobado por ... el 11/12/2026". |
| Ejecutar | admin | Se generaron 2 OPs (OP 2026-0001 y 2026-0002) con retención de Ganancias, ítems de OP y facturas pasadas a "pagada". |
| Legajo PDF y archivo banco | admin | Antes de ejecutar: CSV con importes brutos y sin Nº de OP. Después: neto con retención y Nº de OP; legajo de 2,5 KB → 16 KB. |
| Limpieza | — | Se borraron los lotes, OPs, retenciones, ítems y el usuario de prueba, y las facturas volvieron a su estado original (verificado por consulta). |

**Fallas encontradas y corregidas durante la prueba** (commits `cfba702` y `d57ff25`):
1. No existía "sacar una factura" al aprobar.
2. Los permisos de lotes no se podían asignar a nadie: la pantalla Usuarios solo crea Admin/Contador, el botón Permisos solo aparecía para otros roles y la API bloqueaba al Contador.
3. La sesión no llevaba los permisos y los botones solo consideraban al admin.
4. El armado de lotes ofrecía facturas con estado de pago "NO PAGAR" y facturas ya incluidas en otro lote vigente (riesgo de pagar dos veces).
5. Los errores de la API de lotes se ignoraban sin avisar al usuario.
6. Quitar la cuenta de un proveedor no regeneraba sus asientos; el selector de cuenta ofrecía cuentas de ventas (41x) y ocultaba cuentas ya asignadas (12406, 21701).

**Observaciones que quedan abiertas (no se corrigieron):**
- `ejecutar` no genera asiento contable de pago (queda para el asiento de conciliación o para definir).
- El archivo banco sale con CBU vacío para proveedores sin CBU cargado (por ejemplo WOW CREATIVE SOLUTION): es un dato del proveedor, no se inventó.
- La pestaña "Ejecutados" también lista los lotes "Aprobados" (el rótulo no lo dice).
- Cambios de permisos de un usuario se aplican al volver a iniciar sesión (los permisos viajan en la sesión).
- `.env.local` tiene `NEXTAUTH_URL` apuntando a un túnel `trycloudflare.com`: "Cerrar sesión" redirige a ese dominio y en local falla la primera carga. Para uso local debería ser `http://localhost:3000`. No se tocó (es configuración del equipo).

---

## Controles de cuadre — resultado real al 11/12/2026

`node scripts/run-controles.mjs` (y la pantalla de controles): **4 ✅ / 12 🔴**. Cada rojo con su explicación:

| Control | Estado | Explicación |
|---------|--------|-------------|
| Saldo banco = extracto | 🔴 Dif. $10.291.019,47 | `saldo_actual` ($23.418.251,19) es el cierre del 31/12/2025 (extracto #1, sin líneas). El último extracto cargado (#2, 01/07 al 28/09/2026) cierra en $33.709.270,66 y su saldo inicial ($38.879.292,13) no coincide con el cierre 2025: **faltan los extractos de enero a junio 2026**. Además, cargar el extracto no actualizó `saldo_actual`. |
| OPs pagadas conciliadas | 🔴 5 sin conciliar | OP 2025-T100000027, 045, 060, 138 y 148 (origen tango_2025): LUGONES CARLOTA (3 × $200.000) y FALKE SOFIA CAROLINA ($50.000 y $60.000), de sep a nov 2025. No hay líneas de extracto 2025 cargadas contra las que conciliarlas. |
| Facturas pagadas tienen OP | 🔴 76 sin OP | Las 76 son de la carga histórica 2025 con estado de pago "Pagado" ($26.167.583,43): la planilla las marca pagadas pero no hay OP. No se inventaron OPs. Además hay 13 OPs históricas sin facturas vinculadas ($15.517.719,27) y 14 facturas en más de una OP. |
| Diferencias ARCA | 🔴 200 pendientes | Cola de revisión de /conciliacion; no es un error contable. |
| Retenciones del mes con DDJJ SICORE | ✅ OK | Sin retenciones en diciembre 2026. |
| Caja Time Out Pesos | 🔴 Dif. $20.560 | Saldo de caja ≠ suma de movimientos. La tabla de cajas no tiene campo de saldo inicial (solo `saldo_actual`). **Hipótesis (no verificada):** la diferencia es el saldo inicial no registrado como movimiento. |
| Caja Time Out USD | 🔴 Dif. 25 | Idem. |
| Caja Glup! Streaming USD | 🔴 Dif. 20.300 | Idem (movimientos netos −20.300, saldo 0). |
| Caja Control Mari | 🔴 Dif. $500.000 | Idem; importe redondo compatible con un fondo inicial. |
| Asientos: debe = haber | ✅ OK | 1.279 asientos balanceados. |
| Cobertura de asientos | 🔴 355 FR sin asiento | Son facturas de los 58 proveedores sin cuenta contable: 319 pagadas ($423.279.919,57), 18 pendientes ($13.406.507,92) y 18 NC aplicadas (−$30.398.918,91). **Es el comportamiento pedido** (sin cuenta del proveedor no se imputa a ninguna cuenta por defecto). Se resuelve en Proveedores → "Sin cuenta contable". |
| Facturas vencidas sin pagar | 🔴 30 facturas | 27 sin marca ($14.379.087,27; vencimientos 06/02/2025 al 16/01/2026), 2 con estado de pago "NO PAGAR" ($4.315.000; marzo 2025) y 1 "No Pagado" ($550.000; 17/12/2025). Revisar si ya se pagaron o actualizar estados. |
| Estados facturas emitidas | ✅ OK | Todos los estados son válidos. |
| **Nuevo:** ninguna línea de asiento en cuenta por defecto | 🔴 134 líneas | 41100 Ventas (`cuenta_ventas_default`): las 134 ventas históricas van a una única cuenta de ingresos. 42209 (`cuenta_gastos_default`) tiene 0 líneas. 11154 no cuenta como "por defecto": es la cuenta del único banco real. **Decisión pendiente:** con qué criterio se imputan las ventas (por cliente, por línea de negocio o por proyecto; `facturas_emitidas` tiene `linea_negocio` y `proyecto`). |
| **Nuevo:** saldo 21101 Proveedores = facturas pendientes de pago | 🔴 Dif. −$460.848.703,56 | Saldo 21101: −$443.252.195,64 (deudor) contra $17.596.507,92 pendientes (34 facturas, incluye 4 NC por −$1.647.579,35). **Parte 1:** las 355 facturas sin asiento ($406.287.508,58) no tienen el crédito a 21101, pero sus pagos históricos sí lo debitan. **Parte 2:** aun imputándolas quedaría −$54.561.194,98, que es exactamente (OPs históricas debitadas $633.892.216,84 − facturas pagadas $617.330.636,77 = $16.561.580,07) + NC aplicadas $37.999.614,91. Las pistas están en la carga histórica (OPs sin facturas, facturas en varias OPs, NC ya descontadas del pago); requiere revisarlo con la contadora antes de tocar nada. |
| **Nuevo:** saldo 11301 Deudores por Ventas = facturas emitidas pendientes de cobro | ✅ OK | Saldo $0,06 (redondeo) con 0 facturas pendientes: las 134 emitidas están cobradas y tienen su asiento de cobro (Debe banco / Haber 11301, con `fecha_cobro`). |

---

## Pendientes documentados (ver `docs/decisiones-pendientes.md`)

| # | Pendiente | Prioridad |
|---|-----------|-----------|
| A | Asignar cuenta contable a los 58 proveedores sin cuenta (355 facturas pendientes de imputar) | Esta semana |
| B | Criterio de cuenta de ingresos para las ventas (hoy todas en 41100) | Esta semana |
| C | Revisar con la contadora el desfasaje de 21101 (parte 2 del control) | Esta semana |
| D | Extractos bancarios de enero a junio 2026 y actualización de `saldo_actual` | Esta semana |
| E | Extracto conciliado sin asiento: 1 línea (02/01/2025, "Suscripcion al Periodico Accion", débito $4.690) que no corresponde a OP ni a cobro. Tiene la cuenta contable 433 asignada a mano, pero la tabla de reglas (`reglas_clasificacion`) está vacía y no existe ningún asiento de conciliación bancaria. Para comisiones, impuesto a los débitos y créditos y SIRCREB hay que cargar las reglas; hoy ninguna línea conciliada las necesita | Esta semana |
| F | FR-561: percepción IIBB en factura sin cuenta separada | Esta semana |
| G | Formato archivo banco Credicoop (Pagos Masivos) y CBU faltantes de proveedores | Antes del primer pago |
| H | TXT SICORE (diseño oficial ARCA) | Enero |
| I | Importación Mis Retenciones (ARCA, AGIP, ARBA) | Enero |
| J | Backup diario configurado en Programador de Tareas en producción | Esta semana |
| K | Tarjeta corporativa: conexión API banco (modo manual OK) | Enero |
| L | `NEXTAUTH_URL` en `.env.local` apunta a un túnel viejo | Esta semana |

---

## Commits de la corrección del 11/12/2026

```
d57ff25  Punto 1: correcciones tras probar en pantalla la asignacion de cuenta al proveedor
afaf84e  Punto 5: controles de cuadre de cuentas por defecto y saldos 21101 y 11301
cfba702  Punto 3: permisos de lotes operativos y circuito probado en pantalla
5a40bac  Punto 2: asientos de cobro para las 134 facturas emitidas cobradas
86e07c1  Punto 4: scripts de diagnostico y setup
a5985eb  Punto 1: asientos de compras por cuenta del proveedor
```

---

## Actualización 15/12/2026 (sprint 20/12) — solo lo probado en pantalla

Backups previos a cada tanda en `backups/` (gitignored). Todos los datos de prueba se borraron y la base se verificó idéntica al backup.

| # | Ítem | Estado | Qué se probó / qué se corrigió |
|---|------|--------|--------------------------------|
| 1 | Dashboard lleva a su origen | ✅ | Los links filtran de verdad (vencidas, vencen en 7 días, agregar vencidos al lote). Cifras del dashboard = suma de las líneas de extracto. |
| 2 | Bancos | ✅ | Corregido "Actualizado: Invalid Date". Edición de saldo con historial probada. |
| 3 | Conciliar genera asiento | ✅ | Comisión, impuesto a los débitos y SIRCREB: asiento Debe contrapartida / Haber 11154, borrador. Desconciliar lo borra. |
| 5 | NC en el lote | ✅ | NC a favor restan del pago del proveedor, una línea por proveedor con desplegable, validaciones, "Sacar". |
| 6 | OP manual con retención 94 y PDF | ✅ | PDF abierto a la vista. Corregido: el nombre largo del proveedor pisaba el CUIT. LIBERO no tiene CBU ni condición de Ganancias cargados (dato del proveedor). |
| 7 | Rendición en efectivo → OPE → fondo fijo | ✅ | Corregido: generar la OPE daba error 500 (nunca había funcionado). Ahora aparece como egreso "Rendición efectivo". **No descuenta de ninguna caja** (decisión abierta). |
| 8 | Fondo fijo por moneda | ✅ | ARS $561.250 y USD 19 en pantalla. |
| 9 | NC imputa factura / rechazada | ✅ | Corregido: no se podía cargar una NC ni imputarla desde la pantalla; ahora sí (original "Anulada (NC)"). Estado Rechazada probado. |
| 10 | Drawer del proveedor con exclusión | ✅ | Corregido: no había forma de cargar condición de Ganancias ni certificado, y el cálculo de retención lo ignoraba. Ahora se carga, se muestra y se aplica (OP manual y lote). |
| 11 | Libros | ✅ (17/12) | Ver "Prueba 17/12". |
| 12 | Reporte ARCA | ✅ (17/12) | Ver "Prueba 17/12". |
| 13 | Vencimientos / impuestos | ⚠️ (17/12) | Calendario probado; falta la liquidación borrador. |
| 14 | Recibos de cobro | ✅ (17/12) | Ver "Prueba 17/12". |
| 16 | Tarjeta corporativa | ✅ (17/12) | Ver "Prueba 17/12". |

**Otros puntos del sprint**
- Reglas de conciliación cargadas (comisiones 42701, impuesto 42731, SIRCREB 11424 contra 11154) y probadas.
- Fondo fijo: saldo inicial + fecha por caja, editable (solo admin); el control de cuadre lo usa. **No se cargaron importes**: las 4 cajas siguen en rojo hasta que los cargues.
- Ejecutar un lote genera el asiento de pago (Debe 21101 / Haber banco y 21410), en borrador como los históricos.
- Pestañas del lote: Vigentes / Aprobados / Ejecutados / Rechazados.
- Extracto #2: el saldo inicial real es **$38.879.592,13** (el 38.879.292,13 era el saldo después del primer movimiento de $300, mal tipeado). Reimportar el mismo período avisa y deja reemplazar. El extracto #2 sigue en la base con el valor erróneo hasta que lo reimportes.

**Observaciones abiertas** (la importación que no actualizaba `saldo_actual` y el pago manual de OP "confirmado" se corrigieron el 17/12): las reglas no cubren IVA ni percepción IIBB de comisiones; NC id 51 tiene neto 0 (se usa el total); `NEXTAUTH_URL` sigue apuntando a un túnel viejo.


---

## Prueba 17/12/2026 — ítems 11, 12, 13, 14 y 16, con datos reales 2025 y 2026

Backup previo: `backups/contaflow-pre-test-items-11-16-2026-12-17-16-39.db`. Usuario de prueba y datos de prueba borrados; la base se verificó idéntica al backup (y después se recalculó el saldo del banco, ver más abajo). Un commit por punto.

**11 — Libros (commit `0374f31`).** Se descargaron y abrieron los Excel autenticados y se cruzaron con la base.
- Libro Diario 2026-03: 227 líneas, Debe $299.471.062,05 / Haber $299.471.062,02 (la base da lo mismo). Diario 2025: 3.304 líneas, Debe $2.740.782.719,67 / Haber …,56 (igual a la base). Mayor 2026: una hoja por cuenta con saldo corrido. Sumas y saldos 2026 (15 filas) y 2025 (17 filas) cuadran con el diario.
- Fallas corregidas: (1) el Libro IVA Compras incluía facturas anuladas (abril 2025: $7,94 M contra $1,07 M reales) y las emitidas anuladas con sus NC desfasaban agosto/septiembre; (2) el detalle de IVA de las 11 NC se había importado con signo positivo (sumaba $8,38 M de IVA de más): ahora las NC restan; (3) el Libro Diario no distinguía borradores y el 100% de 2026 está en borrador: columna "Estado".
- Resultado: IVA Compras del libro = IVA de las facturas válidas mes a mes (2025 y 2026); IVA Ventas del libro = mayor 21401 mes a mes. IVA Compras contra el mayor 11401 difiere porque los proveedores sin cuenta no tienen asiento (esperado).
- Limitaciones: Sumas y saldos es del año **sin saldos iniciales**; los libros solo salen en Excel (no hay PDF); 29 asientos históricos de 2025 tienen el mes corrido por el viejo bug de fechas (ya corregido para lo nuevo); el plan de cuentas tiene nombres con espacio roto ("Comercializació n", 42303, 42610, 42616).

**12 — Reporte ARCA (commit `9effd65`).**
- El Excel de 5 hojas coincide con la base (246 emitidas: 134 con CAE / 112 sin; 1.581 recibidas: 789 / 792). Las 112 emitidas y las ~790 recibidas de 2026 salen "sin CAE" porque se cargaron de la planilla de CxP/CxC, no de ARCA.
- Fallas corregidas: (1) el filtro de período se armaba concatenando texto en el SQL (`periodo=… OR 1=1` devolvía todo): ahora se valida y es parámetro; (2) el resumen no tenía importes ni la contraparte contable: se agregó importe total y comprobantes sin asiento; (3) la conciliación comparaba contra toda la base: con un TXT de marzo listaba 1.524 "solo en sistema" en lugar de 3; ahora se limita al rango de fechas del archivo y excluye anuladas; (4) la clave no incluía el tipo de comprobante (una NC podía pisar a la factura del mismo número) y no avisaba cuando el importe difería: ahora lo marca.
- Prueba con un TXT armado desde marzo 2026 (3 facturas quitadas, 1 con importe +$5.000, 2 inventadas): 85 conciliadas (1 con diferencia), 2 solo ARCA, 3 solo sistema; en ventas 7 conciliadas y 1 solo sistema. **No se probó con un TXT real de ARCA** (no hay en `datos/`).

**13 — Vencimientos (parcial).**
- Probado: la lista (43 vencidos, 4 a 7 días, 8 a 30 días = 55 facturas pendientes; total $73.833.567,64 = suma de la base, con las NC restando), el calendario de diciembre (los puntos coinciden con la base por día), alta de un vencimiento fiscal y marcarlo pagado.
- Falla corregida: con "Incluir pagados" los pagados sumaban al total y a los contadores.
- **Falta (no se inventó):** la **liquidación borrador** de IVA/SICORE/IIBB pedida en la etapa 6/7 no existe en la app (solo hay DDJJ cargadas a mano en /impuestos-servicios) y el **calendario oficial** ARCA/AGIP no está cargado (`vencimientos_fiscales` está vacía; hace falta el archivo oficial para importarlo). Quedan como próximo paso.

**14 — Recibos de cobro (commit "Recibos de cobro (ítem 14)").**
- Probado en pantalla: cliente → 2 facturas pendientes → emitir. Asiento Debe banco (cuenta de la cuenta bancaria elegida) / Haber 52 clientes, balanceado; facturas a "cobrada"; el recibo queda vinculado a su asiento.
- Fallas corregidas: (1) **no había PDF del recibo**: nuevo `/api/recibos-cobro/[id]/pdf` con botón en la lista (abierto a la vista); (2) el selector de cuenta bancaria pedía una ruta inexistente y quedaba vacío; (3) la API no validaba (número repetido, facturas de otro cliente o ya cobradas, importe distinto de lo imputado): ahora devuelve 409/400; (4) **borrar un recibo dejaba el asiento huérfano y las facturas "cobradas"**: ahora las vuelve a pendiente y borra el asiento.
- El asiento del recibo se genera "confirmado" (no se tocó; los de cobro históricos están en borrador): decidir si debe ser borrador.

**16 — Tarjeta corporativa (commit "Tarjetas (ítem 16)").**
- Probado en /tarjetas: nueva tarjeta con límite $1.000.000, gasto con match a una factura pendiente ($926.800: 93% de uso), gasto sin comprobante ($200.000: barra al 100% con la alerta "1 sin comprobante").
- Fallas corregidas: (1) **crear una tarjeta daba error 500** (la API usaba columnas que no existen: otra migración había creado la tabla con otros nombres); (2) la pantalla no tenía menú lateral; (3) existen dos pantallas para lo mismo ("Tarjetas corporativas" y "Tarjeta corporativa", con tablas de gastos distintas): se sincronizaron las columnas compartidas, pero **conviene dejar una sola** (decisión pendiente).
- El match con una factura solo la vincula: no la pasa a pagada ni genera asiento.

**Extras pedidos.**
- *Importar extractos actualiza el saldo del banco* (commit "Extractos…"): `saldo_actual` = saldo final del extracto más reciente por `fecha_hasta`; al borrar un extracto vuelve al anterior; queda en `movimientos_bancarios`. Probado importando y borrando un extracto de prueba. Se aplicó una vez a los extractos existentes: $23.418.251,19 → **$33.709.270,66**.
- *Pago manual de OP genera el asiento en borrador* (commit "Pago manual de OP…"): probado con una OP de prueba (asiento `borrador`, tipo automatico_pago) y la API avisa si no se generó.

## Controles de cuadre al 18/12/2026 (después de las pruebas)

`node scripts/run-controles.mjs`: **4 ✅ / 12 🔴** (antes de esta tanda, 3 ✅ / 13 🔴).
- ✅ **Saldo banco = extracto: $33.709.270,66** (antes dif. $10.291.019,47): se resolvió con el cambio del saldo. Sigue faltando cargar los extractos de enero a junio 2026 (el saldo inicial del extracto #2 no coincide con el cierre 2025).
- 🔴 Sin cambios respecto de la carga 2026: 5 OPs sin conciliar; 835 pagadas sin OP; 200 diferencias ARCA; 4 cajas de fondo fijo sin saldo inicial; 102 FR sin asiento ($69.251.525,68, proveedores sin cuenta); cuentas por defecto (41100: 246 líneas; 42209: 446); saldo 21101 $1.049.048.505,37 contra $73.833.567,64 pendiente; saldo 11301 dif. $46.400,06.
- 🔴 **40 facturas vencidas** pendientes (eran 39: una venció el 17/12).
- ✅ 2.524 asientos balanceados; estados de emitidas válidos; sin retenciones en 2026-12.

---

## Liquidación borrador de impuestos y tarjeta única — 18/12/2026 (ítems 13 y 16)

Backup previo: `backups/contaflow-pre-liquidacion-impuestos-2026-12-18-01-07.db`. Commits: `8299f8c` (liquidación) y `1396b80` (tarjetas).

**Qué hace la pestaña "Liquidación borrador"** (/impuestos-servicios, todo en estado *borrador*; guardar una copia no la presenta ni genera asientos). Usa `periodo_contable` de las facturas (mes de la fecha de la OP para las retenciones) y muestra el paso a paso y el detalle de cada número:
- **IVA mensual:** débito fiscal (Libro IVA Ventas) − crédito fiscal (Libro IVA Compras) − percepciones − retenciones sufridas − saldo a favor del mes anterior (tomado de la DDJJ del período previo). Las NC restan. Detalle por alícuota y por comprobante.
- **SICORE:** retenciones de Ganancias de las OPs, 1ª quincena (1–15) y 2ª (16–fin), total del mes y detalle por OP.
- **IIBB Convenio Multilateral por asignación directa:** ventas netas por jurisdicción (campo nuevo `jurisdiccion` en facturas emitidas, se asigna en pantalla), CABA 3% y **Buenos Aires editable y vacía** (no se calcula hasta que la contadora la confirme). Créditos: percepciones de compra + SIRCREB + percepción IIBB bancaria de las DDJJ cargadas, como saldo informativo (no tienen jurisdicción en el sistema).
- **Comparativo contra DDJJ** mes por mes (calculado vs. DDJJ cargada) y comparación del período elegido. Convención: positivo = a pagar, negativo = a favor.

**Cómo se probó:** servidor reiniciado (migración), usuario de prueba admin creado y borrado, pantalla abierta en 2025-05. Se verificaron los números contra consultas SQL independientes: débito $3.110.039,13 (6 comprobantes), crédito $1.484.471,95 (51), SICORE $372.289,04 (3 retenciones), IIBB base $20.109.710,14 → CABA $603.291,30. Se asignó la jurisdicción en bloque desde la pantalla, se probó una alícuota inválida (rechazada con mensaje) y la alícuota de BA vacía, y se guardó un borrador de IVA (quedó en estado borrador). Todo se borró después.

**Comparación contra las DDJJ 2025 cargadas (resultado, sin forzar que cuadre):**
- **IVA:** coincide exacto en 2025-05 (saldo a favor −$5.814.836,72). Difiere en el resto: 03 +$183.062, 04 +$553.463, 06 +$528.810, 11 +$435.540; y mucho en 02 (+$9,2 M), 08 (+$6,4 M) y 10 (+$11,5 M). No hay DDJJ de 07 y 09. Las diferencias grandes son esperables donde la DDJJ trae ajustes, retenciones/percepciones sufridas o saldos que el sistema no tiene; hay que revisarlas con la contadora.
- **SICORE:** diferencias de −$150 mil a +$222 mil por mes (la DDJJ puede incluir retenciones de otros regímenes o fechas de acreditación distintas); 2025-11 difiere solo $2.498.
- **IIBB:** el cálculo queda marcado "incompleto" (BA sin alícuota, ventas sin jurisdicción asignada, no hay retenciones/percepciones sufridas por jurisdicción), así que la diferencia no es concluyente.

**Limitaciones / datos que faltan (no se inventaron):** calendario oficial ARCA/AGIP y fechas de vencimiento; retenciones de IVA e IIBB sufridas (se toman 0 con advertencia); alícuota de Buenos Aires; jurisdicción de cada venta (hoy ninguna asignada: se asigna en la pantalla); IIBB sufrido por jurisdicción; la tabla `retenciones_aplicadas` solo tiene retenciones de Ganancias.

**Tarjeta corporativa (ítem 16):** se eliminó la pantalla duplicada. Queda /tarjetas, con editar/desactivar tarjeta y editar gasto (se corrigió también que editar un gasto no actualizaba la fecha). Se probó en pantalla: crear, editar límite, cargar gasto, editar gasto, desactivar; luego se borraron. /tarjeta-corporativa redirige a /tarjetas; se quitaron del código las APIs duplicadas (`gastos_tarjeta` tenía 0 filas, nada que migrar).

---

## Etapa 8 (reunión 18/12)

✅ probado en pantalla · ⚠️ parcial · ⬜ pendiente. Probado el 18/12 con datos reales; los datos de prueba se borraron. Pedido completo: `docs/prompt_contaflow_etapa8.md`.

| Bloque | Pedido (punto de la reunión) | Estado | Cómo probarlo / qué falta |
|---|---|---|---|
| General | Todo comprobante con asiento, reverso al modificar o anular, botón «Ver asiento» (4, 5, 12) | ⚠️ | Editar una factura sin pagos y abrir «Ver asiento»: original reversado y asiento nuevo. Desconciliar una línea: queda el reverso. Falta: 102 facturas de proveedores sin cuenta contable y 1 conciliación vieja siguen sin asiento. |
| 1 | Asiento de la OP como en Tango (4) | ✅ | Pagar una OP con retención: 21101 contra banco o fondo fijo y 21410/21411. Las OP históricas tienen asiento, con diferencias a revisar (decisiones, punto 14). |
| 1 | Editar y anular OP (5) | ✅ | /ordenes-pago → Editar o Anular (pide motivo). Admin o permiso «editar/anular OP». El PDF anulado sale sellado. |
| 1 | Buscador de OP (6) | ✅ | /ordenes-pago: número, proveedor, CUIT, fechas, estado, factura cancelada. |
| 1 | Efectivo → fondo fijo (13) | ✅ | Pagar en efectivo eligiendo la caja: baja su saldo. Confirmar las cuentas 11102/11111. |
| 2 | Listado de acreedores (7) | ✅ | /cuentas-corrientes: el saldo es facturas − NC − OP; las OP no figuran como deuda. |
| 2 | Rojo con «+ Lote», verde con «Ver OP» (8) | ✅ | Abrir un proveedor y usar los botones por factura. |
| 2 | PDF y asiento en el detalle (9) | ✅ | Ojo (o «Sin PDF») y «Ver asiento» en cada factura. |
| 3 | Nota de crédito interna (2) | ✅ | Cargar una NC interna parcial sobre una factura pendiente, aprobar, mirar saldo y asiento, anular. |
| 4 | Créditos y cobranzas como la cuenta de proveedores (15) | ✅ | /creditos-cobranzas: rojo/verde, aging, PDF, asiento y gestiones. |
| 4 | Maestro de clientes en rojo o verde (16) | ✅ | /clientes. |
| 4 | Recibos (18) | ✅ | /recibos: columnas pedidas, «Ver asiento», «Eliminar» reversa. |
| 4 | Acuerdos comerciales (20) | ✅ | Ficha del cliente y dashboard comercial → ver acuerdo. Hay 3 acuerdos sin cliente en el maestro. |
| 5 | Número correlativo (14) | ✅ | /proveedores y /clientes; el código viejo queda guardado. |
| 5 | Alta de proveedor (17) | ⚠️ | Alta con banco, CBU y alias probada. «Consultar ARCA» espera el certificado (`padron-arca.md`). |
| 5 | Legajo del proveedor (21) | ✅ | Solapa «Legajo»: subir un documento con tipo, fecha y vencimiento. Todavía no hay documentos reales (ni el de Maricel). |
| 6 | Tipo de cambio (13) | ✅ | /tipo-cambio: traer Banco Nación, editar, promedio. Se guarda fuente y usuario. |
| 7 | Menú: Inventario, Tesorería, Facturación (22, 23) | ✅ | Recorrer el menú. |
| 7 | P&L y Presupuesto (25) | ✅ | /pyl y /presupuesto. Incluyen asientos en borrador. |
| 8 | Error 40x del asistente (1) | ⚠️ | Ahora muestra un mensaje claro. **La clave `ANTHROPIC_API_KEY` no es válida: hay que reemplazarla.** |
| 8 | Asistente que consulta y modifica (27) | ⚠️ | Probado con un simulador de la API y voz simulada. Falta probar con el modelo real y un micrófono. |
| 9 | WhatsApp, Meet, ARCA, bancos, Google (3, 24, 26) | ✅ | Solo documentación, como se pidió: `integraciones.md`. Precios a confirmar en las páginas oficiales. |

**Corregido de paso**
- Aprobar una venta desde /bandeja la dejaba con estado de compra y sin asiento, y podía modificar la compra con el mismo id.
- La importación de facturas por planilla no generaba asiento.
- Un asiento manual fechado el día 1 caía en el mes anterior (también el control de período cerrado y la numeración de OP).

### Controles de cuadre después de la Etapa 8: 3 ✅ / 14 🔴

Antes de la etapa daban lo mismo.

| Control | Resultado | Explicación |
|---|---|---|
| Saldo banco = extracto | ✅ $33.709.270,66 | |
| Retenciones del mes (SICORE) | ✅ | No hay retenciones en 2026-12. |
| Asientos balanceados | ✅ 2.526 | |
| OPs sin conciliar | 🔴 6 ($770.000) | Faltan extractos donde cruzarlas. |
| Facturas pagadas sin OP | 🔴 835 | Se cargaron como pagadas desde la planilla y el histórico. |
| Diferencias ARCA | 🔴 200 | Del cruce histórico, sin resolver. |
| Fondo fijo (4 cajas) | 🔴 $20.560, US$ 25, US$ 20.300, $500.000 | No tienen saldo inicial cargado. |
| Facturas sin asiento | 🔴 102 | Proveedores sin cuenta contable. |
| Facturas vencidas pendientes | 🔴 39 | Vencidas en el sistema; confirmar si ya se pagaron. |
| Estado desconocido en emitidas | 🔴 1 | La 00000338 quedó en «vencida», que no es un estado de factura emitida. Se cuenta como pendiente. |
| Cuentas por defecto | 🔴 41100: 246 líneas; 42209: 446 | Falta el criterio de imputación de ventas y gastos. |
| Saldo 21101 | 🔴 $1.048.988.505,37 contra $73.773.567,64 pendiente | Sobre todo, facturas pagadas sin OP: 792 tienen asiento de compra ($1.079.038.397,82; 732 son de 2026) y nada lo cancela. Además hay diferencias de la carga histórica. |
| Saldo 11301 | 🔴 diferencia $46.400,06 | Diferencia histórica a revisar. |
| Comprobante ↔ asiento (nuevo) | 🔴 | Las 102 facturas de arriba y 1 conciliación (línea «Suscripción Periódico Acción»: editarla y guardar genera el asiento). Ningún asiento sin comprobante. |

## Etapa 9 — carga completa 2026 (18/12/2026)

Detalle por bloque, listas «a revisar» y explicación de cada control: `carga-2026.md`.

| Bloque | Estado | Dónde verlo |
|---|---|---|
| 1. Bancos | ✅ | Tesorería → Bancos y extractos |
| 2. PDF de facturas de proveedores | ✅ | Proveedores → Facturas |
| 3. Órdenes de pago | ✅ con 64 facturas pagadas sin OP a revisar | Órdenes de pago |
| 4. Facturación y cobranzas | ✅ con lista a revisar | Facturación |
| 5. Impuestos | ✅ | Impuestos, Vencimientos |
| 6. Planillas (cajas, guías, comisiones, budget, lotes) | ✅ | Fondo fijo, Comisiones, Presupuesto → Time Out, Lotes de pago |
| 7. Documentación | ✅ | Administración → Legajo de la empresa |

Controles de cuadre: **7 ✅ / 10 🔴** (antes 3 / 14).

## Modo claro / oscuro — prueba 22/12/2026

**Qué se hizo.** Se reemplazaron los colores fijos de las pantallas por variables de tema (2.345 reemplazos en 68 archivos: 52 pantallas, el menú, el encabezado y los componentes). El modo oscuro usa los colores del Dashboard Comercial (fondo #0d1b2e, tarjetas #152338, bordes #1e3350, texto #e2e8f0). Backup antes de tocar la base: `backups/contaflow-pre-modo-oscuro-2026-12-22-17-12.db`; la única novedad en la base es la columna `usuarios.tema`.

**Qué se probó (usuarios de prueba creados para esto, ya borrados; datos reales 2025/2026).**
- Recorrido automático de las **52 pantallas del menú en los dos modos** y de los **primeros modales** (Nuevo/Editar/Detalle) en 24 pantallas, midiendo contraste (AA: 4,5:1 texto normal, 3:1 grande) y buscando zonas que quedaran claras en oscuro: **0 fallas en oscuro y 0 en claro** al final. Cash Flow se midió con una proyección de prueba cargada (ya borrada) y con «real bancario» abierto.
- Revisión visual con capturas: Dashboard, Dashboard Comercial (claro y oscuro, misma estructura y mismos colores de gráficos), Cuentas corrientes (aging verde/amarillo/rojo), Facturas recibidas, Órdenes de pago, Lote de pagos con detalle, Cash Flow (gráfico, tabla agrupada, ingresos/egresos), Configuración y **login** en los dos modos.
- Cada usuario tiene su preferencia: usuario A en oscuro y usuario B en claro, en el mismo navegador, cada uno entra con la suya. Al borrar la memoria del navegador y volver a entrar, se recupera desde la base. Automático sigue al sistema en ambos sentidos. Cambiar en Configuración se aplica al instante.
- `npx tsc --noEmit` limpio. Controles de cuadre sin cambios (7 ✅ / 10 🔴). `PRAGMA integrity_check` ok.

**Ajustes de contraste en modo claro (se notan poco).** Los grises secundarios se oscurecieron levemente (`#6b7280` → `#646c7a` en fondos grises, texto secundario `#5b6472`) para cumplir AA; el texto del rol en el menú lateral y los subtítulos de pestañas se aclararon/oscurecieron por la misma razón. En oscuro, el gris de texto secundario del Dashboard Comercial se aclaró un poco para cumplir AA.

**Pantallas o elementos que conservan colores fijos (a propósito).**
- PDF (OP, retención, recibos, legajos) y Excel exportados: siempre claros.
- Texto blanco sobre botones de color (verde, azul, naranja): se ve bien en ambos modos.
- Botón rojo de grabación del chat (`ChatBot`).
- Miniaturas de la vista previa en Configuración (muestran cada modo con su paleta fija, es lo esperado).
- El botón nativo «Elegir archivo» de los campos de carga lo dibuja el navegador.

**Límites de la prueba.** El recorrido automático cubrió la vista inicial de cada pantalla y los primeros modales, no cada combinación de filtros, pestañas y estados vacíos/error. Si Ro ve algún texto poco legible en un caso así, es un ajuste de una variable. El navegador recuerda el último modo usado: si otra persona ingresa en la misma PC, la pantalla de login aparece con el modo del último usuario y, al entrar, se aplica el suyo (puede haber un cambio de color de un instante).

## Ítem 23 — «Todo conectado» (22/12/2026)

Detalle completo en `docs/integraciones-internas.md`.

- [x] **Punto 0.** Apariencia (Configuración): las opciones dicen solo Claro / Oscuro / Automático, sin textos de ayuda.
- [x] **Punto 1. Cash Flow conectado al sistema** (sin Excel): real por rubro desde extractos, OP, cobros, DDJJ y cajas sin duplicar (conciliado con fecha del banco; sin extracto: por fecha y marcado «sin conciliar»); proyección automática (facturas, lotes, vencimientos, planes, servicios, acuerdos, comisiones); saldo inicial de bancos + cajas y saldo encadenado; clic en el importe abre los comprobantes; real − proyectado. Prueba con extractos 2026: los 12 meses cuadran al peso con bancos + cajas. Diferencia explicada: **hueco de $ 46.069.843,69 entre el extracto de junio y el de julio**.
- [x] **Punto 2. Matriz de integración** auditada evento por evento (a–k). Corregido: recibo → fecha de cobro y comisión 4 % automática; lote → certificados de retención, estados válidos en el servidor, no se puede borrar con OP, anular una OP lo devuelve a aprobado; conciliación → propone generar el recibo / ejecutar el lote (con confirmación); DDJJ pagada → se vincula con el débito y el vencimiento.
- [x] **Punto 3. Controles nuevos** (4): 9 ✅ / 12 🔴 (antes 7 / 10). Los rojos nuevos son los históricos: 56 facturas de lotes de planilla sin OP y 1 factura cobrada sin fecha.
- [ ] **Pendiente de Ro (⬜):** (1) dato del 30/06–01/07 que falta en los extractos; (2) cuenta contable de los proveedores sin cuenta (102 facturas sin asiento); (3) si se generan OP para las 56 facturas de lotes históricos; (4) fecha de cobro de la factura emitida 00000152; (5) numeración de los certificados de retención (¿continuar la serie 00001-2026-?); (6) comprobante bancario adjunto al lote; (7) tarjetas corporativas: probar cuando haya un resumen real.
- Pruebas hechas con datos reales y deshechas restaurando el respaldo `pre-pruebas-punto2`; `npx tsc --noEmit` limpio; `PRAGMA integrity_check` ok.


## Ítem 24 — Cash Flow idéntico al diseño de Mari (22/12/2026)

Detalle en `docs/integraciones-internas.md` (sección «Cash Flow con el diseño de Mari»).

- [x] Una sola pantalla con el diseño de Mari: barra de filtros (Moneda · Desde · Hasta · Cambio de prueba · Aplicar · Restablecer · Cargar Excel), título «Cash Flow: Proyección Vs. Real», gráfico, tabla y «Exportar Cash Flow» (XLS y XLSX). Se sacó el selector «Proyección».
- [x] Sin Excel, la tabla sale del sistema con la misma estructura de grupos (Cobranzas por Ventas por banco y cliente; Egresos Operativos y Financieros).
- [x] Con Excel cargado se ve el Excel (probado con una plantilla de prueba que reproduce los importes de la captura) y «Ver real bancario por separado» compara contra el real del sistema.
- [x] Clic en un importe abre los comprobantes (enero 2026, Municipalidad de La Matanza: 2 cobros, $ 42.841.343,40, igual a la celda).
- [x] Modo claro comparado lado a lado con la captura, 2027 y 2026; modo oscuro revisado.
- [x] XLS y XLSX exportados y reabiertos; `npx tsc --noEmit` limpio; controles de cuadre sin cambios (9 ✅ / 12 🔴); respaldo restaurado (planes de prueba y usuario QA borrados), `PRAGMA integrity_check` ok.
- [ ] Para Ro/Mari: el Cash Flow 2027 sin Excel muestra solo lo que el sistema ya sabe (casi sin ingresos futuros); cargar el Excel de proyección de Mari lo reemplaza.


## Ítem 25 — Etapa 10: importación del paquete IT CLICK 2024-2026 (23/12/2026)

Informe completo con tablas paquete vs ContaFlow en `docs/control-paquete-2024-2026.md`. Cada bloque con respaldo previo (`etapa10-*`), commit y push.

- [x] **A. Datos:** maestros, plan de cuentas + apertura, facturas recibidas y emitidas (con asiento borrador y reverso), pagos/OP históricas, lotes 2026 vinculados a su OP, extractos (2025-2026 línea a línea con el paquete: 3.090/3.090; 2024 de los libros de Tango: 1.094 líneas, extracto propio en la misma cuenta) e impuestos de Tango 2024-2025.
- [x] **B. Conciliados con botón Asiento:** probado en pantalla (extracto 5: 490/490; extracto 4: cobros abren su asiento; 4 líneas «transferencia devuelta» se informan).
- [x] **C+D. PDFs:** firma de Lucas Jinkis en OP y recibo (la retención no, salvo parámetro), secciones prolijas con función común, `numeroALetras` hasta 999.999 millones; probados con datos reales y extremos.
- [x] **E. Recibos de cobro:** 234 recibos numerados RC-AAAA-NNNNNN con diferencias de cobro sin certificado asentadas en 11413; PDF con modelo OP.
- [x] **F. Control final:** los 6 saldos de control del paquete coinciden al centavo (deuda 19 / $ 21.868.142,41; cobranzas 12 / $ 65.414.266,40; DAK 8 / $ 64.799.999,99; Anticipo Ganancias $ 970.780,51 y SICORE $ 162.044,27 vencidos; Credicoop $ 53.563.637,60; a revisar 71 / $ 22.902.003,92 y 15 / $ 49.679.315,33). Se corrigió un cobro duplicado (REC 58 y REC 61, anulados con reverso), se vincularon las 317 OP 2024 a su línea del extracto (OPs sin extracto: 479 → 162) y el control «asientos sin comprobante» reconoce las FR anuladas por NC.
- [ ] **Pendiente de Ro / la contadora (⬜):** cuenta contable de los proveedores sin cuenta (218 FR sin asiento); 6 FR + 1 FE con importe distinto; factura ASUNTO IMPRESO 00001-00000152 (cobrada sin fecha ni movimiento); 162 OP sin línea de extracto; 70 recibos de Tango sin factura identificada; diferencias de cobro sin certificado (≈ $ 46,7 M); extracto de diciembre 2026; diferencia de $ 1.063.029,21 entre libros 2024 y extracto 2025.


## Ítem 26 — Etapa 10: correcciones con las respuestas de Ro (23/12/2026)

Prompt: `docs/prompt_contaflow_etapa10-correcciones.md`. Informe punto por punto en `docs/control-paquete-2024-2026.md`, sección 0. Backup antes de cada bloque, todo con reverso de asiento (no se borró nada), commit y push por punto.

- [x] **1. HITCOWORK FA 5279:** USD 1.573 × 1.440 = $ 2.265.120, pagada con la OP 164 (neto $ 2.152.472). Queda $ 1.000 sin explicar → «Para confirmar».
- [x] **2. PITOCCO:** FC 228 $ 4.000.000 + NC 11 −$ 100.000; pago $ 3.900.000.
- [x] **3. AZAR MATARRESE:** FC 249 $ 1.100.000 + FC 250 $ 10.000; transferencia del 02/11 $ 1.850.000 = FC 226 + 249 + 250 (fecha de la FC 250, 30/11, a confirmar).
- [x] **4. DURAND:** FC 327 (27/03, $ 1.640.000) anulada por la NC 16; FC 328 $ 1.140.000 pagada con las OP 347 y 346.
- [x] **5. FE 306 y 307:** Libero, proyecto Mendoza, cobradas el 29/05/2026 con dos recibos.
- [x] **6. E.R.A. 00003-00000514:** ND A de $ 24.000 pagada en la OP 632 (duplicado anulado con reverso). Diferencia banco/OP $ 50.554,71 → «Para confirmar».
- [x] **7. Retenciones sufridas:** 2026 → 11 certificados PDF cargados (Ganancias 11408 / IIBB 11409, importe exacto de la planilla) y $ 22.183.967,39 en 11413 hasta que lleguen; 2024-25 → clasificadas como Tango (11408 $ 12.963.198,58 / 11409 $ 4.605.480,95 / 11413 $ 5.663.910,20; $ 470.842,87 de 8 recibos sin factura única quedan aparte). Pantalla nueva **Retenciones sufridas** con «Certificados a pedir» por cliente (menú Contabilidad). La reclasificación definitiva la confirma la contadora.
- [x] **8. 51 FE cobradas sin cobro identificado:** sin cambio de estado; 22 se pudieron identificar al armar las retenciones, quedan 29 ($ 98.262.617,58) en A revisar.
- [x] **9. 124 proveedores sin cuenta:** sin cambios, anotado como pendiente con Sole.
- [x] **10. ASUNTO IMPRESO FE 152:** recibo 18/11/2026 $ 46.400 conciliado con asiento; el control 11301 quedó solo con los $ 9.300.000 de apertura 2023 (+ $ 0,06 de redondeo previo).
- [x] **11. OMD FC 335:** crédito 26/11/2026 $ 9.558.000 + retención IIBB $ 243.000 (11409), cliente OMD, desvinculada de la FC 352.
- [x] **Nueva sección «Para confirmar»** en A revisar (4 temas: Hitcowork $ 1.000, Azar FC 250, FC 335/303/332, ERA OP 632).
- [x] **Control final:** `f-control.mjs` vuelve a dar los 6 saldos del paquete al centavo (deuda 19 / $ 21.868.142,41; cobranzas 12 / $ 65.414.266,40; DAK 8 / $ 64.799.999,99; Credicoop $ 53.563.637,60; impuestos vencidos sin cambio). Único cambio: «A revisar» recibidas 71 → 69 ($ 22.902.003,92 → $ 21.752.003,92) porque Ro marcó pagadas la FC 328 de Durand y la FC 250 de Azar en el paquete. Controles de cuadre: 9 ✅ / 12 🔴 (ahora ✅ «Facturas pagadas tienen OP» y «Cobradas sin asiento/fecha»); `npx tsc --noEmit` limpio.
- [ ] **Pendiente de Ro / la contadora (⬜):** ver `decisiones-pendientes.md`, punto 16 (retenciones definitivas, 8 recibos de Tango sin factura única, $ 1.000 Hitcowork, $ 50.554,71 ERA, FC 303/332, nombre de la cuenta 11413).


## Ítem 27 — Etapa 10: cierre de los «Para confirmar» y retenciones de La Matanza (23/12/2026)

Prompt: `docs/prompt_contaflow_etapa10-cierre.md`. Informe en `docs/control-paquete-2024-2026.md` (sección 0, con las tablas 0.1 a 0.3). Script: `scripts/etapa10/cor-cierre.mjs` (simula salvo `--aplicar`). Backup `etapa10-cierre`; commit y push por punto; todo con reverso.

- [x] **1. Hitcowork:** retención de Ganancias régimen 94 $ 111.648 (certificado 0000-2025-000057, PDF pendiente de adjuntar); $ 1.000 quedan como saldo de la factura («Diferencia a definir — no incluir en lotes»), visibles en la cuenta corriente; la factura se guarda en pesos. La deuda del paquete queda $ 1.000 por encima (explicado).
- [x] **2. Azar Matarrese:** pago anticipado del 02/11/2026 (FC 226, 249 y 250); texto «02/11/2025» corregido.
- [x] **3. E.R.A. OP 632:** retención de Ganancias $ 50.554,71 (certificado 00001-2026-00000118, régimen 94, base $ 2.594.905,71), neto $ 3.084.241,21, línea del extracto vinculada, asiento reversado/regenerado; entra en el SICORE de octubre.
- [x] **4. FE 303 y 332:** cliente LIBERO con reverso del asiento de venta y del recibo.
- [x] **5. 8 recibos de Tango ($ 470.842,87):** retenciones cargadas a nivel de recibo (sin asiento hasta asignar factura); lista con candidatas para Ro; totales 2024-25 iguales a la planilla (Ganancias $ 13.194.481,58 · IIBB $ 4.668.480,95 · sin identificar $ 5.840.470,07).
- [x] **6. La Matanza 2026:** 30 certificados (15 + 15) con su PDF; Ganancias $ 5.641.216,88 e IIBB $ 8.580.000,00 reclasificados de 11413 a 11408/11409; grupos de varias facturas con la OP asignada por orden; FC 151 y 156 anuladas sin cobro ni retención. «Certificados a pedir» ya no incluye La Matanza 2026.
- [x] **Control final:** `f-control.mjs` da los 6 saldos del paquete al centavo, salvo los $ 1.000 de Hitcowork (explicados). Controles de cuadre 9 ✅ / 12 🔴 (11301 sigue solo con los $ 9.300.000 de apertura + $ 0,06); `npx tsc --noEmit` limpio. «Para confirmar» quedó vacío.
- [ ] **Pendiente de Ro / la contadora (⬜):** ver `decisiones-pendientes.md`, punto 16 (PDF del certificado de Hitcowork y sus $ 1.000, factura de cada uno de los 8 recibos de Tango, 29 FE cobradas sin cobro identificado, nombre de la cuenta 11413).


## Ítem 28 — Etapa 11: ContaFlow se alimenta solo desde el Drive y reemplaza a n8n (29/12/2026)

Prompt: `docs/prompt_contaflow_etapa11.md`. Inventario de n8n en solo lectura (**no se tocó nada de n8n**): `docs/n8n-a-contaflow.md`. Guía corta: `docs/como-se-alimenta-contaflow.md`. Backup `etapa11-inicio`; pruebas sobre una **copia** de la base con PDFs reales y carpeta local de prueba; la base real no se modificó. Todas las tareas nuevas arrancan **apagadas**.

- [x] **1.1 Drive → ContaFlow a las 00:00:** corrida diaria (facturas): 2 cargadas con asiento (una NC total imputada sola), 5 a la Bandeja con motivo (NC parcial, importes que no suman, receptor distinto, confianza 50 %, proveedor nuevo), 1 duplicada sin cargar, archivos `CXP -` ignorados. Tarea programada "ContaFlow - Sincronizacion 00hs" instalada en esta PC (próxima corrida 30/12 00:00; con los interruptores apagados no hace nada).
- [x] **1.2 Comprobantes de pago:** 2 vinculados a su OP (uno con retención: carpeta del proveedor con OP + certificado), 1 sin vincular a la Bandeja; nunca marca pagada una factura solo por el comprobante.
- [x] **1.3 Carga manual = automática:** al aprobar en la Bandeja se genera el mismo asiento y se renombra en el Drive (avisa si falta la cuenta contable del proveedor).
- [x] **1.5 Estado de la conexión** (Drive / clave de Claude / tarea 00:00 / carpeta raíz) en rojo hoy: falta reconectar Google con permiso de escritura y cargar la clave de Claude (la actual es inválida).
- [x] **1.6 n8n → ContaFlow:** pantalla "Mails a enviar" y API para n8n (`GET /api/mails/pendientes`, `POST /api/mails/{id}/estado`, con clave); aviso de pago armado por ContaFlow (las retenciones a Sole, la solicitud de factura, los reclamos y el colaborador de Sofi se sacaron por ajuste de Ro: ver abajo); reglas del lote (CROSSLATAM, Libero, exclusiones desde 2027, orden por proyecto/fecha) y planilla CSV.
- [ ] **Pendiente (⬜):** banco de cada proveedor en el maestro (para el total por banco del lote).
- [x] **Bloques 2 a 10 del prompt:** se hicieron después; ver el **Ítem 29** (puntos 1 a 20 de la reunión del 29/12).
- Controles de cuadre sobre la base real: 10 ✅ / 11 🔴, sin cambios por Etapa 11 (no se tocó la base real). `npx tsc --noEmit` limpio.

### Ajustes de Ro al reemplazo de n8n (29/12/2026) — `docs/prompt_contaflow_etapa11-ajustes-n8n.md`
Backup `etapa11-ajustes`; commit y push por punto; no se tocó nada de n8n. Probado sobre una copia de la base con una carpeta local de prueba.
- [x] **Comprobantes atados al lote:** al aprobar un lote ya se ve la retención y el **neto a pagar por proveedor** (mismo cálculo que la ejecución: 4 de 4 coinciden al centavo); al ejecutarlo se buscan solo los comprobantes de sus OP (00:00 + botón "Buscar comprobantes ahora"); el lote muestra "comprobantes 3 de 4" y queda "comprobantes completos" (probado: 4 de 4). Sin un lote ejecutado esperando, la corrida no hace nada; un comprobante sin OP de lote va a la Bandeja (3 de prueba).
- [x] **Retenciones para Sole:** se sacaron el Excel automático, la copia a `Downloads\RETENCIONES`, el mail, el interruptor y los parámetros. Nueva pantalla **Contabilidad → Retenciones practicadas** (mes y quincena, proveedor, CUIT, factura, OP, fecha de pago, base, régimen, importe, certificado, enlaces a certificado / OP / comprobante / factura, totales y Excel a pedido). Probado con un usuario contador: ve todo y no puede modificar (lotes, comprobantes, proveedores y configuración devuelven 403).
- [x] **Siguen en n8n:** solicitud mensual de factura, reclamos y colaborador de Sofi: se sacaron generadores, tipos de mail, interruptores y columnas (`solicitud_factura`, `solicitud_hasta`). Queda la regla de lotes `excluir_lote_desde` (Sheila y Ali Néstor desde 2027). El alta de proveedor nuevo desde la Bandeja se queda.
- Alícuota: la mayoría de las retenciones históricas la tienen en 0 (se importaron sin ella): la pantalla muestra "—".

## Ítem 29 — Etapa 11: reunión del 29/12/2026 (bloques 1 a 10) y cierre

Prompts: `docs/prompt_contaflow_etapa11.md`, `docs/prompt_contaflow_etapa11-ajustes-n8n.md` y `docs/prompt_contaflow_etapa11-cierre.md`. Una **copia de la base** para cada prueba (variable `CONTAFLOW_DB`), backup antes de cada bloque en `backups/` (`etapa11-inicio`, `etapa11-ajustes`, `etapa11-bloque7`, `etapa11-bloque8`, `etapa11-cierre-cobro-fc356`, …), commit y push por punto, y los datos de prueba se borraron al terminar. **No se tocó nada de n8n.**

Leyenda: ✅ probado en pantalla · ⚠️ parcial (dice qué falta) · ⬜ pendiente.

### Bloque 1 — Cómo se alimenta ContaFlow (punto 6 de la reunión)
| Punto | Estado | Cómo probarlo |
|---|---|---|
| 1.1 Facturas de proveedores desde el Drive a las 00:00 | ⚠️ probado con carpeta local de prueba | **Configuración → Google Drive y tareas**: "Sincronizar ahora" sobre una carpeta de prueba con facturas. Ver las cargadas con asiento, las que van a la **Bandeja** con el motivo y el resumen del dashboard. Falta reconectar Google con permiso de escritura (para renombrar con "CXP-") y cargar una clave de Claude válida; hoy la conexión figura en rojo. |
| 1.2 Comprobantes de pago desde el Drive, atados al lote ejecutado | ✅ | Aprobar y ejecutar un lote, soltar el comprobante en la carpeta del proveedor y sincronizar: se vincula a su OP; nunca marca pagada una factura solo por el comprobante. |
| 1.3 Carga manual = carga automática | ✅ | **Bandeja de revisión**: aprobar una factura genera el mismo asiento que la carga automática. |
| 1.4 Extracto y ARCA siguen por archivo | ✅ | **Extractos bancarios** e **Importar ARCA (cruce)** como siempre. |
| 1.5 Estado de la conexión | ✅ | **Google Drive y tareas** muestra Drive / clave de Claude / tarea de las 00:00 / carpeta raíz. |
| Banco de cada proveedor en el maestro (total por banco del lote) | ⬜ | Hoy la planilla del lote dice "SIN BANCO". |

### Bloque 1.6 — ContaFlow reemplaza a n8n (n8n solo envía mails) y ajustes de Ro
| Punto | Estado | Cómo probarlo |
|---|---|---|
| Pantalla **Mails a enviar** y API para n8n (`GET /api/mails/pendientes`, `POST /api/mails/{id}/estado`, con clave) | ✅ | **Configuración → Mails a enviar** (menú lateral, al final); con la clave de `.env.local` llamar a la API. |
| Aviso de pago armado por ContaFlow, con el formato de los mails de Ro | ✅ | Ejecutar un lote en la copia y mirar el mail generado. |
| Interruptores apagados al nacer cada tarea | ✅ | **Configuración**: todos en "apagado". Ro los prende cuando apague el flujo equivalente de n8n. |
| Retenciones para Sole: pantalla en vez de Excel y mail | ✅ | **Contabilidad → Retenciones practicadas** (mes y quincena, solo lectura). |
| Solicitud de factura, reclamos y colaborador de Sofi | ✅ siguen en n8n | Se sacaron de ContaFlow (generadores, interruptores y columnas). |

### Bloques 2 a 10 — puntos 1 a 20 de la reunión del 29/12
| # | Punto | Estado | Cómo probarlo |
|---|---|---|---|
| 1 | Facturas emitidas: filtro por período y vencimiento tomado de la factura | ✅ | **Facturas Emitidas**: filtro año / mes / desde-hasta. 271 vencimientos salieron del PDF; 96 se calcularon con el plazo del acuerdo o del cliente y llevan la marca "calculado". |
| 2 | Dashboard sin "Flujo neto operativo" ni "Flujo operativo contable" | ✅ | **Dashboard**: ya no están los dos gráficos. |
| 3 | Días de vencida en facturas recibidas y en cuentas por cobrar | ✅ | **Facturas Recibidas** y **Cuentas corrientes**: columna "Días de vencida" y filtro al día / 1-30 / 31-60 / 61-90 / más de 90. |
| 4 | Próximos vencimientos con horizonte elegible | ✅ | **Dashboard → Próximos vencimientos**: desplegable 7 / 15 / 30 / 60 / 90 días; la lista y los totales cambian. |
| 5 | Navegación: "Inicio" y "Volver a…" en todo el sistema | ✅ | Abrir un extracto: migas de pan Inicio › Tesorería › Extractos bancarios › Detalle y botón "Volver a extractos bancarios". Nueve pantallas que no tenían menú lateral ahora lo tienen. |
| 6 | Cómo se alimenta ContaFlow | ⚠️ | Ver Bloque 1. |
| 7 | Centros de costo (maestro, por defecto en el proveedor, reportes) | ✅ (con 452 facturas por definir) | **Proveedores → Centros de costo**: maestro, centro por defecto del proveedor y filtros en Facturas Recibidas, P&L y Presupuesto. **30/12:** unificados Viáticos, Lucas Jinkis y Barreda (los nombres viejos quedan como alias y cada cambio queda registrado; se deshace con `scripts/etapa11/p2-centros-costo.mjs --revertir`); Viáticos Comerciales y VB - … siguen separados. De las 615 facturas sin centro, **163 se asignaron por historial del proveedor** (≥ 80 % en el mismo centro, marcadas «por historial») y **452 quedan sin centro y marcadas «A revisar»** (309 de proveedores con varios centros, 143 sin historial), con filtro en **A revisar → Facturas recibidas sin centro de costo**. Falta: que Ro defina esos 452 (o el centro por defecto de cada proveedor); la hoja propone además unir Varios/VARIOS, no se aplicó (`docs/decisiones-pendientes.md`, sección 18). El presupuesto sigue sin cargarse por centro y los ingresos no tienen centro. |
| 8 | Retenciones sufridas: filtro por período y totales | ✅ | **Retenciones sufridas**: año / mes / desde-hasta; los totales siguen el filtro. |
| 9 | Asientos con filtros tipo Excel en cada columna | ✅ | **Asientos**: botón de filtro en cada título (lista con buscador, rango de fechas e importes, varias columnas a la vez, "Quitar filtros"). El mismo componente (`TablaFiltrable`) está en facturas recibidas y emitidas, retenciones y comisiones. |
| 10 | Dashboard comercial: proyectado vs real por cliente, gastos y período | ✅ | **Dashboard Comercial**: sección por cliente con período; clic en un cliente para ver acuerdos y facturas. El proyectado sale solo de los acuerdos cargados. |
| 11 | Clientes comerciales | ✅ | **Comercial → Clientes comerciales**: acuerdos, comercial, facturado, cobrado, saldo y proyectado vs real. **30/12:** Miniguías no es mensual: Miniguías 2025 (OC 00293, $ 12.000.000 + IVA total, hasta el 03/11/2025) y Miniguías 2026 (orden 00009/26, $ 2.800.000 + IVA, mayo a julio) quedaron como acuerdos por importe total, finalizados; las facturas son de Libero y están en las notas, no como emitidas de IT Click. Ya no aparecen los $ 144 M: el proyectado de acuerdos de Libero en 2027 pasó de $ 180 M a $ 36 M. Los acuerdos por importe total se reparten entre los meses de su vigencia (campo nuevo «Importe total del acuerdo»). |
| 12 | Top vendedores desplegable con lo cobrado mes a mes | ✅ | **Dashboard Comercial → Top vendedores**: clic en un vendedor. |
| 13 | Sacar el cartel "Comisiones vendedores" | ✅ | Ya no aparece en el dashboard comercial. |
| 14 | Acuerdos solo en PDF con diseño propio | ✅ | **Acuerdos → Descargar acuerdo (PDF)**; ya no hay Word. (El texto de "Contacto" se corta si es muy largo.) |
| 15 | Comisiones con filtros y período mes a mes | ✅ | **Comisiones**: filtros en los títulos, año / mes, cobrado mes a mes. |
| 16 | Vencimientos con columna "Concepto" | ✅ | **Vencimientos**: columna Concepto (Proveedor / Impuesto / Seguro / Servicio / Otro) filtrable; si es Proveedor, el clic abre su cuenta corriente, también desde el calendario. Los 101 existentes quedaron como "Impuesto". |
| 17 | Presupuesto siempre en formato budget de Time Out, con filtro por proyecto | ✅ | **Presupuesto**: solo el budget de Time Out, filtro por proyecto (ingreso y costo del mismo proyecto juntos), por centro de costo, mes o año y "Ver mes a mes". Ya no se carga por cuenta contable. |
| 18 | Cash Flow: proyección 100 % la de Mari y Real recién al terminar el mes | ✅ | **Cash Flow**: la columna Real aparece desde el 1.º del mes siguiente. **30/12:** se cargó la planilla real de Mari («Proyección Económica 2027 - Comercial - LD.xlsx», sin tocar el archivo) como proyección 2027 del Cash Flow y como proyectado de Dashboard comercial y Clientes comerciales (en 2027 el Real figura «—» hasta que termine cada mes). Comparación al peso por mes y total de ingresos, costos y neto: **diferencia $ 0,00** (`docs/cashflow-proyeccion-2027.md`, con las observaciones de la planilla: texto «o» en Volf/noviembre, fila Sueldo Gte. Comercial sin total, clientes VB y MatchMedia sin match). La planilla no trae saldos de caja: el saldo arranca en 0. |
| 19 | Clic en cada fila: detalle del real y de la proyección | ✅ | **Cash Flow**: clic en un importe muestra los comprobantes (real) o las filas del Excel (proyección). |
| 20 | Multiempresa | ✅ | **Sistema → Empresas** + selector «Empresa» arriba de «Inicio». Una base y una carpeta de archivos por empresa; IT Click = empresa 1 con todos sus datos, sin cambios. Probado con una empresa vacía (ver Bloque 10 abajo y `docs/multiempresa.md`). |
| 21 | Banco de cada proveedor (pendiente 7 de la sección 17) | ✅ | **Proveedores**: el banco sale de los 3 primeros dígitos del CBU según la tabla oficial del BCRA (`src/lib/bancos-bcra.ts`, Com. «B» 13179). 163 proveedores con banco, ninguno con CBU y sin banco; 000… = Billetera virtual (CVU), alias = Alias (sin CBU). CBU de Cubic Post, Villarreal y Dalceggio actualizados del maestro del paquete. Comparación con el paquete: 0 diferencias de banco (`docs/bancos-proveedores.md`). Los proveedores nuevos se completan solos y la planilla del lote ya no dice «SIN BANCO» donde hay CBU (solo en los 5 sin CBU). |

### Cierre 1 — Cobro de la FC 356 de MDA (29/12/2026)
- [x] **Recibo RC-2026-000108** por $ 7.617.343,40 (cheque de terceros Banco Macro N° 261223665) + retención de Ganancias **certificado N° 10545 por $ 126.656,60** (cuenta 11408, PDF en `facturas-pdf/paquete/Retenciones_Cobros_2026/`). La FC 356 ($ 7.744.000) quedó **cobrada el 29/12/2026**; la comisión del comercial la tomó sola (4 % sobre $ 6.400.000 = $ 256.000).
- [x] **Asiento (borrador, como el resto de los cobros del paquete):** Debe 11121 Valores a Depositar $ 7.617.343,40 y 11408 $ 126.656,60; Haber 11301 $ 7.744.000. La cuenta de valores a depositar **ya existía** en el plan (11121): no se inventó ninguna.
- [x] **Cliente MDA:** ya tenía el CUIT 30-70920767-5 y no estaba duplicado.
- [x] **Cheque en cartera:** **Tesorería → Tratamiento cheques** lo muestra como "Recibido · RC-2026-000108", **En cartera**. Cuando se cargue el extracto de diciembre y aparezca el crédito de $ 7.617.343,40, el detalle del extracto propone "Registrar depósito" (cartera → banco: Debe 11154 Banco, Haber 11121); se confirma con un clic y se puede deshacer desconciliando la línea. Probado en la copia con una línea de extracto de prueba (propuesta, depósito, doble depósito rechazado, reverso).
- [x] **Controles:** las cobranzas pendientes bajaron de $ 65.414.266,40 (12 facturas) a **$ 57.670.266,40 (11 facturas)**, igual que el paquete actualizado. Retenciones 2026: **Ganancias $ 7.957.713,97 = planilla 09 al centavo** (con la de MDA); IIBB con certificado $ 10.146.655,90 = planilla, más $ 243.000 que informó Ro (recibo RC-2026-000105, sin certificado todavía). Ver `docs/control-paquete-2024-2026.md` (sección «Actualización del 29/12/2026»).
- [ ] **Del paquete actualizado queda sin cargar (no estaba en el pedido):** 23 facturas recibidas nuevas del CxP (sueldos y honorarios de diciembre, etc.), la NC de Ali Néstor (FC 114), los pagos de impuestos del 29/12 (Anticipo Ganancias 2025 y SICORE 1.ª quincena) y los lotes programados del 05/01 y 07/01/2027. Por eso la sección 1 del control («Deuda con proveedores») figura en 🔴: el paquete trae 41 facturas pendientes por $ 65.002.638,89 y ContaFlow 20 por $ 21.869.142,41.

- **Controles de cuadre sobre la base real (30/12/2026, `node scripts/run-controles.mjs`): 10 ✅ / 11 🔴, igual que antes del cierre.** Siguen en verde banco = extracto, asientos balanceados, cajas, Cash Flow real y «Recibos de cobro con asiento y con factura cobrada con fecha (comisión calculada)» (incluye el RC-2026-000108). Los 11 en rojo son los de siempre (OPs sin conciliar, diferencias con ARCA, facturas sin asiento por proveedores sin cuenta contable, saldos 21101 y 11301 contra pendientes, etc.) y están explicados en `docs/decisiones-pendientes.md`. `npx tsc --noEmit` limpio.

### Pendientes 2 a 5 (respuestas de Ro, 30/12/2026)
- [x] **Backups antes de cada punto:** `backups/contaflow-etapa11-pendientes-2026-12-30-21-20.db`, `…-pend-p2-…`, `…-pend-p3-…` y `…-pend-p4-…` (integridad ok). Todo con reverso (`scripts/etapa11/p1…p4 --revertir`); no se tocaron las carpetas de Downloads.
- [x] **Controles al final:** `node scripts/run-controles.mjs` → **10 ✅ / 11 🔴, igual que antes**; `node scripts/etapa10/f-control.mjs` → `docs/.control-tablas.md` **idéntico al de antes** (ningún saldo cambió).

### Drive: carpeta madre y detección del año (pedido de Ro, 31/12/2026)
- [x] **Backup antes:** `backups/contaflow-carpeta-madre-2026-12-31-16-15.db` (integridad ok). Migración incremental (columna `drive_archivos_vistos.modificado`, tabla `drive_documentos`, columna `vencimientos_fiscales.archivo_path`, parámetros nuevos, tarea `drive_documentos` que arranca apagada).
- [x] **Una sola carpeta madre por empresa** en Configuración → Google Drive y tareas. Si había carpetas viejas, la pantalla propone la madre que las contiene y pide confirmación (probado: propuesta y confirmación en pantalla). Hasta confirmar siguen valiendo las carpetas viejas.
- [x] **Detección del año:** busca la carpeta con el año de 4 dígitos en el nombre; del 1 al 31 de enero revisa también el año anterior; sin la carpeta del año no da error, sigue con la anterior y avisa en el Inicio «No se encontró la carpeta 2027 en el Drive» (el aviso se borra solo cuando aparece). Configuración muestra año, facturas, pagos, ventas, impuestos y legal detectados.
- [x] **Subcarpetas por nombre** (sin número, mayúsculas ni tildes): Facturas de Proveedores · Pago de Proveedores/Comprobantes · Facturación/Ventas · Impuestos · Legal/Societario. Las no reconocidas se muestran y se asignan a mano por año.
- [x] **Solo lo nuevo:** id + fecha de modificación de cada archivo; la misma factura (CUIT + tipo + PV + número) no se carga dos veces aunque esté en dos carpetas.
- [x] **Ventas / Impuestos / Legal:** el PDF de venta se vincula solo a su factura emitida por número (con FC/NC y letra para desempatar; si no existe, Bandeja, nunca se crea); Impuestos y Legal van a **Bandeja → Documentos del Drive** para confirmar (DDJJ o vencimiento por impuesto y período; Legajo de la empresa).
- [x] **Prueba** (`node scripts/etapa11/test-carpeta-madre.mjs` con copia de la base y carpeta local con 2026 y 2027): 37 comprobaciones OK — enero procesa los dos años; febrero solo 2027; sin la carpeta 2027 sigue con 2026 y avisa (en enero y en marzo); nombres en mayúsculas/sin tildes se reconocen; «Tributos y balances» se asigna a mano; duplicado entre carpetas; segunda corrida sin archivos nuevos; migración desde las carpetas viejas. Verificado en pantalla: Configuración, Bandeja y aviso del Inicio.
- [ ] **No probado con el Drive real** (Google sigue sin reconectar con permiso de escritura); lo que se probó es la lógica con la carpeta local de prueba. La lectura de PDF de ventas es **por el nombre del archivo** (no con la API de Claude); si el nombre no trae el número va a la Bandeja.

### Bloque 10 — Multiempresa (punto 20)
- [x] **Opción elegida: una base de datos por empresa** (no `empresa_id` en todas las tablas): `contaflow.db` queda como empresa 1 sin migrar un solo dato; cada empresa nueva tiene su propia base y su propia carpeta de archivos. Plan, motivo, vuelta atrás y limitaciones: `docs/multiempresa.md`.
- [x] **Backup antes de empezar:** `backups/contaflow-etapa11-bloque10-multiempresa-2026-12-30-00-36.db` (integridad ok); `backup-rapido.mjs` ahora respalda también las empresas nuevas.
- [x] **Selector de empresa** arriba de «Inicio»; usuarios con acceso a una o a varias empresas (**Sistema → Empresas → Usuarios con acceso**; sin accesos cargados, un usuario entra solo a IT Click como hasta ahora). El cambio de empresa solo se acepta si el usuario tiene acceso, y quitar un acceso rige enseguida.
- [x] **Separado por empresa:** facturas, proveedores, clientes, bancos, asientos, plan de cuentas, parámetros e interruptores, PDF y archivos (carpeta propia), legajos, firma, token y carpeta de Drive, encabezado de los PDF (razón social, CUIT, domicilio, firmante) y la tarea de las 00:00.
- [x] **IT Click = empresa 1 con todo lo actual:** `f-control.mjs` da **exactamente lo mismo** antes y después (el archivo de control no cambió) y `run-controles.mjs` sigue en 10 ✅ / 11 🔴.
- [x] **Prueba con una empresa vacía** (`scripts/etapa11/b10-prueba-aislamiento.mjs` sobre una copia + pantalla con usuarios de prueba): no ve nada de IT Click (facturas, proveedores, clientes, bancos, asientos, PDF, Drive); lo que se cargó en ella (proveedor, cliente, factura con asiento y PDF) no aparece en IT Click; un contador sin acceso no puede entrar. La empresa de prueba y los usuarios de prueba se eliminaron.
- [ ] ⚠️ **Límites (ver `docs/multiempresa.md` §8):** n8n (mails e ingesta) no se tocó y sigue atendiendo solo a IT Click; las claves de Claude y la aplicación de Google son de toda la instalación; los backups tienen que restaurarse juntos (base de IT Click + `datos/empresas/`); la carpeta de una empresa eliminada se borra al reiniciar la aplicación.
