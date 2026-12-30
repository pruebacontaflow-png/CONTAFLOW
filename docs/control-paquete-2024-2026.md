# Control del paquete IT CLICK 2024-2026 vs ContaFlow

Fecha de control: 23/12/2026 · Fuente: `IT CLICK - Importacion ContaFlow\IT CLICK ContaFlow 2024-2026` (no se modificó nada de esa carpeta) · Alcance: IT Click, Time Out y Glup (Libero afuera de los saldos, pero sus filas del paquete se cargaron para que cuadren los controles; 2023 no se carga).

Las tablas de las secciones 1 a 8 las genera `node scripts/etapa10/f-control.mjs` leyendo el paquete y la base en vivo (se pueden volver a correr cuando se quiera). ✅ = coincide al centavo, 🔴 = difiere y se explica al lado.

**Resultado:** los 6 saldos de control de `00_LEEME_y_Control.xlsx` coinciden con ContaFlow al centavo (deuda a proveedores, cobranzas pendientes, DAK sin facturar, impuestos vencidos, saldo Credicoop, «A revisar» de recibidas y emitidas). De las 26 filas del resumen por año, 23 coinciden exacto y 3 difieren por motivos puntuales ya identificados comprobante por comprobante (sección 8). Tras las respuestas de Ro (sección 0) esos saldos **siguen coincidiendo**: el «A revisar» de recibidas pasó de 71 ($ 22.902.003,92) a 69 ($ 21.752.003,92) porque Ro marcó como pagadas la FC 328 de Durand ($ 1.140.000) y la FC 250 de Azar Matarrese ($ 10.000) en el paquete actualizado, y ContaFlow ahora trae el mismo estado.


## Actualización del 29/12/2026 (paquete actualizado por Ro)

El paquete se actualizó el 29/12: la FC 356 de MDA figura cobrada (OP 23665: cheque Macro $ 7.617.343,40 + retención de Ganancias N° 10545 $ 126.656,60). ContaFlow registró el recibo RC-2026-000108 (ver `docs/checklist-20-12.md`, ítem 29). `node scripts/etapa10/f-control.mjs` ahora lee los valores de control de cobranzas del paquete en vez de tenerlos fijos. Resultado:

### Cobranzas pendientes (facturas emitidas)

| | Paquete | ContaFlow | |
|---|---:|---:|---|
| Facturas | 11 | 11 | ✅ |
| Saldo | $ 57.670.266,40 | $ 57.670.266,40 | ✅ |

Con el cobro de la FC 356 de MDA ($ 7.744.000, 29/12/2026) la cobranza pendiente bajó de $ 65.414.266,40 a $ 57.670.266,40 y de 12 a 11 facturas.

### Retenciones sufridas 2026 (planilla 09_Retenciones_en_Cobros, hoja «Cobros 2026 Banco vs FC»)

| | Planilla 09 | ContaFlow | |
|---|---:|---:|---|
| Ganancias con certificado (cuenta 11408) | $ 7.957.713,97 | $ 7.957.713,97 | ✅ |
| IIBB con certificado (cuenta 11409) | $ 10.146.655,90 | $ 10.146.655,90 con certificado (+ $ 243.000,00 informada por Ro sin certificado) | ✅ |
| Diferencia sin certificado (a pedir al cliente, cuenta 11413) | $ 7.962.750,51 | $ 7.962.750,51 | ✅ |

Las retenciones de Ganancias 2026 de ContaFlow coinciden al centavo con la planilla (incluye la de $ 126.656,60 de MDA, certificado N° 10545 de la FC 356). La IIBB de ContaFlow trae $ 243.000 más que la planilla: es la retención de IIBB del recibo RC-2026-000105 que informó Ro (3% sobre $ 8.100.000), sin certificado todavía.

| Cliente | Comp. paquete | Saldo paquete | Comp. ContaFlow | Saldo ContaFlow | |
|---|---:|---:|---:|---:|---|
| GEO MEDIA S.A | 3 | 45.000.000,03 | 3 | 45.000.000,03 | ✅ |
| HAVAS MEDIA ARGENTINA S. A. + HAVAS MEDIA ARGENTINA SA | 4 | 7.933.066,37 | 4 | 7.933.066,37 | ✅ |
| VOLF S.A. | 1 | 3.025.000,00 | 1 | 3.025.000,00 | ✅ |
| ER ENTERTAINMENT S.A.S. | 1 | 1.573.000,00 | 1 | 1.573.000,00 | ✅ |
| ASUNTO IMPRESO S R L + ASUNTO IMPRESO SRL | 2 | 139.200,00 | 2 | 139.200,00 | ✅ |

El paquete suma las variantes del mismo cliente por separado (HAVAS, ASUNTO IMPRESO): ContaFlow las trae como un solo cliente.

Lo que el paquete trae de nuevo y **todavía no está cargado** (no estaba en el pedido): 23 facturas recibidas del CxP, la NC de Ali Néstor, los pagos de impuestos del 29/12 y los lotes de enero. Por eso «Deuda con proveedores» (sección 1) sigue en 🔴: paquete 41 facturas por $ 65.002.638,89, ContaFlow 20 por $ 21.869.142,41.

## 0. Correcciones con las respuestas de Ro (23/12/2026) — todo con reverso de asiento, nada se borró

Verificadas contra el PDF y ARCA según Ro. Backups antes de cada bloque (`etapa10-corr-inicio`, `etapa10-corr-retenciones`, …). Commit y push por punto.

