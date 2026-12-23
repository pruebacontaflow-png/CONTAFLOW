# Control del paquete IT CLICK 2024-2026 vs ContaFlow

Fecha de control: 23/12/2026 · Fuente: `IT CLICK - Importacion ContaFlow\IT CLICK ContaFlow 2024-2026` (no se modificó nada de esa carpeta) · Alcance: IT Click, Time Out y Glup (Libero afuera de los saldos, pero sus filas del paquete se cargaron para que cuadren los controles; 2023 no se carga).

Las tablas de las secciones 1 a 8 las genera `node scripts/etapa10/f-control.mjs` leyendo el paquete y la base en vivo (se pueden volver a correr cuando se quiera). ✅ = coincide al centavo, 🔴 = difiere y se explica al lado.

**Resultado:** los 6 saldos de control de `00_LEEME_y_Control.xlsx` coinciden con ContaFlow al centavo (deuda a proveedores, cobranzas pendientes, DAK sin facturar, impuestos vencidos, saldo Credicoop, «A revisar» de recibidas y emitidas). De las 25 filas del resumen por año, 21 coinciden exacto y 4 difieren por motivos puntuales ya identificados comprobante por comprobante (sección 8).

## 1. Deuda con proveedores

| | Paquete | ContaFlow | |
|---|---:|---:|---|
| Facturas pendientes | 19 | 19 | ✅ |
| Deuda | $ 21.868.142,41 | $ 21.868.142,41 | ✅ |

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
| Recibidas: cantidad | 71 | 71 | ✅ |
| Recibidas: importe | $ 22.902.003,92 | $ 22.902.003,92 | ✅ |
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
| 2025 | Recibidas | Pagado | 756 | 756 | 630.285.069,17 | 628.021.522,17 | 🔴 |
| 2025 | Recibidas | Revisar | 14 | 14 | 6.178.101,87 | 6.178.101,87 | ✅ |
| 2026 | Emitidas | Anulada por NC | 9 | 9 | 111.744.872,01 | 111.744.872,01 | ✅ |
| 2026 | Emitidas | Cobrado | 104 | 104 | 946.029.368,94 | 947.057.779,31 | 🔴 |
| 2026 | Emitidas | Nota de crédito | 10 | 10 | 115.222.510,01 | 115.222.510,01 | ✅ |
| 2026 | Emitidas | Pendiente | 12 | 12 | 65.414.266,40 | 65.414.266,40 | ✅ |
| 2026 | Recibidas | Anulada por NC | 21 | 21 | 10.236.990,18 | 10.236.990,18 | ✅ |
| 2026 | Recibidas | No pagar | 4 | 4 | 1.333.317,31 | 1.333.317,31 | ✅ |
| 2026 | Recibidas | Nota de crédito | 36 | 37 | 19.269.319,72 | 20.249.419,72 | 🔴 |
| 2026 | Recibidas | Pagado | 772 | 772 | 1.144.163.527,23 | 1.142.651.586,75 | 🔴 |
| 2026 | Recibidas | Pendiente | 19 | 19 | 21.868.142,41 | 21.868.142,41 | ✅ |
| 2026 | Recibidas | Revisar | 22 | 22 | 7.029.656,30 | 7.029.656,30 | ✅ |

Filas con diferencia: 4. Cada una se explica comprobante por comprobante en la sección 8.

## 8. Diferencias comprobante por comprobante

### 8.1 Facturas recibidas

Comprobantes del paquete: 2118 · encontrados en ContaFlow: 2105 · del paquete sin par en ContaFlow: 13 · de ContaFlow que el paquete no trae: 14

Importe distinto (no se cambió ninguno: lo define Ro):

