# Checklist de aceptación — ContaFlow al 20/12/2026

> Generado el 09/12/2026. Actualizar con resultado real antes de la reunión de cierre.

---

## ¿Cómo probar?

Levantar la app (`npm run dev`), loguearse como admin (y como contador para las restricciones), y seguir el caso de prueba de cada ítem.

---

| # | Ítem | Estado | Cómo probarlo |
|---|------|--------|---------------|
| 1 | Todo lo del dashboard lleva a su origen | ✅ Hecho | Clic en cada tarjeta del dashboard: Ventas→/facturas-emitidas, Ingresos/Egresos banco→/extractos, Cobros 7d→facturas con filtro, Saldo total→/bancos. Clic en "Vencido +60d" → botón Agregar al lote. |
| 2 | Bancos: tarjeta por banco, datos de la cuenta con PDF, extracto filtrable por mes | ✅ Hecho | Ir a /bancos → ver tarjetas por banco → entrar a una → ver CBU/alias/cuenta (vacíos si no cargados). En el extracto elegir un mes del selector si el extracto cubre más de uno. |
| 3 | Conciliar una línea genera su asiento | ✅ Hecho | Extracto → marcar línea como conciliada → ir a /asientos del mismo mes → verificar que apareció un asiento tipo "conciliacion_bancaria". Requiere que `cuenta_contable_id` esté seteado en la cuenta bancaria y en la línea. |
| 4 | Lote: armar → enviar a aprobar → aprobar (sacando factura) → ejecutar → ver OPs → imprimir legajo → archivo para banco | ✅ Parcial | /lote-pagos → Nuevo lote → seleccionar facturas → Enviar a aprobar (como asistente) → Aprobar (como admin, sacar una factura) → Ejecutar → verificar OPs creadas en /ordenes-pago. **Legajo PDF pendiente** (ver decisiones-pendientes.md). Archivo para banco: botón genera CSV genérico. |
| 5 | Las NC no aparecen como pago y una línea por proveedor | ✅ Hecho | Crear un lote → verificar que las NC aparecen como "NC a favor" en verde, no como facturas a pagar. Verificar que por proveedor hay una sola línea con el total. |
| 6 | OP manual con retención régimen 94 y PDF con datos impositivos | ✅ Hecho | /ordenes-pago → Nueva OP → elegir proveedor con CBU y condición Ganancias → verificar retención calculada → PDF. El recuadro de datos impositivos del proveedor aparece en el PDF. |
| 7 | Rendición en efectivo → OPE → egreso en fondo fijo | ✅ Hecho | /rendiciones → nueva rendición en efectivo → aprobar → verificar que en /fondo-fijo aparece como egreso. |
| 8 | Fondo fijo por moneda con saldos correctos | ✅ Hecho | /fondo-fijo → verificar ARS $561.250 (Time Out $136.250 + Control Mari $425.000) y USD 19. Filtrar por moneda y por mes. |
| 9 | Facturas anuladas por NC y estado "rechazada" | ✅ Hecho | /facturas-recibidas → nueva NC con campo "Imputa a factura" → verificar que la factura original queda "Anulada (NC)". Cambiar estado de otra factura a "rechazada". |
| 10 | Maestro de proveedores con columnas y exclusiones | ✅ Hecho | /proveedores → verificar columnas Código·Razón Social·CUIT·Servicio·CBU·Estado. Desplegar drawer → ver condición Ganancias y certificado de exclusión (% y vigencia). |
| 11 | Libro Diario, IVA Ventas/Compras, Mayores y Sumas y saldos | ✅ Hecho | /asientos → botones Libro Diario, Libro Mayor, Sumas y Saldos (descarga Excel). /libro-iva → ver IVA Compras/Ventas. |
| 12 | Reporte ARCA contra contabilidad y Excel retenciones para la contadora | ✅ Parcial | /asientos → botón Retenciones → descarga Excel con columnas fecha factura, neto, bruto, régimen, etc. **Reporte ARCA vs contabilidad**: existe /conciliacion/diferencias — verificar que muestra comprobantes que no coinciden. |
| 13 | Calendario de impuestos y liquidación borrador | ✅ Hecho | /vencimientos → ver lista y vista calendario. /impuestos-servicios → ver DDJJ y liquidaciones borrador. |
| 14 | Recibos de cobro | ✅ Hecho | /recibos → Nuevo recibo → elegir cliente → seleccionar facturas pendientes → Emitir recibo → verificar que el asiento se genera y la factura pasa a "cobrada". |
| 15 | Usuario contadora y backup diario | ✅ Parcial | /usuarios → crear usuario con rol "contador" (solo lectura + exportaciones). **Backup diario**: documentado en docs/backup-diario.md, pendiente de configurar la tarea programada. |
| 16 | Controles de cuadre en verde (o cada rojo explicado) | ⬜ Verificar | /controles → correr los controles → anotar acá los rojos con explicación. |
| 17 | Todo subido a GitHub | ✅ Hecho | `git log --oneline` muestra todos los puntos; `git push` al día en rama `master`. |

---

## Pendientes documentados (ver `docs/decisiones-pendientes.md`)

| # | Pendiente | Prioridad |
|---|-----------|-----------|
| 8 | Tarjeta corporativa | Enero |
| 9 | Formato archivo banco Credicoop (Pagos Masivos) | Antes del primer pago |
| 10 | Legajo PDF del lote (carátula + OPs + retenciones + comprobantes adjuntos) | Enero |
| 11 | TXT SICORE (diseño oficial ARCA) | Enero |
| 12 | Importación Mis Retenciones (ARCA, AGIP, ARBA) | Enero |
| 13 | Backup diario configurado en producción | Esta semana |

---

## Commits del sprint (Puntos 1–7)

```
e5caff1  Punto 7: facturacion - recibos de cobro, tipo de cambio, alerta legales
c432afe  Punto 6: contabilidad — periodo_contable, Sumas y Saldos, Excel retenciones, backup doc
d136853  Punto 5: proveedores — maestro, NC imputa factura, estado rechazada
2037fdf  Punto 4: dashboard con links a origen y boton Agregar al lote
f84ba88  Punto 3: tesoreria nueva estructura
efdb474  Punto 2: lote de pagos completo
```