| # | Punto | Estado | Qué quedó en ContaFlow |
|---|---|---|---|
| 1 | HITCOWORK FA 00002-00005279 | ✅ corregido y cerrado | USD 1.573 × TC 1.440 = **$ 2.265.120** (neto $ 1.872.000 + IVA $ 393.120). OP 164 del 14/11/2025: transferencia $ 2.152.472 + **retención de Ganancias régimen 94 $ 111.648, certificado 0000-2025-000057** (informado por Ro; el PDF no está en el paquete: queda el campo del archivo vacío para adjuntarlo; la OP de Tango lo numera 00001-2025-00000027). La OP cancela $ 2.264.120: **quedan $ 1.000 como saldo de la factura** («pagada parcialmente»), marcados «Diferencia a definir — no incluir en lotes» (visibles en la cuenta corriente de Hitcowork). La deuda con proveedores queda $ 1.000 por encima del paquete (sección 1). |
| 2 | PITOCCO FC 228 + NC C 00001-00000011 | ✅ corregido | FC 228 = **$ 4.000.000**, NC 11 = −$ 100.000 imputada a la FC; el pago de $ 3.900.000 cierra la FC neta de la NC. Asientos regenerados con reverso. |
| 3 | AZAR MATARRESE FC 249 / FC 250 | ✅ corregido y cerrado | FC 249 = **$ 1.100.000**, FC 250 = **$ 10.000**. La transferencia del **02/11/2026** de **$ 1.850.000** fue un **pago anticipado** que cubre la FC 226 ($ 740.000), la 249 ($ 1.100.000) y la 250 ($ 10.000): las tres figuran pagadas el 02/11/2026 y la OP dice «Pago anticipado: FC 249 y 250 emitidas después del pago». |
| 4 | DURAND FC 327 / FC 328 / NC 16 | ✅ corregido | FC 327 (27/03/2026, **$ 1.640.000**) **anulada por la NC 16**; FC 328 (**$ 1.140.000**) pagada con las OP 347 y 346 (los ítems de esas OP se re-apuntaron de la 327 a la 328). |
| 5 | FE 00001-00000306 y 00001-00000307 | ✅ corregido | Las dos son de **LIBERO CONTENIDOS S.A.**, proyecto Mendoza: FE 306 **$ 4.980.701,23** y FE 307 **$ 1.028.410,37**, cobradas el 29/05/2026 con **dos recibos** (RC-2026-000057 y RC-2026-000103), cada uno con su línea del extracto y su asiento de cobro. La FE 306 ya no figura a MDA. |
| 6 | E.R.A. 00003-00000514 | ✅ corregido y cerrado | Es una **Nota de Débito A de $ 24.000** pagada en la OP 632 (OP 2026-P0052; el duplicado se anuló con reverso). Los $ 50.554,71 de diferencia son una **retención de Ganancias practicada**: certificado **00001-2026-00000118 del 22/10/2026**, régimen 94, base $ 2.594.905,71 (PDF copiado a `facturas-pdf/`). La OP queda: total $ 3.134.795,92 − retención $ 50.554,71 = neto transferido **$ 3.084.241,21**, vinculada a la línea del extracto del 22/10/2026. Asiento de pago reversado y regenerado: Debe 21101 $ 3.134.795,92 / Haber banco $ 3.084.241,21 y 21410 $ 50.554,71. La retención entra en el SICORE de octubre 2026 (2ª quincena). |
| 7 | Retenciones sufridas | ✅ cargadas y cerradas | Ver 0.1 a 0.3 y la pantalla **Retenciones sufridas**. 2024-25 coincide con la planilla (parte con asiento y parte a nivel de recibo de Tango); 2026 con los 41 certificados (11 de la primera entrega + 30 de La Matanza). La reclasificación definitiva la confirma la contadora (`docs/decisiones-pendientes.md`, punto 16). |
| 8 | 51 FE cobradas sin cobro identificado ($ 260,5 M) | ✅ sin cambios de estado | Siguen cobradas y a la vista en **A revisar**. Para armar las retenciones de 2024-2025 y 2026 hubo que ubicar los recibos de Tango/planilla en el extracto: **22 de las 51 se identificaron con un recibo** (importe exacto de la planilla, fecha ±5 días, factura única y línea del extracto única). Quedan **29 por $ 98.262.617,58** sin cobro identificable. Nada se inventó: las 8 filas de la planilla que no tienen una factura única quedaron aparte (ver punto 7). |
| 9 | 124 proveedores sin cuenta contable | ✅ sin cambios | Anotado en `docs/decisiones-pendientes.md` (punto 16) como pendiente con Sole. |
| 10 | ASUNTO IMPRESO FE 152 | ✅ corregido | Recibo **18/11/2026 por $ 46.400** (RC-2026-000104) conciliado con su línea del extracto y con asiento de cobro. El control 11301 vs cobranzas pendientes quedó **solo con los $ 9.300.000 de apertura 2023** (más $ 0,06 de redondeo que ya tenía). |
| 11 | OMD FC 335 | ✅ corregido | Crédito del 26/11/2026 por **$ 9.558.000** (el banco lo rotula «AEROPUERTOS ARG FC 352») + **$ 243.000** de retención IIBB en 11409 (informada por Ro); la FC 335 pasó de OMG a **OMD ARGENTINA** y se desvinculó de la FC 352. Recibo RC-2026-000105. |

### Cierre de los «Para confirmar» (23/12/2026)

| Tema | Respuesta de Ro | Resultado |
|---|---|---|
| Hitcowork $ 1.000 | Retención de Ganancias 0000-2025-000057 por $ 111.648; la OP 164 suma $ 2.264.120; quedan $ 1.000 | ✅ cargada la retención (régimen 94); $ 1.000 como saldo de la factura, «Diferencia a definir — no incluir en lotes» |
| Azar FC 250 (30/11) | Pago anticipado del 02/11/2026 | ✅ las tres facturas pagadas el 02/11/2026; texto «02/11/2025» corregido a **2026** |
| E.R.A. OP 632 $ 50.554,71 | Retención de Ganancias, certificado 00001-2026-00000118 | ✅ retención cargada, PDF copiado, asiento reversado, entra en el SICORE de octubre |
| FC 303 y 332 (OMG/Libero) | Lo correcto es el paquete: LIBERO CONTENIDOS S.A. | ✅ cliente cambiado a Libero con reverso del asiento de venta; el recibo de la FC 303 se reasentó con el cliente nuevo |
| 8 recibos de Tango ($ 470.842,87) | Cargarlos a nivel de recibo con la cuenta de la planilla | ✅ cargados (ver 0.2); los totales 2024-25 coinciden con la planilla |
| La Matanza 2026 | 30 certificados (15 Ganancias + 15 IIBB) | ✅ cargados con su PDF (ver 0.3); reclasificados de 11413 a 11408 y 11409 con reverso; FC 151 y 156 siguen anuladas por su NC, sin cobro ni retención |

La lista «Para confirmar» de **A revisar** quedó vacía.



### 0.1 Retenciones sufridas: planilla contra ContaFlow, por cuenta

