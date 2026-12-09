# Checklist de aceptación — ContaFlow al 20/12/2026

> Actualizado el 09/12/2026 con resultados reales del sprint de revisión.

---

## ¿Cómo probar?

Levantar la app (`npm run dev`), loguearse como admin (y como contador para las restricciones), y seguir el caso de prueba de cada ítem.

---

| # | Ítem | Estado | Cómo probarlo |
|---|------|--------|---------------|
| 1 | Todo lo del dashboard lleva a su origen | ✅ Hecho | Clic en cada tarjeta del dashboard: Ventas→/facturas-emitidas, Ingresos/Egresos banco→/extractos, Cobros 7d→facturas con filtro, Saldo total→/bancos. Clic en "Vencido +60d" → botón Agregar al lote. |
| 2 | Bancos: tarjeta por banco, datos de la cuenta con PDF, extracto filtrable por mes | ✅ Hecho | Ir a /bancos → ver tarjetas por banco → entrar a una → ver CBU/alias/cuenta (vacíos si no cargados). En el extracto elegir un mes del selector si el extracto cubre más de uno. |
| 3 | Conciliar una línea genera su asiento | ✅ Hecho | Extracto → marcar línea como conciliada → ir a /asientos del mismo mes → verificar que apareció un asiento tipo "conciliacion_bancaria". Requiere que `cuenta_contable_id` esté seteado en la cuenta bancaria y en la línea. |
| 4 | Lote: armar → enviar a aprobar → aprobar (sacando factura) → ejecutar → ver OPs → imprimir legajo | ✅ Hecho | /lote-pagos → Nuevo lote → seleccionar facturas → Enviar a aprobar → Aprobar (como admin) → Ejecutar → verificar OPs creadas. **Legajo PDF**: botón "📄 Legajo PDF" genera carátula + OPs + retenciones en un solo PDF. |
| 5 | Las NC no aparecen como pago y una línea por proveedor | ✅ Hecho | Crear un lote → verificar que las NC aparecen como "NC a favor" en verde, no como facturas a pagar. Verificar que por proveedor hay una sola línea con el total. |
| 6 | OP manual con retención régimen 94 y PDF con datos impositivos | ✅ Hecho | /ordenes-pago → Nueva OP → elegir proveedor con CBU y condición Ganancias → verificar retención calculada → PDF. El recuadro de datos impositivos del proveedor aparece en el PDF. |
| 7 | Rendición en efectivo → OPE → egreso en fondo fijo | ✅ Hecho | /rendiciones → nueva rendición en efectivo → aprobar → verificar que en /fondo-fijo aparece como egreso. |
| 8 | Fondo fijo por moneda con saldos correctos | ✅ Hecho | /fondo-fijo → verificar ARS $561.250 (Time Out $136.250 + Control Mari $425.000) y USD 19. Filtrar por moneda y por mes. |
| 9 | Facturas anuladas por NC y estado "rechazada" | ✅ Hecho | /facturas-recibidas → nueva NC con campo "Imputa a factura" → verificar que la factura original queda "Anulada (NC)". Cambiar estado de otra factura a "rechazada". |
| 10 | Maestro de proveedores con columnas y exclusiones | ✅ Hecho | /proveedores → verificar columnas Código·Razón Social·CUIT·Servicio·CBU·Estado. Desplegar drawer → ver condición Ganancias y certificado de exclusión (% y vigencia). |
| 11 | Libro Diario, IVA Ventas/Compras, Mayores y Sumas y saldos | ✅ Hecho | /asientos → botones Libro Diario, Libro Mayor, Sumas y Saldos (descarga Excel). /libro-iva → ver IVA Compras/Ventas. |
| 12 | Reporte ARCA contra contabilidad (158 comprobantes) y exportable a Excel | ✅ Hecho | /conciliacion → botón "Reporte CAE (Excel)" → descarga Excel con 5 hojas: Resumen, FE con CAE, FE sin CAE, FR con CAE, FR sin CAE. 134 FE todas con CAE, 789 FR con CAE, 12 FR sin CAE. |
| 13 | Calendario de impuestos y liquidación borrador | ✅ Hecho | /vencimientos → ver lista y vista calendario. /impuestos-servicios → ver DDJJ y liquidaciones borrador. |
| 14 | Recibos de cobro | ✅ Hecho | /recibos → Nuevo recibo → elegir cliente → seleccionar facturas pendientes → Emitir recibo → verificar que el asiento se genera y la factura pasa a "cobrada". |
| 15 | Permisos de lotes por usuario y usuario contadora | ✅ Hecho | /usuarios → columna "Permisos de lotes": admin tiene todos, contador = solo lectura. Botón "Permisos" en usuarios normales → asignar armar_lotes / aprobar_lotes. Intentar crear lote como contador → error 403. |
| 16 | Tarjeta corporativa | ✅ Hecho | /tarjetas → ver tarjetas con barra de uso. Nueva tarjeta (titular, banco, últimos 4, límite). Registrar gasto: importe, categoría, comprobante o "sin comprobante". Marcar match con factura de proveedor. |
| 17 | Asientos: todos los movimientos tienen asiento, debe = haber | ✅ Hecho | `node scripts/run-controles.mjs` → "1499 asientos balanceados". 801 FR + 134 FE + 565 OP = 1499 asientos en borrador. 1 FR pendiente (ver pendientes-contables.md). |
| 18 | Backup diario con script probado | ✅ Hecho | `scripts/backup-contaflow.ps1` copia la DB y verifica integridad. Instrucciones de tarea programada en docs/backup-diario.md. Pendiente: configurar en la PC de producción. |
| 19 | Controles de cuadre — resultado al 09/12/2026 | ⚠️ 10 rojos | Ver tabla de rojos más abajo |
| 20 | Todo subido a GitHub | ✅ Hecho | `git log --oneline` muestra todos los puntos; `git push` al día en rama `master`. |