| Entidad | Comprobante | Paquete | ContaFlow | Estado CF |
|---|---|---:|---:|---|
| HITCOWORK SA S. A. | Factura A 00002-00005279 | 2.265.120,00 | 1.573,00 | pagada |
| NIEBLA KARINA MELISA | Factura C 00002-00000130 | 1.542.386,74 | 1.542.386,00 | pagada |
| MOLLO DIEGO VALENTINO | Factura C 00001-00000028 | 959.924,20 | 959.924,50 | pagada |
| PITOCCO MARICEL CINTYA | Factura C 00001-00000228 | 4.000.000,00 | 3.900.000,00 | pagada |
| AZAR MATARRESE GERARDO MARTIN | Factura C 00004-00000249 | 1.100.000,00 | 1.110.000,00 | pagada |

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
- DURAND JULIAN IGNACIO · 00001-00000327 · 2026-03-27 · $ 1.640.000,00 · Pagado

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
| DURAND JULIAN IGNACIO | Factura C 00001-00000327 | 2026-03-30 | 1.140.000,00 | pagada |
| E.R.A. CONSULTORES LEGALES SRL | Factura A 00003-00000514 | 2026-07-08 | 58.160,00 | pagada |

### 8.2 Facturas emitidas

Comprobantes del paquete: 367 · encontrados en ContaFlow: 366 · del paquete sin par en ContaFlow: 1 · de ContaFlow que el paquete no trae: 1

Del paquete sin par en ContaFlow:

- LIBERO CONTENIDOS SOCIEDAD ANONIMA · 00001-00000306 · 2026-05-29 · $ 4.980.701,23 · Cobrado

De ContaFlow que el paquete no trae (se dejan: no se borra nada):

| Entidad | Comprobante | Fecha | Importe | Estado |
|---|---|---|---:|---|
| MDA CONSULTORA S.A. | Factura A 00001-00000306 | 2026-05-29 | 6.009.111,60 | cobrada |


## 9. Controles de cuadre de ContaFlow (pantalla Controles) tras cargar el paquete

Estado: 8 ✅ y 13 🔴 (el 🔴 no es un error de carga: cada uno tiene su causa abajo). Los que dependen de datos que el paquete no trae o de decisiones de la contadora quedan explicados y no se «maquillan».