| Período | Cuenta | Planilla `09_Retenciones_en_Cobros` | ContaFlow (asientos) | ContaFlow (a nivel de recibo de Tango, sin asiento) | Total ContaFlow | |
|---|---|---:|---:|---:|---:|---|
| 2024-2025 | 11408 Ganancias | 13.194.481,58 | 12.963.198,58 | 231.283,00 | 13.194.481,58 | ✅ |
| 2024-2025 | 11409 IIBB | 4.668.480,95 | 4.605.480,95 | 63.000,00 | 4.668.480,95 | ✅ |
| 2024-2025 | 11413 sin identificar | 5.840.470,07 | 5.663.910,20 | 176.559,87 | 5.840.470,07 | ✅ |
| 2024-2025 | **Total** | **23.703.432,60** | 23.232.589,73 | 470.842,87 | **23.703.432,60** | ✅ |
| 2026 | 11408 Ganancias | 7.831.057,37 | 7.831.057,37 | — | 7.831.057,37 | ✅ |
| 2026 | 11409 IIBB | 10.146.655,90 | 10.389.655,90 | — | 10.389.655,90 | ✅ (+ $ 243.000 de OMD, punto 11 de Ro, que la planilla no trae) |
| 2026 | 11413 sin certificado | 7.962.750,51 | 7.962.750,51 | — | 7.962.750,51 | ✅ |

Con la reclasificación de La Matanza, en 2026 quedan **$ 7.962.750,51** sin certificado (antes $ 22.183.967,39).

### 0.2 Los 8 recibos de Tango sin factura única (para que Ro los revise uno por uno)

En Tango las retenciones se registran por recibo: quedaron cargadas así (pantalla **Retenciones sufridas → Por recibo de Tango**), con la cuenta de la planilla y **sin asiento** hasta que Ro asigne la factura (un asiento sin factura cancelaría Deudores por Ventas sin nada que cancelar: el control 11301 dejaría de ser solo la apertura 2023).

**REC 58** · 01/03/2024 · «Cobranza Matanza - FC nro 50»

- Cobrado (ingreso banco): $ 2.949.720,40 · imputado a deudores: $ 3.100.000,00
- Retenciones: Ganancias 11408 $ 62.000,00 · sin identificar 11413 $ 88.279,60 (total $ 150.279,60)
- Facturas candidatas del mismo cliente: 
  - FC 00000051 · 2024-02-06 · $ 3.100.000,00 · cobrada · ya cobrada con REC 57 · **mismo importe**
  - FC 00000050 · 2024-01-16 · $ 3.100.000,00 · cobrada · ya cobrada con REC 56 · **mismo importe**
  - FC 00000049 · 2024-01-12 · $ 3.100.000,00 · cobrada · ya cobrada con REC 49 · **mismo importe**
  - FC 00000048 · 2024-01-08 · $ 3.100.000,00 · cobrada · ya cobrada con REC 38 · **mismo importe**
  - FC 00000052 · 2024-02-27 · $ 4.340.000,00 · cobrada · ya cobrada con REC 60

**REC 61** · 26/04/2024 · «Cobranza Matanza - FC nro 53»

- Cobrado (ingreso banco): $ 2.951.063,13 · imputado a deudores: $ 3.100.000,00
- Retenciones: Ganancias 11408 $ 60.656,60 · sin identificar 11413 $ 88.280,27 (total $ 148.936,87)
- Facturas candidatas del mismo cliente: 
  - FC 00000053 · 2024-03-13 · $ 3.100.000,00 · cobrada · ya cobrada con REC 59 · **mismo importe**
  - FC 00000051 · 2024-02-06 · $ 3.100.000,00 · cobrada · ya cobrada con REC 57 · **mismo importe**
  - FC 00000050 · 2024-01-16 · $ 3.100.000,00 · cobrada · ya cobrada con REC 56 · **mismo importe**
  - FC 00000049 · 2024-01-12 · $ 3.100.000,00 · cobrada · ya cobrada con REC 49 · **mismo importe**
  - FC 00000048 · 2024-01-08 · $ 3.100.000,00 · cobrada · ya cobrada con REC 38 · **mismo importe**
  - FC 00000052 · 2024-02-27 · $ 4.340.000,00 · cobrada · ya cobrada con REC 60

**REC 21** · 09/12/2024 · «Cobranza LA CABRERA - FC Nro 1»

- Cobrado (ingreso banco): $ 1.191.343,40 · imputado a deudores: $ 1.210.000,00
- Retenciones: Ganancias 11408 $ 18.656,60 (total $ 18.656,60)
- Facturas candidatas del mismo cliente: 
  - FC 00000169 · 2024-11-28 · $ 1.210.000,00 · a_revisar · **mismo importe**
  - FC 00000167 · 2024-11-25 · $ 1.210.000,00 · a_revisar · **mismo importe**

**REC 24** · 23/12/2024 · «Cobranza LA CABRERA - FC Nro 1»

- Cobrado (ingreso banco): $ 1.190.000,00 · imputado a deudores: $ 1.210.000,00
- Retenciones: Ganancias 11408 $ 20.000,00 (total $ 20.000,00)
- Facturas candidatas del mismo cliente: 
  - FC 00000169 · 2024-11-28 · $ 1.210.000,00 · a_revisar · **mismo importe**
  - FC 00000167 · 2024-11-25 · $ 1.210.000,00 · a_revisar · **mismo importe**

**REC 198** · 23/10/2025 · «Cobranza MINOR HOTELS - FC Nro»

- Cobrado (ingreso banco): $ 1.625.343,40 · imputado a deudores: $ 1.694.000,00
- Retenciones: Ganancias 11408 $ 26.656,60 · IIBB 11409 $ 42.000,00 (total $ 68.656,60)
- Facturas candidatas del mismo cliente: 
  - FC 00000232 · 2025-08-22 · $ 1.694.000,00 · anulada · **mismo importe**
  - FC 00000249 · 2025-10-17 · $ 847.000,00 · cobrada · ya cobrada con RC-2026-000046
  - FC 00000244 · 2025-10-01 · $ 847.000,00 · cobrada · ya cobrada con RC-2026-000002
  - FC 00000238 · 2025-09-18 · $ 847.000,00 · cobrada
  - FC 00000236 · 2025-09-17 · $ 847.000,00 · anulada
  - FC 00000237 · 2025-09-17 · $ 847.000,00 · cobrada

**REC 203** · 27/10/2025 · «Cobranza LA CABRERA - FC Nro 2»

- Cobrado (ingreso banco): $ 856.800,00 · imputado a deudores: $ 872.800,00
- Retenciones: Ganancias 11408 $ 16.000,00 (total $ 16.000,00)
- Facturas candidatas del mismo cliente: 
  - FC 00000243 · 2025-10-01 · $ 968.000,00 · cobrada
  - FC 00000241 · 2025-09-29 · $ 968.000,00 · cobrada · ya cobrada con REC 186

**REC 200** · 13/11/2025 · «Cobranza MINOR HOTELS - FC Nro»