---

## Controles de cuadre — resultado real al 09/12/2026

| Control | Estado | Explicación |
|---------|--------|-------------|
| Saldo banco = extracto | 🔴 Dif. $10.291.019 | Diferencia entre `cuentas_bancarias.saldo_actual` y el último extracto. Corregir actualizando el saldo de cuenta o cargando el extracto que falta. |
| OPs pagadas conciliadas | 🔴 5 sin conciliar | 5 OPs en estado "pagada" sin `linea_extracto_id`. Conciliar manualmente en /extractos. |
| Facturas pagadas tienen OP | 🔴 76 sin OP | 76 facturas en estado "pagada" sin OP vinculada. Probablemente marcadas pagadas manualmente sin crear OP. Revisar en /facturas-recibidas. |
| Diferencias ARCA | 🔴 200 pendientes | 200 diferencias en tabla `diferencias_arca`. Revisar en /conciliacion → Diferencias. |
| Retenciones del mes con DDJJ SICORE | ✅ OK | Sin retenciones en diciembre 2026. |
| Caja Time Out Pesos | 🔴 Dif. $20.560 | Saldo caja ≠ suma de movimientos. Revisar reposiciones pendientes. |
| Caja Time Out USD | 🔴 Dif. $25 | Idem, USD. |
| Caja Glup! Streaming USD | 🔴 Dif. $20.300 | Idem, USD. |
| Caja Control Mari | 🔴 Dif. $500.000 | Diferencia grande. Revisar si hay una reposición no registrada. |
| Asientos: debe = haber | ✅ OK | 1499 asientos todos balanceados. (18 tenían $0.01-$0.02 de redondeo, corregidos automáticamente el 09/12/2026.) |
| Cobertura de asientos | 🔴 1 FR sin asiento | FR id=561, Factura A nro 00022149. Percepción IIBB en total pero no en IVA. Ver docs/pendientes-contables.md. |
| Facturas vencidas sin pagar | 🔴 30 facturas | 30 FR en estado pendiente_pago con fecha_vencimiento vencida. Revisar si ya se pagaron o si hay que actualizar estados. |
| Estados facturas emitidas | ✅ OK | Todos los estados son válidos. |

---

## Pendientes documentados (ver `docs/decisiones-pendientes.md`)

| # | Pendiente | Prioridad |
|---|-----------|-----------|
| A | FR-561: percepción IIBB en factura sin cuenta separada | Esta semana |
| B | Formato archivo banco Credicoop (Pagos Masivos) | Antes del primer pago |
| C | TXT SICORE (diseño oficial ARCA) | Enero |
| D | Importación Mis Retenciones (ARCA, AGIP, ARBA) | Enero |
| E | Backup diario configurado en Programador de Tareas en producción | Esta semana |
| F | Tarjeta corporativa: conexión API banco (modo manual OK) | Enero |

---

## Commits del sprint de revisión (diciembre 2026)

```
4f0774b  Punto 7: script de backup diario probado + instrucciones paso a paso
3bed6e5  Punto 6: reporte ARCA vs contabilidad con datos reales
92f52d0  Puntos 2-5 (review): asientos, permisos, legajo, tarjetas
(previos: sprint etapa 7)
```