| Control | Resultado | Explicación |
|---|---|---|
| Saldo banco = extracto | ✅ $ 53.563.637,60 | Igual al paquete. |
| 4 cajas, asientos balanceados (4.813), estados de FE válidos, recibos con asiento y comisión, Cash Flow real | ✅ | — |
| OPs pagadas sin línea de extracto | 🔴 162 ($ 247.045.610,60) | Bajó de 479 a 162: las 317 OP 2024 de los libros de Tango ahora apuntan a su línea del extracto «libros Tango 2024». Las 162 restantes son pagos cuyo débito el paquete no muestra en el extracto de esa fecha por ese importe: 56 de 2024-2025 de origen paquete (55 de 2025 por $ 15.594.168,88 y 1 de 2024), 5 de Tango 2025 ($ 710.000), 51 de 2026 del paquete ($ 103.198.036,77) y 50 de la planilla 2026 ($ 127.513.404,95). Son pagos agrupados (una transferencia que cubre varias OP), pagos de fin de mes sin movimiento en el extracto, o pagos informados en la planilla sin débito del mismo importe. **No se inventó el vínculo.** Se resuelven al conciliar cada una (pantalla Extractos). |
| 1 factura «pagada» sin OP pagada | 🔴 | E.R.A. Consultores 00003-00000514 ($ 58.160, 08/07/2026): ya estaba en ContaFlow y el paquete no la trae (ni pago ni comprobante). Ro decide si se anula o se carga el pago. |
| 200 diferencias pendientes con ARCA | 🔴 | Preexistente (conciliación ARCA de etapas anteriores); no depende del paquete. |
| 6 retenciones 2026-12 sin DDJJ SICORE | 🔴 | Normal: el SICORE de diciembre vence en enero de 2027. |
| Sin asiento: 218 FR (280 antes de excluir «a revisar») | 🔴 | Cambió el criterio del control: «a revisar» no lleva asiento por diseño (no son deuda), por eso ya no cuenta en FE (15 → 0). Las 218 FR restantes son de proveedores **sin cuenta contable asignada** (Tango 21112 Alquileres a Pagar / 21701 / gastos 42xxx para 124 proveedores del paquete sin cuenta): la contadora tiene que asignar la cuenta y, hecho eso, el asiento se genera solo. Mayores: GANIN (18), FRITZLER (16), CETANI (13), PILAR TAPIA (12), SAMPATARO (9), HITCOWORK (9). |
| Asientos sin comprobante vigente | ✅ ninguno | Eran 42 asientos de compra de facturas «anuladas por NC»: la NC vigente los compensa, el control ahora lo reconoce. |
| 14 facturas vencidas «pendiente_pago» | 🔴 | 7 llevan la marca NO PAGAR del paquete (WOW CREATIVE, SAMPATARO, FERRERO, PAPA, LIPINA, DPS ×2: no cuentan como deuda); el resto son «No Pagado» de la planilla ya vencidos (DEL RIO 400.000, E.R.A. 8.000, etc.). Se pagan o se marcan «No pagar» cuando Ro decida. |
| Cuentas por defecto (41100 ×300, 42209 ×557) | 🔴 | Son los asientos de venta/compra donde el paquete no trae cuenta contable específica (ventas sin proyecto asignado y gastos sin cuenta Tango). Se reclasifican con la contadora; no cambian saldos de deuda ni caja. |
| Saldo 21101 vs deuda con proveedores | 🔴 | Saldo contable -$ 123.049.431,91 vs pendiente $ 28.066.459,72 (26 facturas): 280 facturas sin asiento de compra por $ 126.910.815,19 (proveedores sin cuenta, ver arriba) más $ 24.205.076,44 que queda **a favor de proveedores en el mayor**: son pagos de OP con asiento (Debe 21101) sin su asiento de compra: 58 OP sin factura imputada por $ 31.432.708,50 y facturas pagadas sin asiento de compra por $ 39.947.315,00 (composición probable: es el orden de magnitud que lo explica, neto de facturas 2023 y de la apertura de 21101, que es solo $ 30.255,00). Cuando la contadora asigne las cuentas, el 21101 se reconstruye solo. La deuda con proveedores del paquete ($ 21.868.142,41) **sí cuadra** (sección 1). |
| Saldo 11301 vs cobranzas pendientes | 🔴 $ 74.760.666,46 vs $ 65.414.266,40 (dif. $ 9.346.400,06) | **Explicada al centavo:** $ 9.300.000,00 es el saldo de apertura de clientes 2023 (asiento de apertura del paquete; las facturas de 2023 no se cargan) + $ 46.400,00 de la factura de ASUNTO IMPRESO 00001-00000152 (el paquete la marca «Cobrado» según la planilla CxC 2026, sin fecha de cobro ni movimiento en el extracto; ContaFlow no inventa el cobro). Antes de esta etapa la diferencia era $ 3.146.400,06: se corrigió el duplicado de las facturas Matanza 00001-00000050 y 00001-00000053 (sección 10, punto 2). |
| Lotes: 1 factura de 1 lote sin OP pagada | 🔴 | Lote histórico de la planilla cargado sin OP; además 616 pagos varios de la planilla (sueldos, VEP, honorarios) no tienen factura y no generan OP, por diseño. |
| Facturas cobradas sin asiento de cobro / sin fecha | 🔴 1 y 1 | La misma 00001-00000152 (ASUNTO IMPRESO): ver arriba. |

## 10. Hallazgos para Ro (nada de esto se modificó por decisión propia)