- Cobrado (ingreso banco): $ 813.343,40 · imputado a deudores: $ 847.000,00
- Retenciones: Ganancias 11408 $ 12.656,60 · IIBB 11409 $ 21.000,00 (total $ 33.656,60)
- Facturas candidatas del mismo cliente: 
  - FC 00000249 · 2025-10-17 · $ 847.000,00 · cobrada · ya cobrada con RC-2026-000046 · **mismo importe**
  - FC 00000244 · 2025-10-01 · $ 847.000,00 · cobrada · ya cobrada con RC-2026-000002 · **mismo importe**
  - FC 00000238 · 2025-09-18 · $ 847.000,00 · cobrada · **mismo importe**
  - FC 00000236 · 2025-09-17 · $ 847.000,00 · anulada · **mismo importe**
  - FC 00000237 · 2025-09-17 · $ 847.000,00 · cobrada · **mismo importe**
  - FC 00000232 · 2025-08-22 · $ 1.694.000,00 · anulada

**REC 193** · 14/11/2025 · «Cobranza LA CABRERA - FC Nro 2»

- Cobrado (ingreso banco): $ 953.343,40 · imputado a deudores: $ 968.000,00
- Retenciones: Ganancias 11408 $ 14.656,60 (total $ 14.656,60)
- Facturas candidatas del mismo cliente: 
  - FC 00000253 · 2025-11-03 · $ 968.000,00 · cobrada · **mismo importe**
  - FC 00000243 · 2025-10-01 · $ 968.000,00 · cobrada · **mismo importe**
  - FC 00000241 · 2025-09-29 · $ 968.000,00 · cobrada · ya cobrada con REC 186 · **mismo importe**

### 0.3 La Matanza 2026: 30 certificados (15 Ganancias + 15 IIBB)

| FC | OP Municipalidad | Cert. Ganancias | Ganancias | Cert. IIBB | IIBB | Recibo | Nota |
|---|---:|---|---:|---|---:|---|---|
| 122 | 396 | N° 165 | 600.000,00 | N° 175 | 840.000,00 | RC-2026-000006 |  |
| 124 | 319 | N° 145 | 298.656,60 | N° 154 | 420.000,00 | RC-2026-000005 |  |
| 125 | 591 | N° 598 | 246.590,48 | N° 617 | 420.000,00 | RC-2026-000015 |  |
| 128 | 1478 | N° 923 | 300.000,00 | N° 968 | 420.000,00 | RC-2026-000030 | OP asignada por orden: el certificado no indica la factura |
| 129 | 1223 | N° 834 | 300.000,00 | N° 878 | 420.000,00 | RC-2026-000025 | OP asignada por orden: el certificado no indica la factura |
| 130 | 1301 | N° 838 | 300.000,00 | N° 882 | 420.000,00 | RC-2026-000026 | OP asignada por orden: el certificado no indica la factura |
| 131 | 1403 | N° 1013 | 300.000,00 | N° 1052 | 420.000,00 | RC-2026-000029 | OP asignada por orden: el certificado no indica la factura |
| 132 | 1398 | N° 835 | 300.000,00 | N° 879 | 420.000,00 | RC-2026-000027 | OP asignada por orden: el certificado no indica la factura |
| 134 | 2859 | N° 1500 | 600.000,00 | N° 1384 | 960.000,00 | RC-2026-000038 |  |
| 135 | 2510 | N° 1309 | 600.000,00 | N° 1243 | 960.000,00 | RC-2026-000036 |  |
| 136 | 1755 | N° 1002 | 298.656,60 | N° 1046 | 480.000,00 | RC-2026-000032 |  |
| 138 | 3337 | N° 1812 | 298.656,60 | N° 1634 | 480.000,00 | RC-2026-000041 |  |
| 139 | 3718 | N° 2016 | 300.000,00 | N° 1834 | 480.000,00 | RC-2026-000048 |  |
| 140 | 4108 | N° 2131 | 298.656,60 | N° 1937 | 480.000,00 | RC-2026-000050 |  |
| 144 | 4428 | N° 2292 | 600.000,00 | N° 2102 | 960.000,00 | RC-2026-000053 |  |
| **Total** | | | **5.641.216,88** | | **8.580.000,00** | | ✅ contra la planilla de Ro ($ 5.641.216,88 y $ 8.580.000,00) |


## 1. Deuda con proveedores

| | Paquete | ContaFlow | |
|---|---:|---:|---|
| Facturas pendientes | 19 | 20 | 🔴 explicado (+1: HITCOWORK 00002-00005279, saldo de $ 1.000) |
| Deuda | $ 21.868.142,41 | $ 21.869.142,41 | 🔴 explicado (+ $ 1.000,00 de Hitcowork; coincide con el paquete más ese saldo: ✅) |

**Explicación de los $ 1.000:** la OP 164 de Tango cancela $ 2.264.120 de la factura HITCOWORK 00002-00005279 ($ 2.265.120). Ro confirmó que quedan $ 1.000 sin cancelar: la factura queda «pagada parcialmente», con ese saldo marcado «Diferencia a definir — no incluir en lotes» (no entra en lotes de pago ni en el Cash Flow). Por eso la deuda de ContaFlow está $ 1.000 por encima de la del paquete.

Detalle por proveedor (hoja «Deuda por proveedor»; el paquete separa BROOBE MEDIA S.R.L. y SRL, ContaFlow los une en un solo proveedor):

| Proveedor | Fact. paquete | Deuda paquete | Fact. ContaFlow | Deuda ContaFlow | |
|---|---:|---:|---:|---:|---|
| BROOBE MEDIA S.R.L. + variante | 3 | 7.008.876,60 | 3 | 7.008.876,60 | ✅ |
| E.R.A. CONSULTORES LEGALES SRL | 4 | 3.259.215,81 | 4 | 3.259.215,81 | ✅ |
| TROVATO NICOLAS MATEO | 1 | 2.963.050,00 | 1 | 2.963.050,00 | ✅ |
| PELLEGRINO ANDREA (Guido Corsini) | 1 | 2.000.000,00 | 1 | 2.000.000,00 | ✅ |
| ALI NESTOR ANDRES | 1 | 1.600.000,00 | 1 | 1.600.000,00 | ✅ |
| CUBIC POST S.R.L. | 1 | 1.452.000,00 | 1 | 1.452.000,00 | ✅ |
| DURAND JULIAN IGNACIO | 2 | 1.120.000,00 | 2 | 1.120.000,00 | ✅ |
| BRANDS MARIA FLORENCIA | 1 | 675.000,00 | 1 | 675.000,00 | ✅ |
| DUARTE GIMENA ILEANA | 1 | 500.000,00 | 1 | 500.000,00 | ✅ |
| VILLARREAL CRISTIAN EZEQUIEL | 1 | 500.000,00 | 1 | 500.000,00 | ✅ |
| DEL RIO FERNANDO RODRIGO | 1 | 400.000,00 | 1 | 400.000,00 | ✅ |
| PUENZO SEBASTIAN | 1 | 330.000,00 | 1 | 330.000,00 | ✅ |
| BROOBE MEDIA SRL | 1 | 318.266,30 | (incluido en la fila anterior) | | |
| AISEN LEILA MELISA | 1 | 60.000,00 | 1 | 60.000,00 | ✅ |

