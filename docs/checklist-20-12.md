# Checklist de aceptación — ContaFlow al 20/12/2026

> Actualizado el 11/12/2026. Criterio: **✅ solo si se probó en pantalla** (navegador, con usuario real de la app). Lo que antes estaba marcado "Hecho" sin esa prueba pasa a **⬜ Sin probar en pantalla**: puede funcionar, pero no está verificado.

---

## ¿Cómo probar?

Levantar la app (`npm run dev`), loguearse como admin (y como contador para las restricciones), y seguir el caso de prueba de cada ítem.

---

| # | Ítem | Estado | Cómo probarlo / qué se probó |
|---|------|--------|------------------------------|
| 1 | Todo lo del dashboard lleva a su origen | ⬜ Sin probar en pantalla | Clic en cada tarjeta del dashboard: Ventas→/facturas-emitidas, Ingresos/Egresos banco→/extractos, Cobros 7d→facturas con filtro, Saldo total→/bancos. Solo se verificó que el dashboard carga. |
| 2 | Bancos: tarjeta por banco, datos de la cuenta con PDF, extracto filtrable por mes | ⬜ Sin probar en pantalla | /bancos → tarjetas por banco → entrar a una → CBU/alias/cuenta. En el extracto elegir un mes. |
| 3 | Conciliar una línea genera su asiento | ⬜ Sin probar en pantalla | Extracto → marcar línea como conciliada → /asientos del mes → asiento tipo "conciliacion_bancaria". Requiere `cuenta_contable_id` en la cuenta bancaria y en la línea. |
| 4 | Lote: armar → enviar a aprobar → aprobar (sacando factura) → ejecutar → ver OPs → legajo → archivo banco | ✅ Probado en pantalla 11/12 | Ver detalle abajo ("Prueba del circuito de lotes"). Legajo PDF y archivo banco se descargaron y validaron por contenido (PDF válido de 16 KB; CSV con neto, retención y Nº de OP); **no se abrieron visualmente**. |
| 5 | Las NC no aparecen como pago y una línea por proveedor | ⬜ Sin probar en pantalla | Crear un lote → NC como "NC a favor", una línea por proveedor. En la prueba del 11/12 se armó un lote sin NC. |
| 6 | OP manual con retención régimen 94 y PDF con datos impositivos | ⬜ Sin probar en pantalla | /ordenes-pago → Nueva OP → proveedor con CBU y condición Ganancias → retención → PDF. (La retención de Ganancias sí se calculó y guardó al ejecutar un lote: ver ítem 4.) |
| 7 | Rendición en efectivo → OPE → egreso en fondo fijo | ⬜ Sin probar en pantalla | /rendiciones → nueva rendición en efectivo → aprobar → /fondo-fijo muestra el egreso. |
| 8 | Fondo fijo por moneda con saldos correctos | ⬜ Sin probar en pantalla | /fondo-fijo → ARS $561.250 (Time Out $136.250 + Control Mari $425.000) y USD 19. **Ojo:** el control de cuadre marca diferencias en las 4 cajas (ver más abajo). |
| 9 | Facturas anuladas por NC y estado "rechazada" | ⬜ Sin probar en pantalla | /facturas-recibidas → nueva NC con "Imputa a factura" → la original queda "Anulada (NC)". |
| 10 | Maestro de proveedores con columnas y exclusiones | ⚠️ Parcial | Probado: se ven las columnas Código·Razón Social·CUIT·Servicio·CBU·Estado. Sin probar: drawer con condición Ganancias y certificado de exclusión. |
| 10b | Proveedores: filtro "Sin cuenta contable" y asignar cuenta regenera el asiento | ✅ Probado en pantalla 11/12 | /proveedores → botón "Sin cuenta contable (58)" → editar proveedor → "Cuenta contable (gastos)" → Guardar: se generó el asiento de compra (Debe cuenta del proveedor / Haber 21101). Al volver a "Sin asignar" el asiento se borra. Se revirtió el dato de prueba. |
| 11 | Libro Diario, IVA Ventas/Compras, Mayores y Sumas y saldos | ⬜ Sin probar en pantalla | /asientos → Libro Diario, Libro Mayor, Sumas y Saldos (Excel). /libro-iva. |
| 12 | Reporte ARCA contra contabilidad y exportable a Excel | ⬜ Sin probar en pantalla | /conciliacion → "Reporte CAE (Excel)" → 5 hojas. |
| 13 | Calendario de impuestos y liquidación borrador | ⬜ Sin probar en pantalla | /vencimientos (lista y calendario). /impuestos-servicios (DDJJ y liquidaciones). |
| 14 | Recibos de cobro | ⬜ Sin probar en pantalla | /recibos → Nuevo recibo → cliente → facturas pendientes → Emitir → asiento y factura "cobrada". |
| 15 | Permisos de lotes por usuario y usuario contadora | ✅ Probado en pantalla 11/12 | Ver detalle abajo. Se corrigieron tres fallas: el contador estaba bloqueado por rol y no se le podían asignar permisos, la sesión no llevaba los permisos y los botones solo miraban si era admin. |
| 16 | Tarjeta corporativa | ⬜ Sin probar en pantalla | /tarjetas → tarjetas con barra de uso; nueva tarjeta; registrar gasto; match con factura. |
| 17 | Asientos: todos los movimientos tienen asiento, debe = haber | ⚠️ Parcial | `node scripts/run-controles.mjs`: 1.279 asientos balanceados (verde). **No todos los movimientos tienen asiento:** 355 facturas recibidas (proveedores sin cuenta contable) quedan pendientes de imputar. No se revisó en pantalla /asientos. |
| 18 | Backup diario con script probado | ⬜ Sin probar en esta revisión | `scripts/backup-contaflow.ps1`; ver docs/backup-diario.md. El 11/12 se hicieron backups manuales (`backups/contaflow-2026-12-09_16-32.db`, `backups/contaflow-pre-test-lotes-2026-12-11-23-20.db`). Pendiente: configurar en la PC de producción. |
| 19 | Controles de cuadre | 🔴 12 rojos de 16 | Ver tabla de rojos más abajo (cada uno con su explicación). |
| 20 | Todo subido a GitHub | ✅ Verificado | `git push` a `master` al día (último commit al cierre: ver "Commits"). |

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
| 11 | Libros | ⬜ Sin probar | No llegó a probarse en este sprint. |
| 12 | Reporte ARCA | ⬜ Sin probar | Idem. |
| 13 | Vencimientos / impuestos | ⬜ Sin probar | Idem. |
| 14 | Recibos de cobro | ⬜ Sin probar | Idem. |
| 16 | Tarjeta corporativa | ⬜ Sin probar | Idem. |

**Otros puntos del sprint**
- Reglas de conciliación cargadas (comisiones 42701, impuesto 42731, SIRCREB 11424 contra 11154) y probadas.
- Fondo fijo: saldo inicial + fecha por caja, editable (solo admin); el control de cuadre lo usa. **No se cargaron importes**: las 4 cajas siguen en rojo hasta que los cargues.
- Ejecutar un lote genera el asiento de pago (Debe 21101 / Haber banco y 21410), en borrador como los históricos.
- Pestañas del lote: Vigentes / Aprobados / Ejecutados / Rechazados.
- Extracto #2: el saldo inicial real es **$38.879.592,13** (el 38.879.292,13 era el saldo después del primer movimiento de $300, mal tipeado). Reimportar el mismo período avisa y deja reemplazar. El extracto #2 sigue en la base con el valor erróneo hasta que lo reimportes.

**Observaciones abiertas**: la importación no actualiza `saldo_actual` del banco; el pago manual de OP genera asiento "confirmado" (lote e históricos, "borrador"); las reglas no cubren IVA ni percepción IIBB de comisiones; NC id 51 tiene neto 0 (se usa el total); `NEXTAUTH_URL` sigue apuntando a un túnel viejo.