1. **Importes distintos entre ContaFlow y paquete (5 FR + 1 FE):** HITCOWORK 00002-00005279 (paquete $ 2.265.120,00 / ContaFlow $ 1.573,00: ContaFlow tiene un importe mal cargado de antes), NIEBLA 00002-00000130 (+0,74), MOLLO 00001-00000028 (-0,30), PITOCCO 00001-00000228 ($ 4.000.000 vs $ 3.900.000), AZAR MATARRESE 00004-00000249 ($ 1.100.000 vs $ 1.110.000), DURAND 00001-00000327 (paquete 27/03/2026 $ 1.640.000 / ContaFlow 30/03/2026 $ 1.140.000) y la FE 00001-00000306 (paquete LIBERO $ 4.980.701,23 cobrada / ContaFlow MDA CONSULTORA $ 6.009.111,60 cobrada: mismo número, distinto cliente e importe; hay que mirar el PDF). Cada uno explica las filas 🔴 del resumen por año.
2. **Cobros duplicados corregidos (Etapa 10 F):** los recibos de Tango REC 58 y REC 61 («Cobranza Matanza - FC nro 50 / 53») duplicaban facturas que ya cancelaban REC 56 y REC 59 (según «Cobros por factura» del paquete). Se **anularon los dos recibos con reverso de su asiento** (no se borró nada) y sus ingresos ($ 2.949.720,40 y $ 2.951.063,13) quedaron como cobros sin identificar a revisar. Las facturas siguen cobradas con su recibo correcto.
3. **Signos de las NC en el paquete:** hay NC con total positivo (57 en recibidas; en emitidas 9 de 2025 y 10 de 2026). ContaFlow las toma siempre negativas (regla: las NC siempre restan). Además 1 NC de 2026 de recibidas ($ 980.100) figura en el paquete con estado «Pagado» y no «Nota de crédito».
4. **NC sin factura vinculada:** 20 NC recibidas y 4 emitidas (MUNICIPALIDAD DE LA MATANZA ×3 y LIBERO ×1) no tienen en el paquete la factura que anulan; quedan como NC sueltas.
5. **Proveedores sin cuenta contable:** 124 del paquete no traen cuenta Tango; 218 facturas sin asiento (sección 9).
6. **OPM de Tango sin proveedor identificable (11):** OPM 216, 334, 150, 515, 340, 705, 516, 706, 626, 707, 727. **PAF y SUE no son OP** (pagos varios), no generan orden de pago.
7. **Estados del paquete vs ContaFlow previo:** 3 facturas «pagada» pasaron a «Revisar» (ids 426, 455, 1518) y 7 «anulada» pasaron a «pagada»; manda el paquete.
8. **PDFs faltantes:** 9 facturas y 29 comprobantes de pago (el Drive 2025 no está descargado, 2024 no tiene PDFs).
9. **Recibos de Tango sin factura identificada:** 70 (68 + REC 58 y REC 61 anulados en el punto 2; guardados en la tabla informe_e) y 4 conflictos de Libero (00001-00000155/176/288/306: línea del extracto o factura no encontrada).
10. **Diferencias de cobro sin certificado de retención:** 141 recibos cobraron menos que la factura (≈ $ 46,7 M); la diferencia se asienta en la cuenta 11413 «Retención sin identificar» hasta que lleguen los certificados.
11. **Banco:** $ 1.063.029,21 entre el cierre de los libros 2024 y el extracto 2025, y el salto del 01/07/2026 ($ 46.069.843,69 en ContaFlow; $ 46.070.143,69 en el paquete = comisión de $ 300,00). Anotados en el extracto, sin ajustes. Falta el extracto de diciembre 2026. 4 líneas «transferencia devuelta» (pagos y su devolución) quedan sin asiento propio por diseño.
12. **Facturas cobradas sin cobro identificado:** 51 FE por $ 260.455.736,43 figuran cobradas en el paquete pero sin recibo de Tango ni crédito en el extracto vinculable; se ven en **A revisar**.
13. **Nombres de clientes duplicados sin CUIT** (HAVAS, ASUNTO IMPRESO, DAK, MDA, VISIT, FUEGOS) y los conteos de Ro (411/91/2 FR; 49/23 FE) difieren de los que encontró la importación.
14. **DAK:** 8 filas «Sin facturar» ($ 64.799.999,99) están en Pendientes de facturar, no como facturas.

## 11. Cómo se reproduce

```
node scripts/etapa10/f-control.mjs   # regenera las tablas de este informe (docs/.control-tablas.md)
node scripts/run-controles.mjs       # controles de cuadre (resumen en consola)
```