ContaFlow con deuda y sin fila en el paquete: HITCOWORK SA S. A. 1.000,00

Aparte, 7 facturas «No pagar» ($ 6.198.317,31) quedan pendientes pero con la marca NO PAGAR (el paquete no las cuenta como deuda: criterio de la planilla CxP).

## 2. Cobranzas pendientes (facturas emitidas)

| | Paquete | ContaFlow | |
|---|---:|---:|---|
| Facturas | 12 | 12 | ✅ |
| Saldo | $ 65.414.266,40 | $ 65.414.266,40 | ✅ |

| Cliente | Comp. paquete | Saldo paquete | Comp. ContaFlow | Saldo ContaFlow | |
|---|---:|---:|---:|---:|---|
| GEO MEDIA S.A | 3 | 45.000.000,03 | 3 | 45.000.000,03 | ✅ |
| MDA CONSULTORA S.A. | 1 | 7.744.000,00 | 1 | 7.744.000,00 | ✅ |
| HAVAS MEDIA ARGENTINA S. A. + HAVAS MEDIA ARGENTINA SA | 4 | 7.933.066,37 | 4 | 7.933.066,37 | ✅ |
| VOLF S.A. | 1 | 3.025.000,00 | 1 | 3.025.000,00 | ✅ |
| ER ENTERTAINMENT S.A.S. | 1 | 1.573.000,00 | 1 | 1.573.000,00 | ✅ |
| ASUNTO IMPRESO S R L + ASUNTO IMPRESO SRL | 2 | 139.200,00 | 2 | 139.200,00 | ✅ |

El paquete suma las variantes del mismo cliente por separado (HAVAS, ASUNTO IMPRESO): ContaFlow las trae como un solo cliente.

## 3. Servicios GCBA (DAK) agosto a noviembre sin facturar

| | Paquete | ContaFlow | |
|---|---:|---:|---|
| Filas | 8 | 8 | ✅ |
| Importe | $ 64.799.999,99 | $ 64.800.000,00 | ✅ |

No son facturas: están en la tabla «Pendientes de facturar» (pantalla A revisar), por eso no suman a Facturas emitidas ni a la cobranza.

## 4. Impuestos IC vencidos sin pagar

| Impuesto | Paquete | ContaFlow | |
|---|---:|---:|---|
| Anticipo Ganancias (vto 15/12/2026) | $ 970.780,51 | $ 970.780,51 · vencido sin pagar | ✅ |
| SICORE pago a cuenta (vto 22/12/2026) | $ 162.044,27 | $ 162.044,27 · vencido sin pagar | ✅ |

Vencidos sin pagar en ContaFlow: 2 (Ganancias - Anticipo 2025 · Añ; SICORE - Retenciones · 1era Qu). Calendario: 101 vencimientos cargados (el paquete trae 103: las 2 filas restantes son IVA e IIBB de noviembre 2026 sin fecha ni monto, estado Pagado).

Pagos de impuestos de Tango 2024-2025: 41 pagos cargados ($ 12.348.154,13) como declaraciones/pagos en Impuestos; otros 48 comprobantes del paquete ya estaban cargados. El «IVA - Banco» (222 asientos: IVA de comisiones bancarias) no se carga como pago de impuesto: ya está en el extracto.

## 5. Banco Credicoop

| Control | Paquete | ContaFlow | |
|---|---:|---:|---|
| Saldo al 30/11/2026 (último extracto) | $ 53.563.637,60 | $ 53.563.637,60 (cuenta bancaria: $ 53.563.637,60) | ✅ |
| Líneas del extracto 2025-2026 | 3.090 | 3090 | ✅ |
| Saldo libros Tango 31/12/2024 | $ 6.843.056,42 | $ 6.843.056,42 | ✅ |
| Saldo inicial extracto 01/01/2025 | $ 7.906.085,63 | $ 7.906.085,63 | ✅ |
| Diferencia libros 2024 vs extracto 2025 (a conciliar) | $ 1.063.029,21 | $ 1.063.029,21 | ✅ |

Las líneas del extracto 2025-2026 coinciden una a una con el paquete (fecha, débito, crédito y saldo); se completaron Detalle (en Comentario), Empresa fantasía, Cuenta Tango. 2024 está como extracto propio «libros Tango 2024» dentro de la misma cuenta (1.094 líneas), sin mezclar con el extracto real.

**Salto del 01/07/2026.** El paquete informa 30/06 $ 84.949.435,82 → 01/07 $ 38.879.292,13 (dif. $ 46.070.143,69). El 38.879.292,13 es el saldo *después* del primer movimiento del 01/07 (una comisión de $ 300,00). ContaFlow arranca el extracto de julio con el saldo anterior a esa comisión: $ 38.879.592,13, por eso su salto es de $ 46.069.843,69. Los $ 300,00 de diferencia son esa comisión, línea a línea. No se ajustó nada; las dos diferencias están anotadas en las observaciones de los extractos 1 y 5.

## 6. A revisar

| | Paquete | ContaFlow | |
|---|---:|---:|---|
| Recibidas: cantidad | 69 (71 en el paquete original) | 69 | ✅ |
| Recibidas: importe | $ 21.752.003,92 ($ 22.902.003,92 en el original) | $ 21.752.003,92 | ✅ |
| Emitidas: cantidad | 15 | 15 | ✅ |
| Emitidas: importe | $ 49.679.315,33 | $ 49.679.315,33 | ✅ |

Ninguna cuenta como deuda ni como cobranza, ni entra en lotes de pago ni en el Cash Flow, y no llevan asiento. Se ven en la pantalla **A revisar**.

## 7. Resumen por año (cantidad y total; el paquete trae las NC con signo mezclado, se compara el valor absoluto)

| Año | Tipo | Estado | Paquete cant. | ContaFlow cant. | Paquete total | ContaFlow total | |
|---|---|---|---:|---:|---:|---:|---|
| 2024 | Emitidas | Anulada por NC | 4 | 4 | 7.314.411,84 | 7.314.411,84 | ✅ |
| 2024 | Emitidas | Cobrado | 48 | 48 | 187.588.998,82 | 187.588.998,82 | ✅ |
| 2024 | Emitidas | Nota de crédito | 7 | 7 | 19.014.411,84 | 19.014.411,84 | ✅ |
| 2024 | Emitidas | Revisar | 15 | 15 | 49.679.315,33 | 49.679.315,33 | ✅ |
| 2024 | Recibidas | Anulada por NC | 14 | 14 | 5.616.238,71 | 5.616.238,71 | ✅ |
| 2024 | Recibidas | Nota de crédito | 14 | 14 | 6.452.475,36 | 6.452.475,36 | ✅ |
| 2024 | Recibidas | Pagado | 350 | 350 | 193.849.391,42 | 193.849.391,42 | ✅ |
| 2024 | Recibidas | Revisar | 35 | 35 | 9.694.245,75 | 9.694.245,75 | ✅ |
| 2025 | Emitidas | Anulada por NC | 10 | 10 | 85.675.111,31 | 85.675.111,31 | ✅ |
| 2025 | Emitidas | Cobrado | 136 | 136 | 845.333.852,34 | 845.333.852,34 | ✅ |
| 2025 | Emitidas | Nota de crédito | 12 | 12 | 126.675.111,31 | 126.675.111,31 | ✅ |
| 2025 | Recibidas | Anulada por NC | 21 | 21 | 30.899.264,91 | 30.899.264,91 | ✅ |
| 2025 | Recibidas | No pagar | 3 | 3 | 4.865.000,00 | 4.865.000,00 | ✅ |
| 2025 | Recibidas | Nota de crédito | 37 | 37 | 39.647.194,26 | 39.647.194,26 | ✅ |
| 2025 | Recibidas | Pagado | 756 | 755 | 630.285.069,17 | 628.019.949,17 | 🔴 |
| 2025 | Recibidas | Revisar | 14 | 14 | 6.178.101,87 | 6.178.101,87 | ✅ |
| 2026 | Emitidas | Anulada por NC | 9 | 9 | 111.744.872,01 | 111.744.872,01 | ✅ |
| 2026 | Emitidas | Cobrado | 104 | 104 | 946.029.368,94 | 946.029.368,94 | ✅ |
| 2026 | Emitidas | Nota de crédito | 10 | 10 | 115.222.510,01 | 115.222.510,01 | ✅ |
| 2026 | Emitidas | Pendiente | 12 | 12 | 65.414.266,40 | 65.414.266,40 | ✅ |
| 2026 | Recibidas | Anulada por NC | 22 | 23 | 11.876.990,18 | 11.900.990,18 | 🔴 |
| 2026 | Recibidas | No pagar | 4 | 4 | 1.333.317,31 | 1.333.317,31 | ✅ |
| 2026 | Recibidas | Nota de crédito | 36 | 37 | 19.269.319,72 | 20.249.419,72 | 🔴 |
| 2026 | Recibidas | Pagado | 773 | 772 | 1.143.673.527,23 | 1.142.693.426,75 | 🔴 |
| 2026 | Recibidas | Pendiente | 19 | 19 | 21.868.142,41 | 21.868.142,41 | ✅ |
| 2026 | Recibidas | Revisar | 20 | 20 | 5.879.656,30 | 5.879.656,30 | ✅ |

Filas de ContaFlow que el paquete no tiene: 2025 Recibidas Pendiente (1, $ 2.265.120,00)

Filas con diferencia: 4. Cada una se explica comprobante por comprobante en la sección 8.

Causas: **2025 Recibidas Pagado (−1 / −$ 2.265.120,00):** HITCOWORK 00002-00005279, que el paquete trae «Pagado» y en ContaFlow quedó «pagada parcialmente» con saldo de $ 1.000 (respuesta de Ro, punto 1 del cierre). **2026 Recibidas** (Anulada por NC +1 / +$ 24.000; Nota de crédito +1 / +$ 980.100; Pagado −1 / −$ 980.100,48): el duplicado de la ND de E.R.A. 00003-00000514 que se anuló con reverso y una NC de $ 980.100 que el paquete trae como «Pagado» (sección 10, punto 3).

## 8. Diferencias comprobante por comprobante

### 8.1 Facturas recibidas

Comprobantes del paquete: 2118 · encontrados en ContaFlow: 2106 · del paquete sin par en ContaFlow: 12 · de ContaFlow que el paquete no trae: 13

Importe distinto (no se cambió ninguno: lo define Ro):

| Entidad | Comprobante | Paquete | ContaFlow | Estado CF |
|---|---|---:|---:|---|
| NIEBLA KARINA MELISA | Factura C 00002-00000130 | 1.542.386,74 | 1.542.386,00 | pagada |
| MOLLO DIEGO VALENTINO | Factura C 00001-00000028 | 959.924,20 | 959.924,50 | pagada |

Del paquete sin par en ContaFlow:

- PILAR TAPIA · #11 · 2025-01-31 · $ 1.680,00 · Pagado
- PILAR TAPIA · #12 · 2025-02-28 · $ 1.680,00 · Pagado
- PILAR TAPIA · #13 · 2025-03-31 · $ 1.650,00 · Pagado
- PILAR TAPIA · #14 · 2025-04-30 · $ 2.300,00 · Pagado
- PILAR TAPIA · #15 · 2025-05-31 · $ 2.300,00 · Pagado
- PILAR TAPIA · #16 · 2025-06-30 · $ 2.300,00 · Pagado
- PILAR TAPIA · #17 · 2025-07-31 · $ 2.300,00 · Pagado
- PILAR TAPIA · #18 · 2025-08-31 · $ 2.808,00 · Pagado
- PILAR TAPIA · #19 · 2025-09-30 · $ 2.808,00 · Pagado
- PILAR TAPIA · #20 · 2025-10-31 · $ 2.808,00 · Pagado
- PILAR TAPIA · #21 · 2025-11-30 · $ 2.808,00 · Pagado
- PILAR TAPIA · #22 · 2025-12-31 · $ 2.808,00 · Pagado

De ContaFlow que el paquete no trae (se dejan: no se borra nada):

| Entidad | Comprobante | Fecha | Importe | Estado |
|---|---|---|---:|---|
| PILAR TAPIA | Invoice (exterior) 00000-00000#11 | 2025-01-31 | 1.680,00 | pagada |
| PILAR TAPIA | Invoice (exterior) 00000-00000#12 | 2025-02-28 | 1.680,00 | pagada |
| PILAR TAPIA | Invoice (exterior) 00000-00000#13 | 2025-03-31 | 1.650,00 | pagada |
| PILAR TAPIA | Invoice (exterior) 00000-00000#14 | 2025-04-30 | 2.300,00 | pagada |
| PILAR TAPIA | Invoice (exterior) 00000-00000#15 | 2025-05-31 | 2.300,00 | pagada |
| PILAR TAPIA | Invoice (exterior) 00000-00000#16 | 2025-06-30 | 2.300,00 | pagada |
| PILAR TAPIA | Invoice (exterior) 00000-00000#17 | 2025-07-31 | 2.300,00 | pagada |
| PILAR TAPIA | Invoice (exterior) 00000-00000#18 | 2025-08-31 | 2.808,00 | pagada |
| PILAR TAPIA | Invoice (exterior) 00000-00000#19 | 2025-09-30 | 2.808,00 | pagada |
| PILAR TAPIA | Invoice (exterior) 00000-00000#20 | 2025-10-31 | 2.808,00 | pagada |
| PILAR TAPIA | Invoice (exterior) 00000-00000#21 | 2025-11-30 | 2.808,00 | pagada |
| PILAR TAPIA | Invoice (exterior) 00000-00000#22 | 2025-12-31 | 2.808,00 | pagada |
| E.R.A. CONSULTORES LEGALES SRL | Nota de Débito A 00003-00000514 | 2026-07-08 | 24.000,00 | anulada |

### 8.2 Facturas emitidas

Comprobantes del paquete: 367 · encontrados en ContaFlow: 367 · del paquete sin par en ContaFlow: 0 · de ContaFlow que el paquete no trae: 0


## 9. Controles de cuadre de ContaFlow (pantalla Controles) tras cargar el paquete

Estado (corrida real de la pantalla Controles, 23/12 tras las correcciones): 9 ✅ y 12 🔴 (el 🔴 no es un error de carga: cada uno tiene su causa abajo). Los que dependen de datos que el paquete no trae o de decisiones de la contadora quedan explicados y no se «maquillan».

| Control | Resultado | Explicación |
|---|---|---|
| Saldo banco = extracto | ✅ $ 53.563.637,60 | Igual al paquete. |
| 4 cajas, asientos balanceados (5.141), estados de FE válidos, recibos con asiento y comisión, Cash Flow real, matriz de integración | ✅ | — |
| OPs pagadas sin línea de extracto | 🔴 161 ($ 243.910.814,68) | Bajó de 479 a 161 (la OP 632 de E.R.A. quedó vinculada a su línea del 22/10/2026): las 317 OP 2024 de los libros de Tango ahora apuntan a su línea del extracto «libros Tango 2024». Las 161 restantes son pagos cuyo débito el paquete no muestra en el extracto de esa fecha por ese importe: 56 de 2024-2025 de origen paquete (55 de 2025 por $ 15.594.168,88 y 1 de 2024), 5 de Tango 2025 ($ 710.000), 51 de 2026 del paquete ($ 103.198.036,77) y 50 de la planilla 2026 ($ 127.513.404,95). Son pagos agrupados (una transferencia que cubre varias OP), pagos de fin de mes sin movimiento en el extracto, o pagos informados en la planilla sin débito del mismo importe. **No se inventó el vínculo.** Se resuelven al conciliar cada una (pantalla Extractos). |
| Facturas pagadas tienen OP asociada | ✅ | Era 🔴 por E.R.A. 00003-00000514: Ro aclaró que es una ND A de $ 24.000 pagada en la OP 632 (punto 6, sección 0). |
| 200 diferencias pendientes con ARCA | 🔴 | Preexistente (conciliación ARCA de etapas anteriores); no depende del paquete. |
| 6 retenciones 2026-12 sin DDJJ SICORE | 🔴 | Normal: el SICORE de diciembre vence en enero de 2027. |
| Sin asiento: 218 FR (280 antes de excluir «a revisar») | 🔴 | Cambió el criterio del control: «a revisar» no lleva asiento por diseño (no son deuda), por eso ya no cuenta en FE (15 → 0). Las 218 FR restantes son de proveedores **sin cuenta contable asignada** (Tango 21112 Alquileres a Pagar / 21701 / gastos 42xxx para 124 proveedores del paquete sin cuenta): la contadora tiene que asignar la cuenta y, hecho eso, el asiento se genera solo. Mayores: GANIN (18), FRITZLER (16), CETANI (13), PILAR TAPIA (12), SAMPATARO (9), HITCOWORK (9). |
| Asientos sin comprobante vigente | ✅ ninguno | Eran 42 asientos de compra de facturas «anuladas por NC»: la NC vigente los compensa, el control ahora lo reconoce. |
| 15 facturas vencidas «pendiente_pago» | 🔴 | La 15ª es el saldo de $ 1.000 de HITCOWORK 00002-00005279 («Diferencia a definir», fuera de lotes). 7 llevan la marca NO PAGAR del paquete (WOW CREATIVE, SAMPATARO, FERRERO, PAPA, LIPINA, DPS ×2: no cuentan como deuda); el resto son «No Pagado» de la planilla ya vencidos (DEL RIO 400.000, E.R.A. 8.000, etc.). Se pagan o se marcan «No pagar» cuando Ro decida. |
| Cuentas por defecto (41100 ×306, 42209 ×559, y 1 asiento de compra de PEREYRA EVANGELINA ALEJANDRA FC 437 cuyo proveedor tiene una cuenta propia distinta de 21101) | 🔴 | Son los asientos de venta/compra donde el paquete no trae cuenta contable específica (ventas sin proyecto asignado y gastos sin cuenta Tango). Se reclasifican con la contadora; no cambian saldos de deuda ni caja. |
| Saldo 21101 vs deuda con proveedores | 🔴 | Saldo contable -$ 123.630.138,91 vs pendiente $ 28.067.459,72 (27 facturas, con los $ 1.000 de Hitcowork): 278 facturas sin asiento de compra por $ 128.024.362,19 (proveedores sin cuenta, ver arriba) más $ 24.205.076,44 que queda **a favor de proveedores en el mayor**: son pagos de OP con asiento (Debe 21101) sin su asiento de compra: 58 OP sin factura imputada por $ 31.432.708,50 y facturas pagadas sin asiento de compra por $ 39.947.315,00 (composición probable: es el orden de magnitud que lo explica, neto de facturas 2023 y de la apertura de 21101, que es solo $ 30.255,00). Cuando la contadora asigne las cuentas, el 21101 se reconstruye solo. La deuda con proveedores del paquete ($ 21.868.142,41) **sí cuadra** (sección 1). |
| Saldo 11301 vs cobranzas pendientes | 🔴 $ 74.714.266,46 vs $ 65.414.266,40 (dif. $ 9.300.000,06) | **Explicada al centavo:** es **solo** el saldo de apertura de clientes 2023 ($ 9.300.000,00; asiento de apertura del paquete, las facturas de 2023 no se cargan) más $ 0,06 de redondeo. Los $ 46.400,00 de ASUNTO IMPRESO FE 152 se resolvieron con el recibo del 18/11/2026 (punto 10 de las respuestas de Ro). Antes de la Etapa 10 F la diferencia era $ 3.146.400,06 (duplicado de las facturas Matanza 50 y 53, sección 10, punto 2). |
| Lotes: 1 factura de 1 lote sin OP pagada | 🔴 | Lote histórico de la planilla cargado sin OP; además 616 pagos varios de la planilla (sueldos, VEP, honorarios) no tienen factura y no generan OP, por diseño. |
| Facturas cobradas sin asiento de cobro / sin fecha | ✅ | Eran 🔴 por la FE 00001-00000152 (ASUNTO IMPRESO): ya tiene recibo del 18/11/2026 con asiento y fecha de cobro. |

## 10. Hallazgos para Ro (nada de esto se modificó por decisión propia)

1. **Importes distintos entre ContaFlow y paquete (RESUELTOS con las respuestas de Ro, ver sección 0; quedan NIEBLA y MOLLO por centavos):**  HITCOWORK 00002-00005279 (paquete $ 2.265.120,00 / ContaFlow $ 1.573,00: ContaFlow tiene un importe mal cargado de antes), NIEBLA 00002-00000130 (+0,74), MOLLO 00001-00000028 (-0,30), PITOCCO 00001-00000228 ($ 4.000.000 vs $ 3.900.000), AZAR MATARRESE 00004-00000249 ($ 1.100.000 vs $ 1.110.000), DURAND 00001-00000327 (paquete 27/03/2026 $ 1.640.000 / ContaFlow 30/03/2026 $ 1.140.000) y la FE 00001-00000306 (paquete LIBERO $ 4.980.701,23 cobrada / ContaFlow MDA CONSULTORA $ 6.009.111,60 cobrada: mismo número, distinto cliente e importe; hay que mirar el PDF). Cada uno explica las filas 🔴 del resumen por año.
2. **Cobros duplicados corregidos (Etapa 10 F):** los recibos de Tango REC 58 y REC 61 («Cobranza Matanza - FC nro 50 / 53») duplicaban facturas que ya cancelaban REC 56 y REC 59 (según «Cobros por factura» del paquete). Se **anularon los dos recibos con reverso de su asiento** (no se borró nada) y sus ingresos ($ 2.949.720,40 y $ 2.951.063,13) quedaron como cobros sin identificar a revisar. Las facturas siguen cobradas con su recibo correcto.
3. **Signos de las NC en el paquete:** hay NC con total positivo (57 en recibidas; en emitidas 9 de 2025 y 10 de 2026). ContaFlow las toma siempre negativas (regla: las NC siempre restan). Además 1 NC de 2026 de recibidas ($ 980.100) figura en el paquete con estado «Pagado» y no «Nota de crédito».
4. **NC sin factura vinculada:** 20 NC recibidas y 4 emitidas (MUNICIPALIDAD DE LA MATANZA ×3 y LIBERO ×1) no tienen en el paquete la factura que anulan; quedan como NC sueltas.
5. **Proveedores sin cuenta contable:** 124 del paquete no traen cuenta Tango; 218 facturas sin asiento (sección 9). Pendiente con Sole, anotado en `decisiones-pendientes.md`.
6. **OPM de Tango sin proveedor identificable (11):** OPM 216, 334, 150, 515, 340, 705, 516, 706, 626, 707, 727. **PAF y SUE no son OP** (pagos varios), no generan orden de pago.
7. **Estados del paquete vs ContaFlow previo:** 3 facturas «pagada» pasaron a «Revisar» (ids 426, 455, 1518) y 7 «anulada» pasaron a «pagada»; manda el paquete.
8. **PDFs faltantes:** 9 facturas y 29 comprobantes de pago (el Drive 2025 no está descargado, 2024 no tiene PDFs).
9. **Recibos de Tango sin factura identificada:** 70 (68 + REC 58 y REC 61 anulados en el punto 2; guardados en la tabla informe_e) y 4 conflictos de Libero (00001-00000155/176/288/306: línea del extracto o factura no encontrada). **Actualización (23/12):** 17 de esos recibos se identificaron con la planilla de retenciones de Ro (importe exacto, fecha, factura única y línea del extracto) y la FE 306 de Libero se resolvió con el punto 5; los 8 que siguen sin factura única están en `decisiones-pendientes.md`, punto 16.
10. **Diferencias de cobro sin certificado de retención:** 63 recibos cobraron menos que la factura sin certificado ($ 13.626.660,71): 35 de 2024-25 (todos de La Matanza, $ 5.663.910,20) y 28 de 2026 ($ 7.962.750,51: Tránsito Seguro, Opticom, Geo Media, MDA, MMS/Nespresso, Latina/Minor, Indexport, Clyhp). Se asientan en 11413 «Retención sin identificar» y están en la lista «Certificados a pedir» (pantalla Retenciones sufridas). Con los 30 certificados de La Matanza 2026 y los 11 de la primera entrega ya hay 41 certificados 2026 cargados en 11408 / 11409.
11. **Banco:** $ 1.063.029,21 entre el cierre de los libros 2024 y el extracto 2025, y el salto del 01/07/2026 ($ 46.069.843,69 en ContaFlow; $ 46.070.143,69 en el paquete = comisión de $ 300,00). Anotados en el extracto, sin ajustes. Falta el extracto de diciembre 2026. 4 líneas «transferencia devuelta» (pagos y su devolución) quedan sin asiento propio por diseño.
12. **Facturas cobradas sin cobro identificado:** eran 51 FE por $ 260.455.736,43 (cobradas en el paquete pero sin recibo ni crédito vinculable); con la planilla de retenciones de Ro se identificaron 22, quedan **29 por $ 98.262.617,58** en **A revisar** (sin cambio de estado: manda el paquete).
13. **Nombres de clientes duplicados sin CUIT** (HAVAS, ASUNTO IMPRESO, DAK, MDA, VISIT, FUEGOS) y los conteos de Ro (411/91/2 FR; 49/23 FE) difieren de los que encontró la importación.
14. **DAK:** 8 filas «Sin facturar» ($ 64.799.999,99) están en Pendientes de facturar, no como facturas.

## 11. Cómo se reproduce

```
node scripts/etapa10/f-control.mjs   # regenera las tablas de este informe (docs/.control-tablas.md)
node scripts/run-controles.mjs       # controles de cuadre (resumen en consola)
```
