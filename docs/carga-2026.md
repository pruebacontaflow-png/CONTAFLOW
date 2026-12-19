# Carga completa del año 2026 (etapa 9)

Origen: carpeta «00. Año 2026» de Ro, abierta solo para lectura. Copias en `datos/2026/` y `facturas-pdf/2026/` (no se suben a GitHub).
Scripts: `scripts/etapa9/`. Backup antes de cada bloque en `backups/`.

## Bloque 1 — Bancos

| Qué | Cargado | Salteado | Conciliación contra la fuente |
|---|---|---|---|
| Enero a junio (archivo anual) | 854 líneas | Julio del archivo anual (145) | 23.418.251,19 → 84.949.435,82, sin saltos internos |
| Julio a noviembre (reemplaza el extracto viejo) | 698 líneas | — | 38.879.592,13 → 53.563.637,60, sin saltos |
| Julio en los dos archivos | — | — | 145 líneas contra 145, idénticas |
| Comentarios, Empresa Fantasía, Comentario Ro, Cta. Tango | En cada línea | — | |
| Asientos por reglas (borrador) | 491: 114 comisiones, 284 impuesto Ley 25.413, 74 SIRCREB, 19 marcadas «Comisión Bancaria» | — | Todos balanceados, $33.584.630,49 |

Pendientes de la etapa 8 resueltos: asiento de «Suscripción al Periódico Acción» (2025) y factura 00000338 (pasó a «cobro pendiente»).

### A revisar
1. **Salto de saldo entre el 30/06 y el 01/07: $46.069.843,69.** El archivo anual termina junio en $84.949.435,82 y julio arranca en $38.879.592,13 en los dos archivos. Faltan egresos (o sobran ingresos) en algún punto de enero a junio; el archivo no permite saber dónde. Pedir al banco los extractos originales de enero a junio.
2. «IVA-Ali Adic RG 2408 s/Comis» (23 líneas, $21.861) no tiene regla: queda sin conciliar.

## Bloque 2 — PDF de facturas de proveedores

| Qué | Cantidad |
|---|---|
| Archivos en la carpeta | 910 |
| Facturas vinculadas a su PDF | 788 (las 780 de 2026 y 8 de 2025) |
| — por CUIT y número | 701 |
| — por CUIT, número e importe (punto de venta distinto) | 20 |
| — por número e importe (el PDF no trae el CUIT) | 45 |
| — por carpeta y número | 19 |
| — imagen o escaneado, verificado a ojo | 3 |
| Facturas 2026 sin PDF | 0 |
| Comprobantes sin factura en ContaFlow | 110 |
| Otros archivos sin vincular | 7 |

Copias en `facturas-pdf/2026/<proveedor>/`.

### A revisar: punto de venta distinto entre la planilla y el comprobante
Se vinculó el PDF; el dato cargado no se cambió.

| Proveedor | Cargado | Punto de venta del PDF |
|---|---|---|
| DAHLMAN LEANDRO ANIBAL ANDRES | 00002-00000263 | 00001 |
| DAHLMAN LEANDRO ANIBAL ANDRES | 00002-00000260 | 00001 |
| DAHLMAN LEANDRO ANIBAL ANDRES | 00002-00000273 | 00001 |
| DAHLMAN LEANDRO ANIBAL ANDRES | 00002-00000270 | 00001 |
| DAHLMAN LEANDRO ANIBAL ANDRES | 00002-00000257 | 00001 |
| DAHLMAN LEANDRO ANIBAL ANDRES | 00002-00000266 | 00001 |
| DAHLMAN LEANDRO ANIBAL ANDRES | 00002-00000268 | 00001 |
| DAHLMAN LEANDRO ANIBAL ANDRES | 00002-00000274 | 00001 |
| DAHLMAN LEANDRO ANIBAL ANDRES | 00002-00000265 | 00001 |
| DAHLMAN LEANDRO ANIBAL ANDRES | 00002-00000259 | 00001 |
| DAHLMAN LEANDRO ANIBAL ANDRES | 00002-00000258 | 00001 |
| DAHLMAN LEANDRO ANIBAL ANDRES | 00002-00000267 | 00001 |
| FERRARO JOSE EZEQUIEL | 00001-00000418 | 00002 |
| FERRARO JOSE EZEQUIEL | 00001-00000423 | 00002 |
| FERRARO JOSE EZEQUIEL | 00001-00000427 | 00002 |
| FERRARO JOSE EZEQUIEL | 00001-00000428 | 00002 |
| FERRARO JOSE EZEQUIEL | 00001-00000429 | 00002 |
| SPS NOMINAS S.R.L. | 00001-00000372 | 00002 |
| SPS NOMINAS S.R.L. | 00001-00000373 | 00002 |
| SPS NOMINAS S.R.L. | 00001-00000379 | 00002 |

### A revisar: comprobantes que no están cargados como factura
Pueden ser facturas que faltan cargar (incluye algunas de 2025 y algunas a nombre de otra empresa).

- **ADVERTISING** (4): 00001-00000544, 00001-00000545, 00001-00019222, 00001-00019301
- **AISEN Leila** (2): 00005-00000244, 00005-00000008
- **AZAR Gerardo** (2): 00001-00000002, 00004-00000250
- **AZAR Ricardo** (2): 00001-00000003, 00001-00000001
- **BAULERA** (5): 00002-00000206, 00002-00000268, 00002-00000329, 00002-00000384, 00002-00000438
- **BRANDS Florencia** (4): 00001-00000082, 00001-00000089, 00001-00000002, 00001-00000003
- **CALIFANO Natalia** (2): 00005-00000148, 00005-00000004
- **CANGARO Gustavo** (2): 00001-00000354 ⚠️, 00001-00000004 ⚠️
- **CASAMIQUELA Sheila** (2): 00002-00000237, 00002-00000009
- **CORSINI Guido** (4): 00003-00000203, 00003-00000024, 00001-00000043, 00001-00000005
- **Costos MOSCU** (2): 00002-00002248, 00002-00000227
- **DALHMAN Leandro** (2): 00001-00000261, 00001-00000017
- **DE ALBA Sebastian (ADINNOV)** (6): 00004-00000321 ⚠️, 00004-00000332 ⚠️, 00004-00000335 ⚠️, 00004-00000022 ⚠️, 00004-00000024 ⚠️, 00004-00000025 ⚠️
- **DIAZ Mario Oscar** (2): 00003-00008517, 00003-00000364
- **DURAND Julian** (3): 00001-00000328, 00001-00000016, 00001-00000017 ⚠️
- **ERA Legales** (6): 00003-00002906, 00003-00000382, 00003-00000383, 00003-00000384, 00003-00000385, 00003-00000372 ⚠️
- **ESPACIO TECH (AREA 3)** (4): 00010-00008264, 00010-00008403, 00010-00000631, 00010-00000641
- **FALKE Sofia** (2): 00001-00000009, 00001-00000002
- **FRITZLER Ariel** (2): 00004-00000308, 00004-00000021
- **GOLDSZIER ALAN** (4): 00003-00000127, 00003-00000003, 00003-00000001, 00003-00000133
- **JINKIS Tomas** (4): 00001-00000069, 00001-00000068, 00001-00000002, 00001-00000001
- **MASSIMINO Valeria** (2): 00004-00000016, 00004-00000002
- **MONTON Maria Belen** (2): 00002-00000001 ⚠️, 00002-00000136 ⚠️
- **PELLEGRINO Andrea (Corsini Guido)** (1): 00003-00000225
- **PITOCCO Maricel** (7): 00001-00000169, 00001-00000174, 00001-00000195, 00001-00000008, 00001-00000009, 00001-00000010, 00001-00000011
- **POCLAVA Javier** (2): 00003-00000219, 00003-00000013
- **RICHARTE Javier** (6): 00002-00000859, 00002-00000860, 00002-00000861, 00002-00000020, 00002-00000021, 00002-00000022
- **RUGERI Silvia** (2): 00002-00000133, 00002-00000005
- **SLESINGER Verena** (2): 00002-00001747 ⚠️, 00002-00000078 ⚠️
- **SLIPAK Romina** (1): 00001-00000566 ⚠️
- **SPINA Rocio** (1): 00001-00000056
- **SPINA Sebastian** (2): 00002-00000082, 00002-00000001
- **TAPIA Pilar** (2): número no leído ⚠️, número no leído ⚠️
- **TECSER** (8): 00003-00013622, 00003-00013623, 00003-00014372, 00003-00014373, 00003-00015714, 00003-00000440, 00003-00000507, 00003-00000508
- **TORNESE Vanina** (2): 00002-00000631 ⚠️, 00002-00000002 ⚠️
- **WACIARZ Diego** (4): 00003-00000017, 00003-00000417, 00003-00000376, 00003-00000015

⚠️ = el PDF no muestra el CUIT de IT Click.

### Otros archivos sin vincular
- ISASTI Manuel/CXP - ARCA - Agencia de Recaudación y Control Aduanero manuel isasti micale.pdf: PDF escaneado sin texto
- ISASTI Manuel/CXP - CBU.pdf: no parece un comprobante
- MASIP Santiago/WhatsApp Image 2026-12-01 at 11.42.29 AM.jpeg: no parece un comprobante
- PADULA Maria Pilar/CXP - ARCA - Agencia de RecaudaciÃ³n y Control Aduanero.pdf: PDF escaneado sin texto
- PADULA Maria Pilar/CXP - IMG_4184.PNG: no parece un comprobante
- ROLANDI Mariana/CXP - CONSTANCIA ARCA MARIANA ROLANDI.pdf: no parece un comprobante
- ROLANDI Mariana/CXP - SUPERVIELLE MARIANA ROLANDI.pdf: no parece un comprobante

### Archivos repetidos para una misma factura (se usó uno)
- 01. Facturas de Proveedores - 2026/CORSINI Guido/CXP - 27229135940_011_00003_00000201.pdf · 01. Facturas de Proveedores - 2026/PELLEGRINO Andrea (Corsini Guido)/CXP - 27229135940_011_00003_00000201.pdf
- 01. Facturas de Proveedores - 2026/CORSINI Guido/CXP - 27229135940_011_00003_00000205.pdf · 01. Facturas de Proveedores - 2026/PELLEGRINO Andrea (Corsini Guido)/CXP - 27229135940_011_00003_00000205.pdf
- 01. Facturas de Proveedores - 2026/DEL RIO Fernando/CXP - 20227237105_011_00001_00000003.pdf · 01. Facturas de Proveedores - 2026/DEL RIO Fernando/temp_20227237105_011_00001_00000003.docx
- 01. Facturas de Proveedores - 2026/FALKE Sofia/CXP - Factura noviembre - Aeropuertos(1).pdf · 01. Facturas de Proveedores - 2026/FALKE Sofia/CXP - Factura noviembre - Aeropuertos.pdf
- 01. Facturas de Proveedores - 2026/RAMOS Raul/CXP - 20253450879_011_00003_00000788 It Click(1).pdf · 01. Facturas de Proveedores - 2026/RAMOS Raul/CXP - 20253450879_011_00003_00000788 It Click.pdf

## Bloque 3 — Órdenes de pago 2026

Una OP (origen `planilla_2026`) por cada pago real identificado. Solo se generó cuando las facturas menos las retenciones **certificadas** dan lo pagado (tolerancia de $1 por redondeo). No se calculó ninguna retención.

| Qué | Cantidad |
|---|---|
| Órdenes de pago generadas (OP 2026-0002 a 2026-0567) | 566 |
| Facturas canceladas (total o en parte) | 748 |
| Importe neto pagado | $1.037.833.361,64 |
| Retenciones con certificado | $10.416.300,86 |
| Conciliadas con su línea del extracto | 512 |
| Sin conciliar | 54 (36 posteriores al último día del extracto) |
| Con comprobante adjunto | 542 |

Cómo se identificó cada una: OP Tango 42, comprobante 382, comprobante (imagen) 87, extracto 22, varias transferencias 31, pago parcial 2.

**Cuenta 21101:** saldo $738.842,87. El control contra las facturas pendientes todavía no cierra; el detalle está en "Controles de cuadre" al final.

### A revisar: comprobantes que no generaron OP (77)
| Archivo (dentro de 02. Pago de Proveedores) | Importe | Motivo |
|---|---|---|
| ABRIL/Comprobante de Pago - Kuravsky Dario - FC Nro 846, 849 y 850.pdf | $1.768.290,00 | diferencia de importe: facturas 2178000, pagado 1768290, diferencia 409710 sin certificado que la explique |
| ABRIL/ERA LEGALES/Comprobante de Pago - ERA Legales - FC Nro 2882, 2883,2919, 2920 y 2921.jpeg | — | comprobante en imagen: no hay línea del extracto por 2946635,57 menos retenciones certificadas |
| ABRIL/GEO MEDIA/Comprobante de Pago Involuntario - Geo Media.pdf | $5.621.852,07 | el comprobante no dice qué factura paga |
| ABRIL/TECSER/Comprobante de Pago - TECSER - FC Nro 14243 y 14244.jpeg | — | la factura 14244 de TECSER no está cargada o ya tiene OP |
| AGOSTO/Comprobante de Pago - Corsini Guido - FC Nro 211.pdf | $100.000,00 | la factura 211 de CORSINI GUIDO no está cargada o ya tiene OP |
| AGOSTO/Comprobante de Pago - Corsini Guido - FC Nro 214 y 215.pdf | $100.000,00 | la factura 215 de CORSINI GUIDO no está cargada o ya tiene OP |
| AGOSTO/Comprobante de Pago - WASABI VENTURES - SIN FC.pdf | $2.450.000,00 | el comprobante no dice qué factura paga |
| AGOSTO/Comprobante de Pago DUPLICADO - Aisen Leila - FC Nro 269.pdf | $50.000,00 | el comprobante no dice qué factura paga |
| DICIEMBRE/Comprobante de Pago - Corsini Guido - FC Nro 221 y 223.pdf | $120.000,00 | la factura 223 de CORSINI GUIDO no está cargada o ya tiene OP |
| DICIEMBRE/SLESINGER VERENA/comprobante-operacion-468726702.pdf | $1.280.000,00 | el comprobante no dice qué factura paga |
| ENERO/Comprobante de Pago - Kuravsky Dario - FC Nro 811, 812, 821 y 822.pdf | $859.810,00 | diferencia de importe: facturas 968000, pagado 859810, diferencia 108190 sin certificado que la explique |
| ENERO/Comprobante de Pago - La Meridional - Seguro AP.pdf | $47.000,00 | no se identifica el proveedor |
| ENERO/Comprobante de Pago - La Meridional - Seguro PC.pdf | $133.000,00 | no se identifica el proveedor |
| ENERO/Comprobante de Pago - Rabinovich Sergio - FC Nro 818 y 820.pdf | $1.927.250,00 | la factura 820 de RABINOVICH SERGIO ADRIAN no está cargada o ya tiene OP |
| ENERO/Comprobante de Pago - Waciarz Diego - FC Nro 362.pdf | $463.921,00 | la factura 362 de WACIARZ DIEGO no está cargada o ya tiene OP |
| ENERO/Comprobante de Pago Total - Libero Contenidos - FC Nro 99.pdf | $3.536.556,12 | la factura ya tiene la OP 2025-0556 cargada antes |
| FEBRERO/Comprobante de Pago - Konsztadt Maximiliano - FC Nro 173.PDF | $250.000,00 | diferencia de importe: facturas 260000, pagado 250000, diferencia 10000 sin certificado que la explique |
| FEBRERO/Comprobante de Pago - Kuarzo Argentina - FC Nro 22149.PDF | $4.381.022,00 | la factura ya tiene la OP 2025-0471 cargada antes |
| FEBRERO/Comprobante de Pago - Kuravsky Dario - FC Nro 832 y 833.PDF | $461.490,00 | diferencia de importe: facturas 484000, pagado 461490, diferencia 22510 sin certificado que la explique |
| FEBRERO/Comprobante de Pago - Seguros PC - La Meridional.pdf | $26.731,87 | no se identifica el proveedor |
| FEBRERO/Comprobante de Pago Diferencia - Kuarzo Argentina - FC Nro 22149.PDF | $1.069.631,40 | el comprobante no dice qué factura paga |
| JULIO/Comprobante de Pago - Armando Carlos - Plataforma AI.pdf | $897.000,00 | no se identifica el proveedor |
| JULIO/Comprobante de Pago - Kuravsky Dario - FC Nro 858 y 859.pdf | $1.000.810,00 | diferencia de importe: facturas 1149500, pagado 1000810, diferencia 148690 sin certificado que la explique |
| JULIO/Comprobante de Pago - Pilo Yamila - FC Nro 202.jpeg | — | comprobante en imagen: no hay línea del extracto por 6638447,2 menos retenciones certificadas |
| JULIO/Comprobante de Pago - Richarte Javier - FC Nro 876 y 877.pdf | $570.000,00 | diferencia de importe: facturas 630000, pagado 570000, diferencia 60000 sin certificado que la explique |
| JULIO/Comprobante de Pago - WASABI VENTURES - Cancela Crédito Parcial.pdf | $3.000.000,00 | el comprobante no dice qué factura paga |
| JULIO/Comprobante de Pago - WASABI VENTURES - Cancela Crédito.pdf | $10.000.000,00 | el comprobante no dice qué factura paga |
| JULIO/Comprobante de Pago - WASABI VENTURES - Crédito Parcial.pdf | $3.000.000,00 | el comprobante no dice qué factura paga |
| JULIO/Comprobante de Pago Parcial - WASABI VENTURES - Cancela Crédito.pdf | $1.720.000,00 | el comprobante no dice qué factura paga |
| JUNIO/Comprobante de Pago - Kuravsky Dario - FC Nro 1098 y 1097.pdf | $950.000,00 | la factura 1097 de KURAVSKY DARIO JAVIER no está cargada o ya tiene OP |
| JUNIO/Comprobante de Pago - Munne Pablo - FC Nro 43, 45 y 46.pdf | $1.100.000,00 | diferencia de importe: facturas 1050000, pagado 1100000, diferencia -50000 sin certificado que la explique |
| MARZO/Comprobante de Pago - Azar Matarrese - FC Nro 782.jpeg | — | la factura 782 de AZAR MATARRESE GERARDO MARTIN no está cargada o ya tiene OP |
| MARZO/Comprobante de Pago - Dahlman Leandro - FC Nro 263.jpeg | — | comprobante en imagen: no hay línea del extracto por 1500000 menos retenciones certificadas |
| MARZO/Comprobante de Pago - ERA Legales - FC Nro 2851 y 2852.jpeg | — | comprobante en imagen: no hay línea del extracto por 582233,86 menos retenciones certificadas |
| MARZO/Comprobante de Pago - HIT Cowork - FC Nro 958 y 811.jpeg | — | la factura 811 de HITCOWORK SA S. A. no está cargada o ya tiene OP |
| MARZO/Comprobante de Pago - Kuravsky Dario - FC Nro 839 y 840.jpeg | — | comprobante en imagen: no hay línea del extracto por 484000 menos retenciones certificadas |
| MARZO/Comprobante de Pago - La Meridional - Poliza 00009246853.pdf | $293.711,19 | no se identifica el proveedor |
| MARZO/Comprobante de Pago - La Meridional - Poliza 00009248879.pdf | $17.571,65 | no se identifica el proveedor |
| MARZO/Comprobante de Pago - Lipina Lucas - FC Nro 613.pdf | $180.000,00 | la factura 613 de LIPINA CHAPIRO LUCAS JOEL no está cargada o ya tiene OP |
| MARZO/Comprobante de Pago - Rabinovich Sergio - FC Nro 839.jpeg | — | la factura 839 de RABINOVICH SERGIO ADRIAN no está cargada o ya tiene OP |
| MARZO/Comprobante de Pago - Seguros Pc - Poliza 000000354642.pdf | $56.345,00 | no se identifica el proveedor |
| MARZO/Comprobante de Pago - Wasabi Ventures - Cargas Sociales.pdf | $4.500.000,00 | el comprobante no dice qué factura paga |
| MAYO/Comprobante de Pago - Corsini Guido - FC Nro 205.pdf | $50.000,00 | la factura 205 de CORSINI GUIDO no está cargada o ya tiene OP |
| MAYO/Comprobante de Pago - Jinkis Lucas.pdf | $10.000.000,00 | no se identifica el proveedor |
| MAYO/Comprobante de Pago - Pitocco Maricel - FC Nro 207.pdf | $3.650.000,00 | diferencia de importe: facturas 4300000, pagado 3650000, diferencia 650000 sin certificado que la explique |
| MAYO/Comprobante de Pago - Rabinovich Sergio - FC Nro 849.pdf | $250.000,00 | la factura 849 de RABINOVICH SERGIO ADRIAN no está cargada o ya tiene OP |
| MAYO/Comprobante de Pago - Richarte Javier - FC Nro 870 y 871.jpeg | — | comprobante en imagen: no hay línea del extracto por 420000 menos retenciones certificadas |
| MAYO/Comprobante de Pago Parcial - Pitocco Maricel - FC Nro 207.pdf | $650.000,00 | diferencia de importe: facturas 4300000, pagado 650000, diferencia 3650000 sin certificado que la explique |
| MAYO/GEO MEDIA/Comprobante de Pago - Geo Media - FC Nro 2554.pdf | $2.785.123,97 | diferencia de importe: facturas 13000000, pagado 2785123,97, diferencia 10214876,03 sin certificado que la explique |
| MAYO/GEO MEDIA/Comprobante de Pago - Geo Media - FC Nro 2560.jpeg | — | comprobante en imagen: no hay línea del extracto por 4000000 menos retenciones certificadas |
| MAYO/GEO MEDIA/Comprobante de Pago - Geo Media - FC Nro 2564.pdf | $1.966.942,15 | diferencia de importe: facturas 2000000, pagado 1966942,15, diferencia 33057,85 sin certificado que la explique |
| MAYO/GEO MEDIA/Comprobante de Pago Parcial - Geo Media - FC Nro 2554.pdf | $10.000.000,00 | diferencia de importe: facturas 13000000, pagado 10000000, diferencia 3000000 sin certificado que la explique |
| NOVIEMBRE/Comprobante de Pago - Casabene Jose - FC Nro 2107 y 2108.pdf | $1.280.000,00 | la factura 2107 de CASABENE JOSE ANDRES no está cargada o ya tiene OP |
| NOVIEMBRE/Comprobante de Pago - Durand Julian - FC Nro 75 y 344.pdf | $760.000,00 | la factura 75 de DURAND JULIAN IGNACIO no está cargada o ya tiene OP |
| NOVIEMBRE/Comprobante de Pago - La Meridional - Seguro PC Poliza 362317.pdf | $47.808,90 | no se identifica el proveedor |
| NOVIEMBRE/DE ALBA/Comprobante de Pago - De Alba Sebastian - FC Nro 332 y 335.pdf | $1.459.093,60 | la factura 335 de DE ALBA SEBASTIAN no está cargada o ya tiene OP |
| OCTUBRE/Comprobante de Pago - Cangaro Gustavo - FC Nro 354.jpeg | — | la factura 354 de CANGARO GUSTAVO ADRIAN no está cargada o ya tiene OP |
| OCTUBRE/Comprobante de Pago - Meridional - Poliza 362317.pdf | $16.100,00 | no se identifica el proveedor |
| OCTUBRE/Comprobante de Pago - Monton Maria - FC Nro 136.jpeg | — | la factura 136 de MONTON MARIA BELEN no está cargada o ya tiene OP |
| OCTUBRE/Comprobante de Pago - Munne Pablo - FC Nro 48.pdf | $1.300.000,00 | diferencia de importe: facturas 1350000, pagado 1300000, diferencia 50000 sin certificado que la explique |
| OCTUBRE/Comprobante de Pago - Tornese Vanina - FC Nro 631.jpeg | — | la factura 631 de TORNESE VANINA LAURA no está cargada o ya tiene OP |
| OCTUBRE/comprobante-operacion-466397487.pdf | $75.000,00 | no se identifica el proveedor |
| OCTUBRE/DE ALBA SEBASTIAN/Comprobante de Pago - De Alba Sebastian - FC Nro 332.jpeg | — | la factura 332 de DE ALBA SEBASTIAN no está cargada o ya tiene OP |
| OCTUBRE/ERA LEGALES/Comprobante de Pago - ERA Legales - FC Nro 3019, 3020, 514, 3018 y 3083.jpeg | — | comprobante en imagen: no hay línea del extracto por 3168955,92 menos retenciones certificadas |
| SEPTIEMBRE/Comprobante de Pago - Jinkis Tomás - FC Nro 85 y 84.pdf | $1.000.000,00 | diferencia de importe: facturas 1066020,12, pagado 1000000, diferencia 66020,12 sin certificado que la explique |
| SEPTIEMBRE/Comprobante de Pago - La Meridional - Poliza 9267542.pdf | $41.284,34 | no se identifica el proveedor |
| SEPTIEMBRE/Comprobante de Pago - Lucas Jinkis.pdf | $9.000.000,00 | no se identifica el proveedor |
| SEPTIEMBRE/Comprobante de Pago - Morello Mariana.pdf | $750.000,00 | el comprobante no dice qué factura paga |
| SEPTIEMBRE/Comprobante de Pago - Slipak Romina - FC Nro 566.jpeg | — | la factura 566 de SLIPAK ROMINA MELISA no está cargada o ya tiene OP |
| SEPTIEMBRE/Comprobante de Pago - Sobol Julian - FC Nro 8 y 9.pdf | $240.000,00 | la factura 8 de SOBOL JULIAN DARIO no está cargada o ya tiene OP |
| SEPTIEMBRE/DONBOX/Comprobante de Pago - Donbox Palermo - FC Nro 673.pdf | $356.000,00 | no se identifica el proveedor |
| DICIEMBRE/DIAZ MARIO/O_P_0000100000658.pdf | $729.357,91 | OP Tango 100000658: facturas 740250,05 ≠ neto 729357,91 + retención 21784,28 |
| NOVIEMBRE/DE ALBA/O_P_0000100000642.pdf | $1.459.093,40 | OP Tango 100000642: la factura 335 no está cargada o ya tiene OP |
| OCTUBRE/DE ALBA SEBASTIAN/O_P_0000100000629.pdf | $1.042.593,40 | OP Tango 100000629: facturas no identificadas o incluye notas de crédito |
| OCTUBRE/ERA LEGALES/O_P_0000100000632.pdf | $3.084.241,21 | OP Tango 100000632: facturas 3168955,92 ≠ neto 3084241,21 + retención 50554,71 |
| SEPTIEMBRE/DONBOX/O_P_0000100000618.pdf | $356.000,00 | OP Tango 100000618: facturas 478000 ≠ neto 356000 + retención 16980,89 |
| SEPTIEMBRE/ESPACIO TECH/O_P_0000100000622.pdf | $853.050,00 | OP Tango 100000622: la factura 8637 no está cargada o ya tiene OP |

### A revisar: diferencias de importe en OP generadas (12)
La diferencia queda como saldo en 21101.

| Proveedor | Fecha | Pagado | Diferencia |
|---|---|---|---|
| E.R.A. CONSULTORES LEGALES SRL | 2026-07-31 | $2.501.325,15 | $-0,01 |
| GEO MEDIA S.A | 2026-11-17 | $40.988.287,19 | $0,01 |
| E.R.A. CONSULTORES LEGALES SRL | 2026-01-15 | $1.173.963,70 | $0,02 |
| SPINA ROCIO JAEL | 2026-02-03 | $641.769,43 | $0,50 |
| SPINA ROCIO JAEL | 2026-02-03 | $641.769,43 | $0,50 |
| E.R.A. CONSULTORES LEGALES SRL | 2026-02-06 | $573.954,68 | $0,07 |
| E.R.A. CONSULTORES LEGALES SRL | 2026-03-17 | $3.378.301,59 | $0,01 |
| DAHLMAN LEANDRO ANIBAL ANDRES | 2026-03-20 | $234.337,50 | $0,10 |
| PITOCCO MARICEL CINTYA | 2026-03-31 | $697.150,37 | $-0,02 |
| GEO MEDIA S.A | 2026-04-30 | $4.917.355,37 | $0,01 |
| GEO MEDIA S.A | 2026-05-19 | $25.126.929,66 | $0,01 |
| GEO MEDIA S.A | 2026-05-11 | $5.193.261,97 | $0,01 |

### Facturas con pago parcial (siguen pendientes)
| Proveedor | Factura | Total | Saldo |
|---|---|---|---|
| GEO MEDIA S.A | 00002-00002590 | $37.735.800,00 | $11.112.067,77 |

### Facturas 2026 figuradas como pagadas y sin OP (64, $98.759.240,38)
Su estado "pagada" viene de la planilla de Cuentas por Pagar; no se encontró un pago que se pueda cruzar con certeza.

- **BASILICO NATALIA BEATRIZ** (2): 00001-00000839 $500.000,00 (2026-03-03) · 00001-00000849 $250.000,00 (2026-04-30)
- **CANGARO GUSTAVO ADRIAN** (1): 00001-00000362 $763.559,00 (2026-10-22)
- **CASABENE JOSE ANDRES** (2): 00001-00002105 $640.000,00 (2026-10-05) · 00001-00002108 $640.000,00 (2026-11-02)
- **DAHLMAN LEANDRO ANIBAL ANDRES** (1): 00002-00000263 $1.500.000,00 (2026-03-03)
- **DE ALBA SEBASTIAN** (2): 00004-00000341 $2.117.500,00 (2026-11-03) · 00004-00000342 $423.500,00 (2026-11-03)
- **DURAND JAVIER ENRIQUE** (1): 00002-00000075 $380.000,00 (2026-11-02)
- **DURAND JULIAN IGNACIO** (1): 00001-00000344 $380.000,00 (2026-11-02)
- **E.R.A. CONSULTORES LEGALES SRL** (12): 00003-00002851 $291.116,93 (2026-03-03) · 00003-00002852 $291.116,93 (2026-03-03) · 00003-00002882 $291.116,93 (2026-04-23) · 00003-00002883 $291.116,93 (2026-04-23) · 00003-00002919 $1.717.539,89 (2026-04-23) · 00003-00002920 $323.430,91 (2026-04-23) · 00003-00002921 $323.430,91 (2026-04-23) · 00003-00003019 $323.430,91 (2026-10-22) · 00003-00003020 $323.430,91 (2026-10-22) · 00003-00003018 $1.875.553,57 (2026-10-22) · 00003-00000514 $58.160,00 (2026-10-22) · 00003-00003083 $588.380,53 (2026-10-22)
- **ESPACIO TECH SRL** (1): 00010-00008309 $929.280,00 (2026-06-16)
- **GEO MEDIA S.A** (5): 00002-00002549 $4.643.414,18 (2026-03-10) · 00002-00002551 $25.000.000,00 (2026-04-16) · 00002-00002554 $13.000.000,00 (2026-04-30) · 00002-00002560 $4.000.000,00 (2026-05-11) · 00002-00002564 $2.000.000,00 (2026-05-28)
- **HITCOWORK SA S. A.** (1): 00005-00000958 $4.467.320,00 (2026-03-03)
- **JINKIS TOMAS** (1): 00001-00000083 $1.000.000,00 (2026-09-03)
- **KONSZTADT MAXIMILIANO** (1): 00002-00000173 $260.000,00 (2026-02-06)
- **KURAVSKY DARIO JAVIER** (9): 00003-00000832 $302.500,00 (2026-02-06) · 00003-00000833 $181.500,00 (2026-02-06) · 00003-00000839 $302.500,00 (2026-03-03) · 00003-00000840 $181.500,00 (2026-03-03) · 00003-00000846 $1.694.000,00 (2026-04-16) · 00003-00000849 $302.500,00 (2026-04-16) · 00003-00000850 $181.500,00 (2026-04-16) · 00003-00000858 $181.500,00 (2026-07-31) · 00003-00000859 $968.000,00 (2026-07-31)
- **MONTON MARIA BELEN** (1): 00002-00000137 $660.000,00 (2026-10-23)
- **MUNNE PABLO** (4): 00001-00000043 $350.000,00 (2026-06-24) · 00001-00000045 $300.000,00 (2026-06-24) · 00001-00000046 $400.000,00 (2026-06-24) · 00001-00000048 $1.350.000,00 (2026-10-13)
- **PELLEGRINO ANDREA CLAUDIA** (6): 00003-00000205 $50.000,00 (2026-05-11) · 00003-00000211 $100.000,00 (2026-08-13) · 00003-00000214 $50.000,00 (2026-08-13) · 00003-00000215 $50.000,00 (2026-08-13) · 00003-00000221 $60.000,00 (2026-12-04) · 00003-00000223 $60.000,00 (2026-12-04)
- **PILO YAMILA NATALIA** (2): 00003-00000192 $5.714.971,00 (2026-04-10) · 00003-00000202 $6.638.447,20 (2026-07-13)
- **PITOCCO MARICEL CINTYA** (4): 00001-00000182 $1.350.000,00 (2026-02-25) · 00001-00000183 $750.000,00 (2026-02-25) · 00001-00000187 $627.923,69 (2026-02-25) · 00001-00000207 $4.300.000,00 (2026-05-29)
- **PSENNE SAMANTA PERLA** (2): 00002-00001098 $150.000,00 (2026-06-24) · 00002-00001097 $800.000,00 (2026-06-24)
- **RICHARTE JAVIER** (4): 00002-00000870 $210.000,00 (2026-05-11) · 00002-00000871 $210.000,00 (2026-05-11) · 00002-00000876 $210.000,00 (2026-07-08) · 00002-00000877 $420.000,00 (2026-07-08)
- **SOBOL JULIAN DARIO** (1): 00006-00000009 $60.000,00 (2026-09-08)

### Pagadas con OP pero sin comprobante guardado (23 facturas)
El pago se ve en el extracto o en la OP de Tango, pero no hay archivo de transferencia.

- **CABO LEANDRO EDUARDO** (1): 00002-00000143
- **CIBEIRA JUAN PABLO** (2): 00003-00014243 · 00003-00014244
- **FBR S.A** (1): 00001-00000293
- **GEO MEDIA S.A** (3): 00002-00002579 · 00002-00002580 · 00002-00002582
- **LIBERO CONTENIDOS SOCIEDAD ANONIMA** (2): 00010-00000100 · 00010-00000102
- **MAGLIOLO FACUNDO MARTIN** (2): 00001-00000002 · 00001-00000003
- **MATARRESE CLAUDIA MONICA** (1): 00002-00000782
- **NIEBLA KARINA MELISA** (1): 00002-00000133
- **PASTORINO JULIETA** (1): 00001-00000009
- **PITOCCO MARICEL CINTYA** (4): 00001-00000176 · 00001-00000184 · 00001-00000185 · 00001-00000219
- **SCI SOLUTIONS S.R.L.** (1): 00005-00005615
- **SPINA ROCIO JAEL** (1): 00001-00000060
- **TORNESE VANINA LAURA** (1): 00002-00000632
- **WACIARZ DIEGO** (1): 00003-00000428
- **ZADOROZNE NICOLAS ANDRES** (1): 00002-00000301

### Pagos del extracto a proveedores sin factura identificada (93)
| Fecha | Importe | Proveedor | Comentario del extracto |
|---|---|---|---|
| 2026-01-05 | $3.536.556,12 | LIBERO CONTENIDOS SOCIEDAD ANONIMA | Pago Proveedor Libero Contenidos FC Nro. 99 OP Nro 195 |
| 2026-01-13 | $463.921,00 | WACIARZ DIEGO |  |
| 2026-01-14 | $1.927.250,00 | RABINOVICH SERGIO ADRIAN |  |
| 2026-01-14 | $859.810,00 | KURAVSKY DARIO JAVIER | Pago Proveedor Kuravsky Dario FC Nro. 811 OP Nro 193 |
| 2026-01-27 | $2.200.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-01-29 | $3.000.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-01-29 | $200.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-02-03 | $641.769,43 | SPINA ROCIO JAEL |  |
| 2026-02-03 | $641.769,43 | SPINA ROCIO JAEL |  |
| 2026-02-03 | $1.000.000,00 | DAHLMAN LEANDRO ANIBAL ANDRES | Pago Proveedor Dahlman Leandro FC Nro. 260 OP Nro 220 |
| 2026-02-03 | $500.000,00 | DAHLMAN LEANDRO ANIBAL ANDRES | Pago Proveedor Dahlman Leandro FC Nro. 260 OP Nro 221 |
| 2026-02-05 | $967.105,31 | PITOCCO MARICEL CINTYA |  |
| 2026-02-06 | $4.381.022,00 | KUARZO ARGENTINA S.A. | Pago Proveedor Kuarzo Argentina SA FC Nro. 22149 OP Nro 458 |
| 2026-02-06 | $461.490,00 | KURAVSKY DARIO JAVIER | Pago Proveedor Kuravsky Dario FC Nro. 832 y 833 OP Nro 310 |
| 2026-02-06 | $1.069.631,40 | KUARZO ARGENTINA S.A. |  |
| 2026-02-06 | $100.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-02-06 | $250.000,00 | KONSZTADT MAXIMILIANO | Pago Proveedor Konsztadt Maximiliano FC Nro. 173 OP Nro 291 |
| 2026-02-10 | $2.400.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-03-03 | $573.954,68 | E.R.A. CONSULTORES LEGALES SRL | Pago Proveedor ERA Legales FC Nro. 2851 y 2852 OP Nro 313 |
| 2026-03-03 | $180.000,00 | CASAMIQUELA URIEL DAVID | Pago Involuntario Proveedor Casamiquela Uriel SIN FC |
| 2026-03-03 | $4.695.188,00 | HITCOWORK SA S. A. | Pago Proveedor Hitcowork Sa FC Nro. 958 OP Nro 444 |
| 2026-03-04 | $3.000.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-03-09 | $461.490,00 | KURAVSKY DARIO JAVIER | Pago Proveedor Kuravsky Dario FC Nro. 839 y 840 OP Nro 321 |
| 2026-03-09 | $500.000,00 | RABINOVICH SERGIO ADRIAN |  |
| 2026-03-09 | $150.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-03-10 | $2.800.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-03-10 | $1.500.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-03-31 | $4.500.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-03-31 | $180.000,00 | LIPINA CHAPIRO LUCAS JOEL | Pago Proveedor Lipina Chapiro FC Nro. 613 OP Nro 273 |
| 2026-04-06 | $300.000,00 | ZADOROZNE NICOLAS ANDRES | Pago Duplicado Proveedor Zadorozne Nicolas FC Nro. 304 |
| 2026-04-07 | $600.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-04-07 | $400.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-04-08 | $400.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-04-09 | $1.900.000,00 | WASABI VENTURES SA | Prestamo a Wasabi Ventures SIN FC |
| 2026-04-10 | $5.621.852,07 | GEO MEDIA S.A |  |
| 2026-04-13 | $5.621.852,07 | PILO YAMILA NATALIA | Pago Proveedor Pilo Yamila Natalia FC Nro. 192 OP Nro 529 |
| 2026-04-16 | $10.000.000,00 | GEO MEDIA S.A | Pago Proveedor GEO Media SA FC Nro. 2554 OP Nro 331 |
| 2026-04-16 | $3.532.928,73 | GEO MEDIA S.A |  |
| 2026-04-16 | $10.000.000,00 | GEO MEDIA S.A |  |
| 2026-04-16 | $1.768.290,00 | KURAVSKY DARIO JAVIER | Pago Proveedor Kuravsky Dario FC Nro. 846, 849 y 850 OP Nro 327 |
| 2026-04-23 | $480.000,00 | RICHARTE JAVIER | Pago Proveedor Richarte Javier FC Nro. 864 y 876 OP Nro 446 |
| 2026-04-23 | $2.938.355,25 | E.R.A. CONSULTORES LEGALES SRL | Pago Proveedor ERA Legales FC Nro. 2882, 2883, 2919, 2920, 2921 y 2983 OP Nro 510 |
| 2026-04-23 | $150.000,00 | CINTO CAROLA |  |
| 2026-04-30 | $10.000.000,00 | GEO MEDIA S.A |  |
| 2026-04-30 | $2.785.123,97 | GEO MEDIA S.A | Pago Proveedor GEO Media SA FC Nro. 2554 OP Nro 332 |
| 2026-04-30 | $250.000,00 | RABINOVICH SERGIO ADRIAN | Pago Proveedor Rabinovich Sergio FC Nro. 849 OP Nro 531 |
| 2026-05-05 | $45.375,00 | SCI SOLUTIONS S.R.L. | Pago Duplicado Proveedor SCI Solutions FC Nro. 5615 |
| 2026-05-11 | $3.933.884,30 | GEO MEDIA S.A | Pago Proveedor GEO Media SA FC Nro. 2560 OP Nro 335 |
| 2026-05-11 | $50.000,00 | CORSINI GUIDO |  |
| 2026-05-28 | $1.966.942,15 | GEO MEDIA S.A | Pago Proveedor GEO Media SA FC Nro. 2564 OP Nro 333 |
| 2026-06-16 | $883.872,00 | ESPACIO TECH SRL | Pago Proveedor Espacio Tech SRL FC Nro. 8309 OP Nro 536 |
| 2026-06-25 | $1.100.000,00 | MUNNE PABLO |  |
| 2026-06-25 | $950.000,00 | KURAVSKY DARIO JAVIER |  |
| 2026-07-08 | $570.000,00 | RICHARTE JAVIER | Pago Proveedor Richarte Javier FC Nro. 876 y 877 OP Nro 497 |
| 2026-07-13 | $6.442.527,97 | PILO YAMILA NATALIA | Pago Proveedor Pilo Yamila Natalia FC Nro. 202 OP Nro 541 |
| 2026-07-13 | $2.800.000,00 | WASABI VENTURES SA | VER CON SOLE - BUSCAR MUTUO |
| 2026-07-13 | $3.100.000,00 | WASABI VENTURES SA | VER CON SOLE - BUSCAR MUTUO |
| 2026-07-30 | $10.000.000,00 | WASABI VENTURES SA | VER CON SOLE - BUSCAR MUTUO |
| 2026-07-30 | $1.720.000,00 | WASABI VENTURES SA | VER CON SOLE - BUSCAR MUTUO |
| 2026-07-30 | $3.000.000,00 | WASABI VENTURES SA | VER CON SOLE - BUSCAR MUTUO |
| 2026-07-30 | $3.000.000,00 | WASABI VENTURES SA | VER CON SOLE - BUSCAR MUTUO |
| 2026-07-31 | $1.000.810,00 | KURAVSKY DARIO JAVIER | Pago Proveedor Kuravsky Dario Javier FC Nro. 858 y 859 OP Nro 512 |
| 2026-08-07 | $6.727.915,28 | GEO MEDIA S.A | Pago Proveedor Geo Media S.A FC Nro. 2574 OP Nro 525 |
| 2026-08-10 | $4.000.000,00 | WASABI VENTURES SA | VER CON SOLE - BUSCAR MUTUO |
| 2026-08-12 | $1.200.000,00 | WASABI VENTURES SA | VER CON SOLE - BUSCAR MUTUO |
| 2026-08-14 | $1.212.763,00 | GUNTIN PICCOLI AUCAN AGUSTIN | Pago Proveedor Guntin Piccoli Aucan Agustin FC Nro. 1 OP Nro 557 |
| 2026-08-14 | $50.000,00 | AISEN LEILA MELISA | Pago Proveedor Aisen Leila Melisa FC Nro. 269 |
| 2026-08-14 | $100.000,00 | CORSINI GUIDO | Pago Proveedor Corsini Guido FC Nro. 211 |
| 2026-08-14 | $50.000,00 | AISEN LEILA MELISA | Pago Duplicado Proveedor Aisen Leila Melisa FC Nro. 269 |
| 2026-08-14 | $100.000,00 | CORSINI GUIDO | Pago Proveedor Corsini Guido FC Nro. 214 y 215 |
| 2026-08-14 | $2.450.000,00 | WASABI VENTURES SA | VER CON SOLE - BUSCAR MUTUO |
| 2026-08-14 | $830.000,00 | WASABI VENTURES SA | VER CON SOLE - BUSCAR MUTUO |
| 2026-08-20 | $1.000.000,00 | LIBERO CONTENIDOS SOCIEDAD ANONIMA | VER CON SOLE - BUSCAR MUTUO |
| 2026-09-01 | $200.000,00 | LIBERO CONTENIDOS SOCIEDAD ANONIMA | VER CON SOLE - BUSCAR MUTUO |
| 2026-09-02 | $10.523.140,50 | FBR S.A | Pago Proveedor FBR S.A FC Nro. 304 OP Nro 564 |
| 2026-09-04 | $3.200.000,00 | LIBERO CONTENIDOS SOCIEDAD ANONIMA | VER CON SOLE - BUSCAR MUTUO |
| 2026-09-04 | $1.000.000,00 | JINKIS TOMAS | Pago Proveedor Jinkis Tomas FC Nro. 84 y 85 OP Nro 598 |
| 2026-09-08 | $240.000,00 | SOBOL JULIAN DARIO | Pago Proveedor Sobol Julian Dario FC Nro. 8 y 9 OP Nro 609 |
| 2026-09-15 | $750.000,00 | MORELLO MARIANA | Pago Involuntario Proveedor Morello Mariana SIN FC |
| 2026-10-13 | $1.300.000,00 | MUNNE PABLO | Pago Proveedor Munne Pablo FC Nro. 48 |
| 2026-10-16 | $5.000.000,00 | LIBERO CONTENIDOS SOCIEDAD ANONIMA | HACER UN RESUMEN MES POR MES - VER CON SOLE |
| 2026-10-22 | $1.042.593,40 | DE ALBA SEBASTIAN | Pago Proveedor De Alba Sebastian FC Nro. 332 OP Nro 629 |
| 2026-10-22 | $474.740,00 | Transf.Inmediata e/Ctas.Dist Tit.O/Bco 20133053388-FAC-SECCO RODOLFO JA CBU Destino: 0170356440000032848658 | Pago Proveedor SPS Nominas SRL FC Nro. 372, 373 y 379 |
| 2026-10-22 | $3.084.241,21 | E.R.A. CONSULTORES LEGALES SRL | Pago Proveedor Era Consultores Legales FC Nro. 514 y 3018 y 3019 y 3020 y 3083 OP Nro 632 |
| 2026-10-23 | $763.559,00 | CANGARO GUSTAVO ADRIAN | Pago Proveedor Cangaro Gustavo Adrian FC Nro. 362 |
| 2026-10-23 | $660.000,00 | MONTON MARIA BELEN | Pago Proveedor Monton Maria Belen FC Nro. 137 |
| 2026-10-29 | $2.000.000,00 | LIBERO CONTENIDOS SOCIEDAD ANONIMA | VER CON SOLE - BUSCAR MUTUO |
| 2026-10-30 | $14.300.000,00 | WASABI VENTURES SA | VER CON SOLE - BUSCAR EL MUTUO |
| 2026-11-02 | $760.000,00 | DURAND JULIAN IGNACIO | Pago Proveedor Durand Julian Ignacio FC Nro. 75 y 344 |
| 2026-11-02 | $1.280.000,00 | CASABENE JOSE ANDRES | Pago Proveedor Casabene Jose Andres FC Nro. 2107 y 2108 |
| 2026-11-02 | $16.000.000,00 | LIBERO CONTENIDOS SOCIEDAD ANONIMA | VER CON SOLE - BUSCAR MUTUO |
| 2026-11-03 | $1.459.093,60 | DE ALBA SEBASTIAN | Pago Proveedor De Alba Sebastian FC Nro. 332 y 335 OP Nro 642 |
| 2026-11-17 | $19.670.765,89 | FBR S.A | Pago Proveedor FBR S.A FC Nro. 311 OP Nro 644 |

### Certificados de retención sin usar (8)
- ABRIL/ERA LEGALES/Ret ERA.pdf (2026-03-13, $8.280,30)
- ABRIL/GEO MEDIA/Ret geo media Fc2549.pdf (2026-04-07, $75.407,25)
- ABRIL/GEO MEDIA/Ret geo media Fc2551.pdf (2026-04-13, $413.226,13)
- MAYO/GEO MEDIA/ret geomedia Fc 2563.pdf (2026-05-19, $314.049,59)
- NOVIEMBRE/DE ALBA/O_P_0000100000642_G00000126.pdf (2026-11-03, $23.156,60)
- OCTUBRE/DE ALBA SEBASTIAN/O_P_0000100000629_G00000115.pdf (2026-10-20, $16.156,60)
- OCTUBRE/ERA LEGALES/O_P_0000100000632_G00000118.pdf (2026-10-22, $50.554,71)
- SEPTIEMBRE/FBR/Certificado de Ret. Ganancias FBR SA 06.2026 (2).pdf (2026-06-30, $71.074,38)

### Archivos de la carpeta de pagos que no son pagos a proveedores (50)
- ABRIL/Comprobante de Pago - IIBB.pdf: pago de impuesto (bloque 5)
- ABRIL/Comprobante de Pago - Sicore - VEP 1608365380.pdf: pago de impuesto (bloque 5)
- ABRIL/Comprobante de Pago - SICORE 042026.pdf: pago de impuesto (bloque 5)
- ABRIL/Comprobante de Pago DUPLICADO - Cinto Carola - FC Nro 257.jpeg: comprobante sin número de factura en el nombre
- AGOSTO/Comprobante de Pago - ANT GANANCIAS - VEP NRO 1666680776.pdf: pago de impuesto (bloque 5)
- AGOSTO/Comprobante de Pago - Londres TO.jpeg: comprobante sin número de factura en el nombre
- AGOSTO/Comprobante de Pago - SATSAID - 072026.png: comprobante sin número de factura en el nombre
- AGOSTO/Comprobante de Pago - SICORE - VEP NRO 1666679816 (2).pdf: pago de impuesto (bloque 5)
- AGOSTO/Comprobante de Pago - SICORE - VEP NRO 1666679816.pdf: pago de impuesto (bloque 5)
- DICIEMBRE/VEP SICORE Pago a Cuenta 1era Quincena Noviembre 2026 - IC.pdf: pago de impuesto (bloque 5)
- ENERO/01-02 Pilar Tapia TO.pdf: otro documento de pago (sin transferencia del banco)
- ENERO/Comprobante de Pago - IVA.pdf: pago de impuesto (bloque 5)
- FEBRERO/02-02 Pilar Tapia.pdf: otro documento de pago (sin transferencia del banco)
- FEBRERO/Comprobante de Pago - CARGAS SOCIALES - VEP 1583774533.jpeg: pago de impuesto (bloque 5)
- FEBRERO/Comprobante de Pago - SICORE - Nro VEP 1574458342.pdf: pago de impuesto (bloque 5)
- FEBRERO/Comprobante de Pago - SICORE - Nro VEP 1581068516.pdf: pago de impuesto (bloque 5)
- FEBRERO/Comprobante de Pago - SICORE - VEP 1573825503.jpeg: pago de impuesto (bloque 5)
- FEBRERO/Comprobante de Pago - SICORE - VEP 1583737778.jpeg: pago de impuesto (bloque 5)
- FEBRERO/Comprobante de Pago - SICORE - VEP 1588112859.pdf: pago de impuesto (bloque 5)
- FEBRERO/Comprobante de Pago Diferencia - Dalhman Leandro - FC Nro 260.jpeg: comprobante sin número de factura en el nombre
- JULIO/Comprobante de Pago - Ant Ganancias - VEP NRO 1657819843.pdf: pago de impuesto (bloque 5)
- JULIO/Comprobante de Pago - Jesus Segura - Plataforma AI 1er pago.pdf: comprobante sin número de factura en el nombre
- JULIO/Comprobante de Pago - Jesus Segura - Plataforma AI.jpeg: comprobante sin número de factura en el nombre
- JULIO/Comprobante de Pago - Marc - Plataforma AI.jpeg: comprobante sin número de factura en el nombre
- JULIO/Comprobante de Pago - SICORE - VEP 1650015707.pdf: pago de impuesto (bloque 5)
- JULIO/Comprobante de Pago - Sicore - VEP NRO 1657821107.pdf: pago de impuesto (bloque 5)
- JUNIO/Comprobante de Pago - SICORE 05-2026.pdf: pago de impuesto (bloque 5)
- JUNIO/Comprobante de Pago - VEP 1644753716.pdf: pago de impuesto (bloque 5)
- JUNIO/Comprobante de Pago - VEP 1644757146.pdf: pago de impuesto (bloque 5)
- JUNIO/Comprobante de Pago - VEP 1646176551.pdf: pago de impuesto (bloque 5)
- MARZO/02-03 Pago Editora TO.pdf: otro documento de pago (sin transferencia del banco)
- MARZO/Comprobante de Pago - Cargas Sociales.jpeg: comprobante sin número de factura en el nombre
- MARZO/Comprobante de Pago - IIBB - VEP 1597876212.pdf: pago de impuesto (bloque 5)
- MARZO/Comprobante de Pago - Seguros PC - Poliza 354642.jpeg: comprobante sin número de factura en el nombre
- MARZO/Comprobante de Pago - SICORE - VEP 1.pdf: pago de impuesto (bloque 5)
- MARZO/Comprobante de Pago - SICORE - VEP 1601173450.pdf: pago de impuesto (bloque 5)
- MARZO/Comprobante de Pago - SICORE - VEP 2.pdf: pago de impuesto (bloque 5)
- MARZO/Comprobante de Pago - SICORE - VEP 3.pdf: pago de impuesto (bloque 5)
- MARZO/Comprobante de Pago Parcial - Libero Contenidos - ND Nro 100.jpeg: comprobante sin número de factura en el nombre
- MARZO/Comprobante de Pago Total - Libero Contenidos - ND Nro 100.jpeg: comprobante sin número de factura en el nombre
- MAYO/Comprobante de Pago - Mercantil Andina - Poliza 004610681.jpeg: comprobante sin número de factura en el nombre
- MAYO/Comprobante de Pago - SICORE.pdf: pago de impuesto (bloque 5)
- NOVIEMBRE/Comprobante de Pago - Ganancias Anticipo 11.2026.pdf: pago de impuesto (bloque 5)
- NOVIEMBRE/Comprobante de Pago - SICORE 10.2026 - 2da Quincena.pdf: pago de impuesto (bloque 5)
- NOVIEMBRE/Comprobante de Pago Sueldo - Petraglia Mariana - Octubre.jpeg: comprobante sin número de factura en el nombre
- OCTUBRE/Comprobante de Pago - Cargas Sociales - 09.2026.jpeg: comprobante sin número de factura en el nombre
- OCTUBRE/Comprobante de Pago - SICORE 09.2026.pdf: pago de impuesto (bloque 5)
- OCTUBRE/Comprobante de Pago - SICORE 10.2026 - VEP 1697751982.jpeg: pago de impuesto (bloque 5)
- SEPTIEMBRE/Comprobante de Pago - Anticipo Ganancias 2025 - VEP 1680946479.pdf: pago de impuesto (bloque 5)
- SEPTIEMBRE/Comprobante de Pago Parcial - SICORE - VEP 1683141168.pdf: pago de impuesto (bloque 5)

## Bloque 4 — Facturación y ventas

| Qué | Cantidad |
|---|---|
| Facturas 2026 con PDF vinculado | 111 |
| Facturas 2026 sin PDF | 1 |
| Excel de Foto Multa adjuntados a su factura | 8 |
| Cobros conciliados con el extracto | 101 ($944.955.518,79) |
| — con diferencia por retención sufrida | 52 ($25.493.945,11) |
| Cobros a revisar | 4 |
| Facturas 2026 cobradas sin crédito identificado | 9 |

### La Matanza, punto de venta 00002: no se cargan
El emisor de los PDF es Libero Contenidos S.A. (CUIT 30-71206355-2), no IT Click. Son 12 facturas B (33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44) y 1 nota de crédito B: neto $349.600.000,00.

### Foto Multa
Cada planilla se adjuntó a la factura a Tránsito Seguro cuyo total y neto figuran en ella.

| Planilla | Factura | Período | Total |
|---|---|---|---|
| Agosto La Matanza .xlsx | 00000337 | Agosto | $28.186.491,29 |
| Julio 26 La Matanza.xlsx | 00000329 | Julio | $21.044.992,29 |
| La Matanza 2-26.xlsx | 00000292 | Febrero | $16.084.602,93 |
| La Matanza Abril 26.xlsx | 00000302 | Abril | $16.243.623,72 |
| La Matanza Enero.xlsx | 00000281 | Enero | $16.005.650,38 |
| La Matanza Junio 26.xlsx | 00000318 | Junio | $17.846.118,00 |
| La Matanza marzo.xlsx | 00000295 | Marzo | $14.287.428,26 |
| La Matanza Septiembre.xlsx | 00000345 | Septiembre | $29.345.010,24 |

- A revisar: 02. FOTO MULTA/La Matanza Mayo.xlsx: ningún total y neto de la planilla coinciden con una factura.

### A revisar: retenciones sufridas sin registrar
El extracto muestra menos que la factura, con el mismo cliente y número. Se concilió y se anotó la diferencia en la línea. **No hay certificados, así que no se generó ningún asiento.** El asiento de cobro que ya existía imputa el total al banco, por lo que la cuenta 11154 queda por encima del extracto en este importe.

| Cliente | Factura | Fecha | Facturado | Cobrado | Diferencia |
|---|---|---|---|---|---|
| LATINA DE GESTION HOTELERA SOCIEDAD ANONIMA | 244 | 2026-01-02 | $847.000,00 | $813.343,40 | $33.656,60 |
| TRANSITO SEGURO S.A | 273 | 2026-01-06 | $13.443.044,42 | $13.222.188,74 | $220.855,68 |
| MUNICIPALIDAD DE LA MATANZA | 124 | 2026-01-08 | $15.000.000,00 | $14.281.343,40 | $718.656,60 |
| MUNICIPALIDAD DE LA MATANZA | 122 | 2026-01-09 | $30.000.000,00 | $28.560.000,00 | $1.440.000,00 |
| LATINA DE GESTION HOTELERA SOCIEDAD ANONIMA | 265 | 2026-01-12 | $1.694.000,00 | $1.625.343,40 | $68.656,60 |
| OPTICOM SOCIEDAD ANONIMA | 275 | 2026-01-27 | $14.458.607,56 | $13.862.487,84 | $596.119,72 |
| MDA CONSULTORA S.A. | 271 | 2026-01-29 | $6.292.000,00 | $6.189.343,40 | $102.656,60 |
| MUNICIPALIDAD DE LA MATANZA | 125 | 2026-02-05 | $15.000.000,00 | $14.333.409,52 | $666.590,48 |
| TRANSITO SEGURO S.A | 281 | 2026-02-06 | $16.005.650,38 | $15.742.437,58 | $263.212,80 |
| LATINA DE GESTION HOTELERA SOCIEDAD ANONIMA | 274 | 2026-02-12 | $1.694.000,00 | $1.625.343,40 | $68.656,60 |
| OPTICOM SOCIEDAD ANONIMA | 287 | 2026-02-24 | $13.462.052,76 | $12.907.112,99 | $554.939,77 |
| MDA CONSULTORA S.A. | 280 | 2026-02-25 | $7.744.000,00 | $7.617.343,40 | $126.656,60 |
| MUNICIPALIDAD DE LA MATANZA | 129 | 2026-02-25 | $15.000.000,00 | $14.280.000,00 | $720.000,00 |
| MUNICIPALIDAD DE LA MATANZA | 130 | 2026-02-25 | $15.000.000,00 | $14.280.000,00 | $720.000,00 |
| MUNICIPALIDAD DE LA MATANZA | 132 | 2026-02-25 | $15.000.000,00 | $14.280.000,00 | $720.000,00 |
| LATINA DE GESTION HOTELERA SOCIEDAD ANONIMA | 259, 260 | 2026-02-27 | $1.694.000,00 | $1.624.000,00 | $70.000,00 |
| MUNICIPALIDAD DE LA MATANZA | 131 | 2026-03-02 | $15.000.000,00 | $14.280.000,00 | $720.000,00 |
| MUNICIPALIDAD DE LA MATANZA | 128 | 2026-03-03 | $15.000.000,00 | $14.280.000,00 | $720.000,00 |
| TRANSITO SEGURO S.A | 292 | 2026-03-05 | $16.084.602,93 | $15.820.085,12 | $264.517,81 |
| MUNICIPALIDAD DE LA MATANZA | 136 | 2026-03-05 | $15.000.000,00 | $14.221.343,40 | $778.656,60 |
| MUNICIPALIDAD DE LA MATANZA | 135 | 2026-03-20 | $30.000.000,00 | $28.440.000,00 | $1.560.000,00 |
| OPTICOM SOCIEDAD ANONIMA | 294 | 2026-03-30 | $13.779.593,39 | $13.211.532,11 | $568.061,28 |
| MUNICIPALIDAD DE LA MATANZA | 134 | 2026-04-01 | $30.000.000,00 | $28.440.000,00 | $1.560.000,00 |
| TRANSITO SEGURO S.A | 295 | 2026-04-09 | $14.287.428,26 | $14.052.615,82 | $234.812,44 |
| MUNICIPALIDAD DE LA MATANZA | 138 | 2026-04-15 | $15.000.000,00 | $14.221.343,40 | $778.656,60 |
| GEO MEDIA S.A | 270, 279, 291 | 2026-04-16 | $45.000.000,03 | $44.257.541,78 | $742.458,25 |
| LATINA DE GESTION HOTELERA SOCIEDAD ANONIMA | 249, 258 | 2026-04-24 | $1.694.000,00 | $1.625.343,40 | $68.656,60 |
| OPTICOM SOCIEDAD ANONIMA | 296 | 2026-04-27 | $13.449.358,48 | $12.894.943,26 | $554.415,22 |
| MUNICIPALIDAD DE LA MATANZA | 139 | 2026-04-27 | $15.000.000,00 | $14.220.000,00 | $780.000,00 |
| MUNICIPALIDAD DE LA MATANZA | 140 | 2026-05-06 | $15.000.000,00 | $14.221.343,40 | $778.656,60 |
| TRANSITO SEGURO S.A | 302 | 2026-05-07 | $16.243.623,72 | $15.976.477,47 | $267.146,25 |
| MUNICIPALIDAD DE LA MATANZA | 144 | 2026-05-19 | $30.000.000,00 | $28.440.000,00 | $1.560.000,00 |
| OPTICOM SOCIEDAD ANONIMA | 309 | 2026-06-18 | $11.583.868,09 | $11.106.539,26 | $477.328,83 |
| OPTICOM SOCIEDAD ANONIMA | 310 | 2026-06-24 | $13.359.042,86 | $12.807.016,29 | $552.026,57 |
| TRANSITO SEGURO S.A | 318 | 2026-07-08 | $17.846.118,00 | $17.552.484,24 | $293.633,76 |
| OPTICOM SOCIEDAD ANONIMA | 319 | 2026-07-27 | $12.685.253,25 | $12.162.412,63 | $522.840,62 |
| MDA CONSULTORA S.A. | 317 | 2026-07-29 | $7.744.000,00 | $7.617.343,40 | $126.656,60 |
| GEO MEDIA S.A | 325 | 2026-07-30 | $16.268.295,12 | $16.000.741,10 | $267.554,02 |
| TRANSITO SEGURO S.A | 329 | 2026-08-07 | $21.044.992,29 | $20.698.484,58 | $346.507,71 |
| GEO MEDIA S.A | 326 | 2026-08-12 | $16.796.375,90 | $16.520.093,25 | $276.282,65 |
| OPTICOM SOCIEDAD ANONIMA | 330 | 2026-08-25 | $13.144.346,60 | $12.602.535,18 | $541.811,42 |
| MDA CONSULTORA S.A. | 328 | 2026-08-28 | $7.744.000,00 | $7.617.343,40 | $126.656,60 |
| TRANSITO SEGURO S.A | 337 | 2026-09-04 | $28.186.491,29 | $27.721.942,27 | $464.549,02 |
| INDEXPORT MESSE FRANKFURT SA | 331 | 2026-09-04 | $1.936.000,00 | $1.857.343,40 | $78.656,60 |
| OPTICOM SOCIEDAD ANONIMA | 339 | 2026-09-23 | $12.924.375,49 | $12.391.653,79 | $532.721,70 |
| MDA CONSULTORA S.A. | 336 | 2026-09-28 | $7.744.000,00 | $7.617.343,40 | $126.656,60 |
| TRANSITO SEGURO S.A | 345 | 2026-10-06 | $29.345.010,24 | $28.861.312,15 | $483.698,09 |
| GEO MEDIA S.A | 316 | 2026-10-16 | $15.000.000,01 | $14.753.409,53 | $246.590,48 |
| OPTICOM SOCIEDAD ANONIMA | 346 | 2026-10-22 | $12.176.821,52 | $11.674.990,47 | $501.831,05 |
| GEO MEDIA S.A | 327 | 2026-10-30 | $15.000.000,01 | $14.752.066,12 | $247.933,89 |
| MDA CONSULTORA S.A. | 344 | 2026-10-30 | $7.744.000,00 | $7.617.343,40 | $126.656,60 |
| MDA CONSULTORA S.A. | 352 | 2026-11-27 | $7.744.000,00 | $7.617.343,40 | $126.656,60 |

### A revisar: créditos sin conciliar
| Fecha | Importe | Comentario | Motivo |
|---|---|---|---|
| 2026-02-20 | $3.477.638,00 | Cobranza Libero - Proyecto Aeropuertos FC Nro 289 | la factura 289 de ese cliente no está cargada o ya está conciliada |
| 2026-07-24 | $1.867.166,97 | Cobranza NESPRESSO - FC Nro 290 | la factura 290 de ese cliente no está cargada o ya está conciliada |
| 2026-10-08 | $953.343,40 | Cobranza ABSOLUT TABASCO - FC Nro 333 | la factura 333 de ese cliente no está cargada o ya está conciliada |
| 2026-11-26 | $9.558.000,00 | Cobranza AEROPUERTOS ARG FC Nro 352 | la factura 352 de ese cliente no está cargada o ya está conciliada |

### Facturas 2026 cobradas sin crédito identificado (9)
| Cliente | Factura | Total | Fecha de cobro cargada |
|---|---|---|---|
| MMS COMUNICACIONES ARGENTINA SRL | Factura A 00000290 | $2.299.029,04 | 2026-07-24 |
| OMG ARGENTINA S. R. L. | Factura A 00000332 | $6.000.000,00 | 2026-08-19 |
| ASUNTO IMPRESO S R L | Factura B 00000152 | $46.400,00 | — |
| CLYHP COMUNICACIONES SA | Factura A 00000333 | $968.000,00 | 2026-10-07 |
| GEO MEDIA S.A | Factura A 00000334 | $15.000.000,01 | 2026-12-04 |
| OMG ARGENTINA S. R. L. | Factura A 00000335 | $9.801.000,00 | 2026-11-27 |
| VISIT BUENOS AIRES | Factura B 00000158 | $1.694.000,00 | 2026-12-04 |
| ASUNTO IMPRESO S R L | Factura B 00000159 | $69.600,00 | — |
| FUEGOS DE PALERMO | Factura A 00000357 | $605.000,00 | 2026-12-09 |

### A revisar: comprobantes de IT Click en la carpeta que no están cargados
- 00. MATANZA/CXC - 30714759724_006_00001_00000151.pdf: Factura B 00001-00000151 no está cargada
- 00. MATANZA/CXC - 30714759724_006_00001_00000156.pdf: Factura B 00001-00000156 no está cargada
- 00. MATANZA/CXC - 30714759724_008_00001_00000011.pdf: Nota de Crédito B 00001-00000011 no está cargada
- 00. MATANZA/CXC - 30714759724_008_00001_00000012.pdf: Nota de Crédito B 00001-00000012 no está cargada
- 02. FOTO MULTA/CXC - FCA001000000168 - Transito Seguro.pdf: Factura A 00010-00000168 no está cargada
- 05. MINOR HOTELS/CXC - 30714759724_001_00001_00000277.pdf: Factura A 00001-00000277 no está cargada
- 05. MINOR HOTELS/CXC - 30714759724_001_00001_00000278.pdf: Factura A 00001-00000278 no está cargada
- 05. MINOR HOTELS/CXC - 30714759724_003_00001_00000023.pdf: Nota de Crédito A 00001-00000023 no está cargada
- 05. MINOR HOTELS/CXC - 30714759724_003_00001_00000024.pdf: Nota de Crédito A 00001-00000024 no está cargada
- 08. LBO/CXC - 30714759724_001_00001_00000288.pdf: Factura A 00001-00000288 no está cargada
- 08. LBO/CXC - 30714759724_001_00001_00000289.pdf: Factura A 00001-00000289 no está cargada
- 08. LBO/CXC - 30714759724_001_00001_00000307.pdf: Factura A 00001-00000307 no está cargada
- 08. LBO/CXC - 30714759724_003_00001_00000025.pdf: Nota de Crédito A 00001-00000025 no está cargada
- 09. GCBA/CXC - 30714759724_001_00001_00000297.pdf: Factura A 00001-00000297 no está cargada
- 09. GCBA/CXC - 30714759724_001_00001_00000298.pdf: Factura A 00001-00000298 no está cargada
- 09. GCBA/CXC - 30714759724_003_00001_00000026.pdf: Nota de Crédito A 00001-00000026 no está cargada
- 09. GCBA/CXC - 30714759724_003_00001_00000027.pdf: Nota de Crédito A 00001-00000027 no está cargada
- 11. NESPRESSO/CXC - 30714759724_002_00001_00000001.pdf: Nota de Débito A 00001-00000001 no está cargada
- 11. NESPRESSO/CXC - 30714759724_003_00001_00000028.pdf: Nota de Crédito A 00001-00000028 no está cargada
- 15. GEO MEDIA/CXC - 30714759724_001_00001_00000323.pdf: Factura A 00001-00000323 no está cargada
- 15. GEO MEDIA/CXC - 30714759724_001_00001_00000324.pdf: Factura A 00001-00000324 no está cargada
- 15. GEO MEDIA/CXC - 30714759724_003_00001_00000029.pdf: Nota de Crédito A 00001-00000029 no está cargada
- 15. GEO MEDIA/CXC - 30714759724_003_00001_00000030.pdf: Nota de Crédito A 00001-00000030 no está cargada
- 18. BLUEMOON/CXC - 30714759724_002_00001_00000002.pdf: Nota de Débito A 00001-00000002 no está cargada

### A revisar: importe del PDF distinto del cargado
- 08. LBO/CXC - 30714759724_001_00001_00000306.pdf: en ContaFlow la factura 00000306 de MDA CONSULTORA S.A. es por $6.009.111,60

### Comprobantes de otro emisor (Libero Contenidos), fuera de la carga
- 01. VISIT BUE/CXC - FCA 001000000160 VISIT BUE.pdf
- 01. VISIT BUE/CXC - GEO MEDIA S.A.-FA-001000000164.pdf
- 01. VISIT BUE/CXC - GEO MEDIA S.A.-FA-001000000166.pdf
- 03. MDA/CXC - FCA 001000000156 - MDA Consultores.pdf
- 03. MDA/CXC - FCA 001000000159 MDA Consultora.pdf
- 03. MDA/CXC - MDA CONSULTORA S.A.-FA-001000000163.pdf
- 03. MDA/CXC - MDA CONSULTORA S.A.-FA-001000000167.pdf
- 08. LBO/CXC - OrdenCompraProduccion.pdf
- 10. AEROPUERTOS/CXC - FCA 001000000161.pdf
- 10. AEROPUERTOS/CXC - OMD ARGENTINA S.A.-FA-001000000165.pdf
- 11. NESPRESSO/CXC - FCE 001000000039.pdf
- 12. AUDI/CXC - FCA 001000000157 OMG ARGENTINA S.R.L..pdf
- 13. ADIDAS/CXC - FCA 001000000158 UP COMUNICACION.pdf
- 14. CARPANO/CXC - FCE A 001000000038.pdf

### Fecha de cobro distinta entre la planilla y el banco (32)
No se cambió la fecha cargada.

| Cliente | Factura | Planilla | Extracto |
|---|---|---|---|
| LATINA DE GESTION HOTELERA SOCIEDAD ANONIMA | 00000244 | 2025-11-14 | 2026-01-02 |
| MUNICIPALIDAD DE LA MATANZA | 00000124 | 2026-01-12 | 2026-01-08 |
| LATINA DE GESTION HOTELERA SOCIEDAD ANONIMA | 00000265 | 2026-01-08 | 2026-01-12 |
| FUEGOS DE PALERMO | 00000272 | 2026-01-15 | 2026-01-16 |
| MDA CONSULTORA S.A. | 00000271 | 2026-01-30 | 2026-01-29 |
| DAK GRUPO CREATIVO S.R.L | 00000282 | 2026-01-04 | 2026-02-04 |
| DAK GRUPO CREATIVO S.R.L | 00000283 | 2026-01-04 | 2026-02-04 |
| MUNICIPALIDAD DE LA MATANZA | 00000125 | 2026-02-06 | 2026-02-05 |
| VISIT BUENOS AIRES | 00000133 | 2026-02-11 | 2026-02-12 |
| LATINA DE GESTION HOTELERA SOCIEDAD ANONIMA | 00000274 | 2026-02-11 | 2026-02-12 |
| LATINA DE GESTION HOTELERA SOCIEDAD ANONIMA | 00000259 | 2026-02-25 | 2026-02-27 |
| LATINA DE GESTION HOTELERA SOCIEDAD ANONIMA | 00000260 | 2026-02-25 | 2026-02-27 |
| TRANSITO SEGURO S.A | 00000292 | 2026-03-06 | 2026-03-05 |
| ASUNTO IMPRESO S R L | 00000121 | 2026-03-09 | 2026-03-06 |
| ASUNTO IMPRESO S R L | 00000123 | 2026-03-09 | 2026-03-06 |
| DAK GRUPO CREATIVO S.R.L | 00000293 | 2026-03-17 | 2026-03-18 |
| TRANSITO SEGURO S.A | 00000295 | 2026-04-10 | 2026-04-09 |
| DAK GRUPO CREATIVO S.R.L | 00000299 | 2026-04-22 | 2026-04-23 |
| DAK GRUPO CREATIVO S.R.L | 00000300 | 2026-04-22 | 2026-04-23 |
| LATINA DE GESTION HOTELERA SOCIEDAD ANONIMA | 00000249 | 2026-04-22 | 2026-04-24 |
| LATINA DE GESTION HOTELERA SOCIEDAD ANONIMA | 00000258 | 2026-04-22 | 2026-04-24 |
| MDA CONSULTORA S.A. | 00000301 | 2026-04-29 | 2026-04-30 |
| TRANSITO SEGURO S.A | 00000302 | 2026-05-08 | 2026-05-07 |
| TRANSITO SEGURO S.A | 00000318 | 2026-07-07 | 2026-07-08 |
| TRANSITO SEGURO S.A | 00000329 | 2026-08-06 | 2026-08-07 |
| TRANSITO SEGURO S.A | 00000337 | 2026-09-03 | 2026-09-04 |
| VISIT BUENOS AIRES | 00000153 | 2026-09-04 | 2026-09-07 |
| TRANSITO SEGURO S.A | 00000345 | 2026-10-05 | 2026-10-06 |
| VISIT BUENOS AIRES | 00000155 | 2026-10-06 | 2026-10-07 |
| NEW SOUL SRL | 00000340 | 2026-10-15 | 2026-10-16 |
| VISIT BUENOS AIRES | 00000157 | 2026-11-06 | 2026-11-05 |
| MDA CONSULTORA S.A. | 00000352 | 2026-11-26 | 2026-11-27 |

## Bloque 5 — Impuestos 2026

| Qué | Cantidad |
|---|---|
| DDJJ de IVA (12/2025 a 11/2026) | 9 |
| DDJJ de IIBB (3 locales CABA y 5 de Convenio Multilateral) | 8 |
| DDJJ de SICORE (F.744) | 10 |
| Vencimientos de IT Click cargados | 101 (65 pendientes) |
| Vencimientos de LBO (solo listados abajo) | 47 |

El Convenio Multilateral rige desde **07/2026** (primer CM03 en la carpeta). Antes, IIBB contribuyente local CABA. Los importes salen de los PDF y cada formulario se validó con su propia aritmética; no quedó ningún importe ilegible.

### DDJJ cargadas
| Impuesto | Período | Determinado | Saldo a favor | A ingresar | Presentación | Estado |
|---|---|---|---|---|---|---|
| IIBB | 2025-12 | $1.730.882,85 | $350.658,57 | $0,00 | 2026-01-09 | presentada |
| IIBB | 2026-01 | $1.356.244,82 | $640.837,00 | $0,00 | 2026-02-11 | presentada |
| IIBB | 2026-04 | $1.089.341,82 | $1.352.869,35 | $0,00 | 2026-05-11 | presentada |
| IIBB | 2026-07 | $2.762.647,50 | $2.004.194,69 | $0,00 | 2026-08-20 | presentada |
| IIBB | 2026-08 | $2.086.782,39 | $316.521,98 | $0,00 | 2026-09-15 | presentada |
| IIBB | 2026-09 | $2.142.185,13 | $2.331.290,34 | $0,00 | 2026-10-16 | presentada |
| IIBB | 2026-10 | $2.118.392,52 | $4.839.904,12 | $0,00 | 2026-11-15 | presentada |
| IIBB | 2026-11 | $722.098,42 | $4.750.489,10 | $0,00 | 2026-12-15 | presentada |
| IVA | 2025-12 | $0,00 | $1.121.606,65 | $0,00 | 2026-01-20 | presentada |
| IVA | 2026-01 | $1.021.376,46 | — | $1.021.376,46 | 2026-02-18 | pagada |
| IVA | 2026-03 | $0,00 | $3.082.230,86 | $0,00 | 2026-04-20 | presentada |
| IVA | 2026-04 | $0,00 | $10.591.107,67 | $0,00 | 2026-05-18 | presentada |
| IVA | 2026-07 | $5.041.565,87 | — | $5.041.565,87 | 2026-08-20 | presentada |
| IVA | 2026-08 | $8.818.688,18 | — | $8.818.688,18 | 2026-09-20 | presentada |
| IVA | 2026-09 | $0,00 | $10.015.199,89 | $0,00 | 2026-10-20 | presentada |
| IVA | 2026-10 | $0,00 | $11.634.131,89 | $0,00 | 2026-11-15 | presentada |
| IVA | 2026-11 | $0,00 | $18.475.594,26 | $0,00 | 2026-12-17 | presentada |
| SICORE (Ret. Ganancias) | 2025-12 | $561.336,94 | — | $561.336,94 | 2026-01-08 | pagada |
| SICORE (Ret. Ganancias) | 2026-01 | $840.119,15 | — | $840.119,15 | 2026-02-05 | pagada |
| SICORE (Ret. Ganancias) | 2026-02 | $247.589,32 | — | $247.589,32 | 2026-03-03 | pagada |
| SICORE (Ret. Ganancias) | 2026-03 | $1.314.853,01 | — | $1.314.853,01 | 2026-04-06 | pagada |
| SICORE (Ret. Ganancias) | 2026-04 | $1.630.850,91 | — | $1.630.850,91 | 2026-05-04 | pagada |
| SICORE (Ret. Ganancias) | 2026-06 | $439.402,44 | — | $439.402,44 | 2026-07-07 | pagada |
| SICORE (Ret. Ganancias) | 2026-07 | $637.597,89 | — | $637.597,89 | 2026-08-09 | pagada |
| SICORE (Ret. Ganancias) | 2026-09 | $1.301.965,15 | — | $1.301.965,15 | 2026-10-12 | pagada |
| SICORE (Ret. Ganancias) | 2026-10 | $1.559.013,51 | — | $1.559.013,51 | 2026-11-10 | pagada |
| SICORE (Ret. Ganancias) | 2026-11 | $2.165.825,69 | — | $2.165.825,69 | 2026-12-09 | pagada |

Para IVA, "determinado" es el saldo a pagar y "saldo a favor" el saldo técnico que pasa al mes siguiente.

### Liquidación borrador contra DDJJ — IVA
| Período | Débito ContaFlow | Débito DDJJ | Crédito ContaFlow | Crédito DDJJ | Resultado ContaFlow | Resultado DDJJ |
|---|---|---|---|---|---|---|
| 2026-01 | $11.735.581,40 | $9.379.820,25 | $7.135.456,55 | $7.232.350,39 | $3.478.518,20 | $1.021.376,46 |
| 2026-03 | $6.745.025,81 | $7.550.255,89 | $9.801.515,04 | $10.632.486,75 | $-3.056.489,23 | $-3.082.230,86 |
| 2026-04 | $7.625.392,74 | $10.466.120,02 | $13.114.900,33 | $17.974.996,83 | $-8.571.738,45 | $-10.591.107,67 |
| 2026-07 | $19.045.792,47 | $19.045.792,47 | $4.609.939,19 | $5.063.921,20 | $14.435.853,28 | $5.041.565,87 |
| 2026-08 | $12.085.992,71 | $12.443.857,92 | $3.612.879,79 | $3.635.737,90 | $8.473.112,92 | $8.818.688,18 |
| 2026-09 | $14.689.216,55 | $14.995.295,89 | $24.983.270,09 | $25.010.495,78 | $-10.294.053,54 | $-10.015.199,89 |
| 2026-10 | $14.534.747,67 | $18.620.896,43 | $16.427.057,67 | $20.239.828,43 | $-11.907.509,89 | $-11.634.131,89 |
| 2026-11 | $4.745.305,79 | $5.054.688,96 | $11.920.692,83 | $11.896.151,33 | $-18.809.518,93 | $-18.475.594,26 |

Resultado positivo = a pagar; negativo = a favor. Las diferencias de débito y crédito son comprobantes que están en la DDJJ y no en los libros de ContaFlow, o imputados a otro período contable. El resultado de cada mes además arrastra el saldo anterior: después de un mes sin DDJJ (02, 05 y 06) la liquidación toma 0, y por eso 07 difiere tanto.

### SICORE: retenciones de las OPs contra F.744
| Período | Según fecha de OP | Según fecha de certificado | F.744 | Diferencia (OP − F.744) |
|---|---|---|---|---|
| 2026-01 | $731.929,15 | $731.929,15 | $840.119,15 | $-108.190,00 |
| 2026-02 | $452.947,32 | $452.947,32 | $247.589,32 | $205.358,00 |
| 2026-03 | $1.284.062,71 | $1.284.062,71 | $1.314.853,01 | $-30.790,30 |
| 2026-04 | $386.774,95 | $639.388,60 | $1.630.850,91 | $-1.244.075,96 |
| 2026-06 | $392.651,04 | $392.651,04 | $439.402,44 | $-46.751,40 |
| 2026-07 | $479.416,28 | $441.678,66 | $637.597,89 | $-158.181,61 |
| 2026-09 | $1.307.953,75 | $1.349.581,75 | $1.301.965,15 | $5.988,60 |
| 2026-10 | $1.533.930,20 | $1.492.302,20 | $1.559.013,51 | $-25.083,31 |
| 2026-11 | $2.142.669,09 | $2.142.669,09 | $2.165.825,69 | $-23.156,60 |

**A revisar:** 04/2026 (el F.744 declara $1.244.075,96 más que las OPs cargadas) y 01/02 (parecen retenciones imputadas a un mes distinto). En el resto, faltan retenciones de pagos que no están en la planilla.

### IIBB
La liquidación borrador no es comparable: 10 ventas de 09/2026 (y de los otros meses) no tienen jurisdicción asignada (neto del mes $71.712.250,24), no hay alícuota de Buenos Aires confirmada y no hay retenciones de IIBB sufridas cargadas. Todas las DDJJ 2026 dan saldo a favor.

### A revisar
- DDJJ que no están en la carpeta: IVA 02, 05 y 06/2026; IIBB 02, 03, 05 y 06/2026; SICORE 05 y 08/2026.
- Pagos en el extracto sin DDJJ que los explique: SICORE $572.657,28 (03/02), $912.015,30 (09/06), $305.298,13 (14/08), $349.725,69 (09/09), y tres menores del 10 y 11/03 ($14.968,85, $1.409,50, $9.241,34); IIBB $3.759.406,11 (11/03) y $670.339,52 (14/04).
- Planes de IVA 02/2026 (9 cuotas) e IVA 07/2026 (4 cuotas): figuran en el calendario y en el extracto, pero no está el PDF del plan. Sus cuotas sí quedaron en Vencimientos.
- SICORE 11/2026: el pago del 14/12 sale del calendario; falta el extracto de diciembre.
- No se crearon asientos de pagos de impuestos ni se marcaron esas líneas como conciliadas (igual que en 2025).
- No se generaron filas 2026 de SIRCREB, percepciones bancarias ni impuesto a los débitos (en 2025 salieron del extracto; este bloque no las pedía).

### Calendario: filas sin fecha, no cargadas
- IVA - Declaración y Pago — Noviembre 2026: Saldo a favor
- Ingresos Brutos — Noviembre 2026: Sin saldo a pagar

### Calendario de LBO (Libero Contenidos), no cargado
| Concepto | Período | Vencimiento | Importe | Estado |
|---|---|---|---|---|
| Prestamos | Enero 2026 | 2026-08-01 | $6.244.793,55 | Pagado |
| Cargas Sociales (F.931 / SUSS) | Julio 2026 | 2026-08-10 | $2.439.032,24 | Pagado |
| IVA - Declaración y Pago | Mayo 2026 | 2026-08-19 | $1.757.347,53 | Pagado |
| Cargas Sociales - Moratoria | Mayo 2026 | 2026-08-26 | $452.259,53 | Pagado |
| Prestamos | Enero 2026 | 2026-08-31 | $5.931.236,56 | Pagado |
| Cargas Sociales - Moratoria | Mayo 2026 | 2026-09-16 | $447.744,77 | Pagado |
| IVA - Declaración y Pago | Junio 2026 | 2026-09-21 | $2.973.616,17 | Pagado |
| Ingresos Brutos | Agosto 2026 | 2026-09-16 | $2.136.865,24 | Pagado |
| Prestamos | Enero 2026 | 2026-09-30 | $5.905.477,30 | Pagado |
| Cargas Sociales (F.931 / SUSS) | Septiembre 2026 | 2026-10-07 | $1.864.259,69 | Pagado |
| Cargas Sociales - Moratoria | Agosto 2026 | 2026-10-16 | $118.533,99 | Pagado |
| Ingresos Brutos | Septiembre 2026 | 2026-10-16 | $512.725,87 | Pagado |
| IVA - Declaración y Pago | Julio 2026 | 2026-10-20 | $1.596.086,94 | Pagado |
| Prestamos | Enero 2026 | 2026-10-30 | $5.878.762,80 | Pagado |
| Ingresos Brutos | Octubre 2026 | 2026-11-16 | $0,00 | Pagado |
| Cargas Sociales - Moratoria | Agosto 2026 | 2026-11-16 | $118.533,99 | Pagado |
| Cargas Sociales (F.931 / SUSS) | Noviembre 2026 | 2026-12-09 | $78.993,39 | Vencido |
| Cargas Sociales - Moratoria | Octubre 2026 | 2026-12-26 | $666.055,68 | Pendiente |
| Prestamos | Enero 2026 | 2026-11-29 | $5.851.057,64 | Pagado |
| Cargas Sociales - Moratoria | Agosto 2026 | 2026-12-26 | $118.533,99 | Pendiente |
| Ingresos Brutos | Noviembre 2026 | 2026-12-21 | $0,00 | Pagado |
| Prestamos | Enero 2026 | 2026-12-29 | $5.822.325,07 | Pagado |
| Cargas Sociales - Moratoria | Octubre 2026 | 2027-01-16 | $666.055,68 | Pendiente |
| IVA - Moratoria | Septiembre 2026 | 2027-01-16 | $343.888,09 | Pendiente |
| IVA - Declaración y Pago | Octubre 2026 | 2027-01-19 | $14.351.709,77 | Pendiente |
| Prestamos | Enero 2026 | 2027-01-28 | $5.792.527,00 | Pagado |
| Cargas Sociales - Moratoria | Agosto 2026 | 2027-01-16 | $118.533,99 | Pendiente |
| Cargas Sociales - Moratoria | Agosto 2026 | 2027-02-16 | $118.533,99 | Pendiente |
| IVA - Moratoria | Septiembre 2026 | 2027-02-16 | $343.888,09 | Pendiente |
| IVA - Declaración y Pago | Noviembre 2026 | 2027-02-19 | $15.512.511,65 | Pendiente |
| Cargas Sociales - Moratoria | Agosto 2026 | 2027-03-16 | $118.533,99 | Pendiente |
| IVA - Moratoria | Septiembre 2026 | 2027-03-16 | $343.888,09 | Pendiente |
| Cargas Sociales - Moratoria | Agosto 2026 | 2027-04-16 | $118.533,99 | Pendiente |
| IVA - Moratoria | Septiembre 2026 | 2027-04-16 | $343.888,09 | Pendiente |
| Cargas Sociales - Moratoria | Agosto 2026 | 2027-05-16 | $118.533,99 | Pendiente |
| IVA - Moratoria | Septiembre 2026 | 2027-05-16 | $343.888,09 | Pendiente |
| Cargas Sociales - Moratoria | Agosto 2026 | 2027-06-16 | $118.533,99 | Pendiente |
| IVA - Moratoria | Septiembre 2026 | 2027-06-16 | $343.888,09 | Pendiente |
| Cargas Sociales - Moratoria | Agosto 2026 | 2027-07-16 | $118.533,99 | Pendiente |
| IVA - Moratoria | Septiembre 2026 | 2027-07-16 | $343.888,09 | Pendiente |
| Cargas Sociales - Moratoria | Agosto 2026 | 2027-08-16 | $118.533,99 | Pendiente |
| IVA - Moratoria | Septiembre 2026 | 2027-08-16 | $343.888,09 | Pendiente |
| Cargas Sociales - Moratoria | Agosto 2026 | 2027-09-16 | $118.533,99 | Pendiente |
| IVA - Moratoria | Septiembre 2026 | 2027-09-16 | $343.888,09 | Pendiente |
| IVA - Moratoria | Septiembre 2026 | 2027-10-16 | $343.888,09 | Pendiente |
| IVA - Moratoria | Septiembre 2026 | 2027-11-16 | $343.888,09 | Pendiente |
| IVA - Moratoria | Septiembre 2026 | 2027-12-16 | $343.888,09 | Pendiente |

## Bloque 6 — Planillas de gestión

| Planilla | Cargado | Salteado | Control contra el origen |
|---|---|---|---|
| Cajas chicas | 4 saldos iniciales y 105 movimientos 2026 | Solapa "Control Moto" (detalle de viajes, no mueve saldo) | Time Out Pesos $2.590.669,81 y Control Mari $136.288,00, iguales a la planilla; las 4 cajas cuadran |
| Guías | 4 egresos 2026 y el ingreso inicial de 461 | — | Stock final 0, igual a la planilla (reemplaza el egreso único de 709) |
| Comisiones | 18 filas 2026 ($5.059.514,96: $4.485.828,23 facturado y $564.686,73 sin factura) y las 2 de 12/2025 enganchadas a su factura | Diciembre 2026 (sin calcular) | Cruzan con las facturas de los comerciales salvo marzo |
| Budget Time Out | 53 rubros (Presupuesto → "Time Out (budget)") | Solapa "Hoja 1" (copia de enero) | Ingresos $228.820.000,00 presupuestados / $218.895.228,53 reales; egresos $40.570.000,00 / $32.357.214,80. Los totales de la planilla cierran con sus renglones |
| Lote de pagos | 59 lotes ejecutados, 752 renglones, $1.040.123.982,90 | Solapa 29.12.2026 (futura), Hoja 14, Hoja 26, Tabla dinámica | 623 renglones unidos a su OP y 651 a su factura |

### A revisar
| Archivo | Motivo |
|---|---|
| Control de Cajas Chicas y  GUIAS - 2026.xlsx | Glup! Streaming USD: la planilla 2025 trae el saldo inicial USD 20.300 sin fecha; se cargó sin fecha. |
| Control de Cajas Chicas y  GUIAS - 2026.xlsx | Control Mari: el saldo a favor de $500.000 está fechado 04/12/2025 pero el primer egreso que descuenta es del 02/12/2025; se fechó el saldo inicial el 02/12/2025. |
| Control de Cajas Chicas y  GUIAS - 2026.xlsx | Las cajas USD (Time Out y Glup!) no tienen solapa en la planilla 2026: quedan con los movimientos 2025. |
| Control de Cajas Chicas y  GUIAS - 2026.xlsx | TO - PESOS 2026: 11 movimientos de 2026 estaban fechados 2025 (error de año); se cargaron en 2026 y cada uno conserva la fecha de la planilla en la descripción. |
| Control de Cajas Chicas y  GUIAS - 2026.xlsx | Control Mari: 2 movimientos de 2026 estaban fechados 2025 (error de año); se cargaron en 2026 y cada uno conserva la fecha de la planilla en la descripción. |
| Control de Cajas Chicas y  GUIAS - 2025.xlsx | Guías: varios movimientos 2025 no traen fecha y figuran como 01/01/2025 (carga anterior). |
| Comisiones - Time Out ARG.xlsx | 2026-03 Leandro Dahlman: la planilla calcula $361.599,88 y la FC 268 es por $357.099,88. |
| Comisiones - Time Out ARG.xlsx | 2026-03 Diego Waciarz: la planilla calcula $361.599,88 y la FC 410 es por $357.099,88. |
| Comisiones - Time Out ARG.xlsx | Desde junio 2026 solo factura comisiones Dahlman (Waciarz no tiene facturas posteriores a la 428): confirmar que no se le debe nada a Waciarz por junio en adelante. |
| Budget Time Out 2026 - Comercial & Editorial.xlsx | Los ingresos proyectados de este budget no son los mismos que los de "Comisiones - Time Out ARG" (ya cargados en Comercial), p. ej. febrero 17.820.000 contra 15.320.000: confirmar cuál manda. |
| Lote de Pagos - 2026.xlsx | Solapa "Hoja 14": no es un lote fechado; no se cargó. |
| Lote de Pagos - 2026.xlsx | Solapa "Hoja 26": no es un lote fechado; no se cargó. |
| Lote de Pagos - 2026.xlsx | Solapa "Tabla dinámica 1": no es un lote fechado; no se cargó. |
| Lote de Pagos - 2026.xlsx | Solapa "05.02.2026": el TOTAL PAGOS dice $29.887.640,11 y los renglones suman $30.687.892,11; se cargaron todos los renglones. |
| Lote de Pagos - 2026.xlsx | Solapa "12.02.2026": el TOTAL PAGOS dice $2.027.923,69 y los renglones suman $3.528.908,69; se cargaron todos los renglones. |
| Lote de Pagos - 2026.xlsx | Solapa "31.03.2026": el TOTAL PAGOS dice $25.205.552,48 y los renglones suman $25.355.552,48; se cargaron todos los renglones. |
| Lote de Pagos - 2026.xlsx | Solapa "10.04.2026": 8 renglones debajo de TOTAL PAGOS (compensaciones / cuentas auxiliares) no se cargaron. |
| Lote de Pagos - 2026.xlsx | Solapa "11.05.2026": el TOTAL PAGOS dice $29.805.702,79 y los renglones suman $29.842.628,8; se cargaron todos los renglones. |
| Lote de Pagos - 2026.xlsx | Solapa "23.06.2026": 1 renglones debajo de TOTAL PAGOS (compensaciones / cuentas auxiliares) no se cargaron. |
| Lote de Pagos - 2026.xlsx | Solapa "13.07.2026": el TOTAL PAGOS dice $13.020.298,04 y los renglones suman $14.170.298,04; se cargaron todos los renglones. |
| Lote de Pagos - 2026.xlsx | Solapa "27.07.2026": el TOTAL PAGOS dice $6.164.104,43 y los renglones suman $7.273.809,43; se cargaron todos los renglones. |
| Lote de Pagos - 2026.xlsx | Solapa "13.08.2026": el TOTAL PAGOS dice $9.523.685,35 y los renglones suman $9.819.241,25; se cargaron todos los renglones. |
| Lote de Pagos - 2026.xlsx | Solapa "15.09.2026": el TOTAL PAGOS dice $7.271.000 y los renglones suman $10.750.316,93; se cargaron todos los renglones. |
| Lote de Pagos - 2026.xlsx | Solapa "13.10.2026": el TOTAL PAGOS dice $4.276.222,88 y los renglones suman $4.872.222,88; se cargaron todos los renglones. |
| Lote de Pagos - 2026.xlsx | Ya existía un lote "Lote 04.12.2026" armado a mano (queda como estaba); el de la planilla entró como "Lote 04.12.2026 (planilla)". |
| Lote de Pagos - 2026.xlsx | Solapa "29.12.2026": fecha futura (5 renglones); no es un lote ejecutado y no se cargó. Armarlo desde la app cuando corresponda. |
| Lote 81 "Lote 04.12.2026" (borrador armado en la app) | 4 de sus 31 facturas ya figuran pagadas: revisarlo antes de enviarlo a aprobar. |

### Renglones de lotes sin OP asociada (129)
Impuestos, seguros, sueldos en efectivo y pagos sin comprobante cargado. Están en el lote, sin vínculo a una OP.

| Lote | Renglones |
|---|---|
| 05.01.2026 | FERRARO JOSE EZEQUIEL ($1.627.700,00); MARIANA PETRAGLIA ($800.000,00); LIBERO CONTENIDOS SOCIEDAD ANONIMA ($3.536.556,12) |
| 13.01.2026 | BASILICO NATALIA ($1.927.250,00); DIEGO WACIARZ ($463.921,00); KURAVSKY DARIO JAVIER ($968.000,00); ZADOROZNE NICOLAS ANDRES ($300.000,00); ALAN GOLDZIER ($400.000,00); SEGUROS AP ($47.000,00); SEGUROS PC ($133.000,00) |
| 20.01.2026 | VEP 1575175625 ($2.631,44) |
| 03.02.2026 | Nro. VEP: 1569695886 ($2.234.635,94); Nro. VEP: 1581068516 ($572.657,28); Nro. VEP: 1574458342 ($840.119,15); MARIANA PETRAGLIA ($400.000,00); Debito automatico ($836.859,41); LA MERIDIONAL SEGUROS ($26.731,87) |
| 05.02.2026 | KONSZTADT MAXIMILIANO ($260.000,00); KURAVSKY DARIO JAVIER ($461.490,00) |
| 19.02.2026 | Nro. VEP: 1588112859 ($247.589,32) |
| 03.03.2026 | MARIANA PETRAGLIA ($400.000,00); PITOCCO MARICEL CINTYA ($1.350.000,00); PITOCCO MARICEL CINTYA ($750.000,00); PITOCCO MARICEL CINTYA ($627.923,69); HITCOWORK SA ($4.467.320,00); ERA CONSULTORES LEGALES ($573.954,68); LA MERIDIONAL SEGUROS ($56.345,00); BASILICO NATALIA ($500.000,00); KURAVSKY DARIO JAVIER ($461.490,00) |
| 09.03.2026 | LA MERIDIONAL SEGUROS ($293.711,19); LIBERO CONTENIDOS SOCIEDAD ANONIMA ($931.213,13); LIBERO CONTENIDOS SOCIEDAD ANONIMA ($792.780,51) |
| 10.03.2026 | TECSER ($257.786,02); IIBB ($3.759.406,11); SICORE ($25.619,69); CARGAS SOCIALES MARICEL ($1.464.094,43); LA MERIDIONAL SEGUROS ($17.517,65) |
| 13.03.2026 | Mena Duarte ($400.000,00) |
| 31.03.2026 | LA MERIDIONAL SEGUROS ($56.345,00) |
| 10.04.2026 | PILO YAMILA NATALIA ($5.621.852,07); GEO MEDIA S.A ($4.568.006,93); GEO MEDIA S.A ($24.586.773,87); SICORE ($101.178,18) |
| 16.04.2026 | KURAVSKY DARIO JAVIER ($1.768.290,00) |
| 23.04.2026 | ERA CONSULTORES LEGALES ($573.953,55); ERA CONSULTORES LEGALES ($2.326.664,08) |
| 30.04.2026 | MARIANA ($3.592.872,91); MARIANA ($1.035.879,23); BASILICO NATALIA ($250.000,00); GEO MEDIA S.A ($12.785.123,97); LA MERIDIONAL SEGUROS ($108.118,90); LA MERIDIONAL SEGUROS ($56.344,14) |
| 11.05.2026 | PELLEGRINO ANDREA (Guido Corsini) ($50.000,00); GEO MEDIA S.A ($3.933.884,30); MERCANTIL ANDINA ($36.926,01) |
| 29.05.2026 | PITOCCO MARICEL CINTYA ($3.650.000,00) |
| 09.06.2026 | SICORE ($912.015,30) |
| 12.06.2026 | ESPACIO TECH SRL (AREA 3) ($883.872,00) |
| 23.06.2026 | MUNNE PABLO ($350.000,00); MUNNE PABLO ($400.000,00); MUNNE PABLO ($300.000,00); PSENNE SAMANTA PERLA ($950.000,00) |
| 13.07.2026 | PILO YAMILA NATALIA ($6.442.527,97); RICHARTE JAVIER ($150.000,00); RICHARTE JAVIER ($420.000,00) |
| 16.07.2026 | PELLEGRINO ANDREA (Guido Corsini) ($60.000,00); PELLEGRINO ANDREA (Guido Corsini) ($60.000,00); Mariana Petraglia ($400.000,00); Mariana Petraglia ($35.000,00) |
| 27.07.2026 | SICORE ($334.891,41); ANT GANANCIAS ($982.349,02) |
| 31.07.2026 | KURAVSKY DARIO JAVIER ($1.000.810,00) |
| 06.08.2026 | GEOMEDIA ($6.727.914,28) |
| 13.08.2026 | Ant. Ganancias 2025 ($970.780,51); IVA + Bs Pers Acc 2023 + DJJ ($836.859,41); IVA 02.2026 ($713,93); Sicore ($305.298,13); CORSINI GUIDO ($100.000,00); CORSINI GUIDO ($50.000,00); CORSINI GUIDO ($50.000,00) |
| 03.09.2026 | PETRAGLIA MARIANA ($3.056.846,00); JINKIS TOMAS ($1.000.000,00) |
| Prov. 03.09.2026 | GEOMEDIA ($6.200.000,00) |
| 08.09.2026 | GEOMEDIA ($2.810.538,03); SICORE - Retenciones ($349.170,73); SOBOL JULIAN DARIO ($60.000,00) |
| 11.09.2026 | LA MERIDIONAL ($41.284,34) |
| 15.09.2026 | Ganancias - Anticipo 2025 ($970.780,51); IVA - Moratoria ($713.932,24); IVA - Moratoria ($697.779,11); BS. Pers. Acc. ($29.859,45); DDJJ - Ganancias ($109.220,85); Cargas Sociales - Moratoria ($447.744,77) |
| 01.10.2026 | SEGUROS PC - POLIZA 362317 ($16.100,79); PETRAGLIA MARIANA ($3.139.697,00) |
| 07.10.2026 | GEOMEDIA ($9.379.489,84); CARGAS SOCIALES MARIANA ($1.864.259,69) |
| 13.10.2026 | Sicore 09.2026 ($710.897,24); IVA - Moratoria ($713.932,24); IVA - Moratoria ($697.779,11); BS. Pers. Acc. ($29.859,45); DDJJ - Ganancias ($109.220,85); Cargas Sociales - Moratoria ($118.533,99); MUNNE PABLO ($1.300.000,00) |
| 22.10.2026 | Ganancias - Anticipo 2025 ($970.780,51); Sicore 10.2026 ($1.435.758,50); ERA CONSULTORES LEGALES ($3.084.241,21); IVA 07.2026 ($1.596.086,94); CANGARO GUSTAVO ADRIAN ($763.559,00); MONTON MARIA BELEN ($660.000,00); ADINNOV ($1.042.593,40) |
| 02.11.2026 | PETRAGLIA MARIANA ($3.388.090,00) |
| Prov 02.11.2026 | CASA IGNACIO ($275.281,40); CASABENE JOSE ANDRES ($640.000,00); AZAR MATARRESE GERARDO MARTIN ($1.110.000,00); DURAND JULIAN IGNACIO ($380.000,00); DURAND JULIAN IGNACIO ($380.000,00) |
| 03.11.2026 | DE ALBA SEBASTIAN ($1.459.093,60) |
| 17.11.2026 | SEGUROS PC - POLIZA 362317 ($47.808,90); SICORE - Retenciones ($123.706,95); IVA - Moratoria ($713.932,24); IVA - Moratoria ($697.779,11); IVA - Moratoria ($1.348.218,51); BS. Pers. Acc. ($29.859,45); DDJJ - Ganancias ($109.220,85); Anticipo Ganancias ($970.780,51); Ingresos Brutos ($512.725,87); Cargas Sociales - Moratoria ($118.533,99) |
| 04.12.2026 | CORSINI GUIDO ($120.000,00) |

## Bloque 7 — Documentación

Pantalla nueva **Administración → Legajo de la empresa** (tabla `empresa_documentos`; archivos en `datos/legajo-empresa/`, fuera de git). Script: `scripts/etapa9/7-legajo.mjs`. La fecha de cada documento sale del propio documento (en el balance 2025, de la fecha de legalización).

| Tipo | Documentos | Fecha | Origen |
|---|---|---|---|
| Estatuto | 1 | 15/01/2015 (IGJ 09/02/2015) | 05. Legal y Societario |
| Constancia de CUIT | 1 | 06/04/2026, vence 06/05/2026 | 05. Legal y Societario |
| Inscripción Convenio Multilateral | 1 | 13/05/2026 | 05. Legal y Societario |
| Certificado de cumplimiento fiscal (A-404 ARBA) | 1 | 18/05/2026 | 05. Legal y Societario |
| Balance 2024 (legalizado, sin legalizar, presentación, pago) | 4 | 2025–2026 | BALANCES/2024 |
| Balance 2025 (estados, presentación, pago) | 3 | 30/06/2026 | BALANCES/2025 |
| Bienes Personales Acc. y Part. 2024 | 4 | 31/03/2026 | BALANCES/2024 |
| Participaciones societarias 2024 | 2 | 31/03/2026 | BALANCES/2024 |
| Impuesto a las Ganancias 2024 | 2 | 31/03/2026 | BALANCES/2024 |

**Cargados: 19.** Salteados: 5 archivos de la carpeta «Participaciones Societarias y Bs Pers Acc y Partic 2024», todos copias idénticas de los de BALANCES/2024.

### A revisar

- `05. Legal y Societario/Constancia de CUIT - IC.pdf`: la vigencia impresa terminó el 06/05/2026. Falta bajar una actual.
- `05. Legal y Societario/A404PDF.pdf`: vale 90 días hábiles desde el 18/05/2026; ya está vencido. No se cargó fecha de vencimiento porque el certificado no la imprime.

## Controles de cuadre al terminar la carga

> Foto al cierre de la etapa 9. La situación vigente está en «Respuestas de Ro (18/12)», al final.

`node scripts/run-controles.mjs`: **7 ✅ / 10 🔴** (antes de la etapa, 3 / 14). En verde: banco = extracto ($53.563.637,60), las 4 cajas, 3.584 asientos balanceados y estados de facturas emitidas.

| Rojo | Por qué | Qué falta |
|---|---|---|
| 60 OPs pagadas sin conciliar | 54 de la planilla 2026: 36 son de diciembre (el extracto llega al 30/11) y 18 de meses anteriores no tienen línea de banco que cruce. 5 son de Tango 2025 y 1 es manual (OP 2026-0001, 18/12). | Importar el extracto de diciembre y cruzar a mano las 18. |
| 92 facturas pagadas sin OP | 64 de 2026 ($98.759.240,38, listadas en el bloque 3) y 28 de 2025 ($5.302.056,00). | El comprobante de pago de cada una. |
| 200 diferencias con ARCA | Todas del período 2025: 98 en ARCA y no en compras, 65 números mal cargados, 24 en ARCA y no en ventas, 10 importes distintos, 3 en compras y no en ARCA. | Resolverlas en la pantalla de diferencias. |
| 7 retenciones de diciembre sin DDJJ SICORE | El período está en curso; la DDJJ todavía no se presentó. | Nada hasta presentarla. |
| 102 facturas recibidas sin asiento (aparece en dos controles) | Los 102 comprobantes son de proveedores sin cuenta contable. Principales: HITCOWORK, Fritzler, Cassinelli, Wow Creative. | La contadora define la cuenta de cada proveedor. |
| 35 facturas vencidas pendientes de pago | 24 vencieron en 2025 ($18.059.801,27) y 11 en 2026 ($3.999.670,44). | Confirmar si ya se pagaron. |
| Cuentas por defecto | 246 líneas de ventas en 41100 y 446 de gastos en 42209: falta la cuenta de cada cliente o proveedor. | Criterio de imputación. |
| Saldo 21101 | Ver el detalle de abajo. | |
| Saldo 11301: diferencia $46.400,06 | Factura B 00000152 de Asunto Impreso: figura cobrada, sin crédito ni asiento de cobro ($46.400,00). Los $0,06 son redondeo. | El comprobante de ese cobro. |

### Proveedores (21101): de dónde sale la diferencia de −$72.542.738,77

El mayor da $738.842,87 y las facturas pendientes suman $73.281.581,64.

| Causa | Efecto |
|---|---|
| Facturas sin asiento de compra (proveedor sin cuenta): sus pagos restan del mayor sin que la factura haya sumado | −$71.034.747,62 |
| Facturas pagadas sin OP: la compra está asentada y el pago no | +$97.542.167,38 |
| Notas de crédito aplicadas | −$29.697.263,97 |
| Pagos 2025 de facturas que no están cargadas (2024 y anteriores) | −$18.028.321,87 |
| **14 facturas 2025 con dos o tres OPs, cada una por el total** | −$24.839.217,33 |
| GEO MEDIA 00002590, pagada en parte (el control compara contra el total, no contra el saldo) | −$26.623.732,23 |
| Otras 4 facturas con saldo | +$138.376,72 |

### A revisar: pagos en cuotas registrados por el total (carga 2025)

> Resuelto el 18/12: ver el punto 2 en «Respuestas de Ro».

En 14 facturas de 2025 hay dos o tres OPs y cada una se asentó por el total. En varias, las líneas del banco muestran importes parciales (Ferreyra: $50.000 + $300.000 = $350.000; Casamiquela: $200.000 + $1.500.000 = $1.700.000). En otras no alcanzan el total o no tienen débito, así que puede haber OPs cruzadas con la factura equivocada. **No se corrigió**: implica revertir OPs históricas.

### A revisar: cargados a mano el 18/12, antes de esta carga

> Resuelto el 18/12: eran pruebas, anuladas (punto 4).

OP 2026-0001 (Aisen Leila, $60.000) y recibo RC-2026-001 (Asunto Impreso, $69.600, factura B 00000159, que además quedó con cobro «No cobrado»). No se tocaron: confirmar si son reales o de prueba.

## Respuestas de Ro (18/12)

Todo con asiento y reverso (no se borró ningún asiento). Backup antes de cada punto en `backups/contaflow-ro-p*`.

### 1. Lote 81 y FBR
- Las 4 facturas que figuraban pagadas (Cibeira, $122.996,50 cada una) se cancelaron al 100% ($491.986, extracto del 13/01 y comprobante): **salieron del lote**.
- FBR, factura 00000316: la OP 2026-0530 (25/11) retuvo $247.933,89 (2% del neto completo) y la OP 2026-0549 (03/12) volvió a retener $77.203,15. Se anuló la 0549 (reverso del asiento y certificado 00001-2026-00000138 anulado) y se rehízo como **OP 2026-0568**: $4.674.862,97, sin retención.
- Los $77.203,15 quedan como saldo de la factura y **entraron al lote 81**, sin retención. El lote queda en borrador: 28 ítems, $17.886.243,81.
- Corregido además el armado del lote: calcula la retención sobre el saldo (no sobre toda la factura) y suma al acumulado del mes las retenciones importadas.

### 2. Facturas 2025 con dos o tres OPs
| Caso | Qué pasó según el banco | Qué se hizo |
|---|---|---|
| Ferreyra FC 69 | $50.000 + $300.000 | OP 0041 y 0055, cada una por su cuota |
| Casamiquela FC 216 | $200.000 + $1.500.000 | OP 0082 y 0086 por su cuota |
| GEO Media FC 2467 | $2.000.000 + $2.409.816,44 y retención $74.114,56 | OP 0103 sin retención; OP 0106 con la retención |
| GEO Media FC 2529 | $3.307.632,26 + $400.000 y retención $62.313,15 | OP 0538 y 0552 por su cuota; anulado el certificado duplicado de la OP 0552 (la DDJJ 12/2025 coincide sin él) |
| Libero FC 99 | $1.500.000 + $1.596.910 (2025) + $3.536.556,12 (05/01/2026) | OP 0548 y 0556 por su cuota; **OP 2026-0569** nueva, con fecha e importe reales y su comprobante |
| Kuravsky FC 720 | Salieron $484.000 y volvieron $22.510 | OP 0127 anulada; OP 0123 neto $461.490 y retención $22.510 (la DDJJ 04/2025 la incluye) |
| Kuravsky FC 777 y 778 | $340.490 + $121.000 | OP 0378 y 0392 por lo transferido. La FC 778 queda con saldo $22.510 (**a revisar**) |
| Pilo FC 142 | Salieron $4.147.000 y volvieron $67.202,05 (retención) | OP 0181 anulada; OP 0180 con la retención y las dos líneas del banco |
| Luna FC 21 y 32 | $150.000 y $533.556 | La OP 0121 pagaba la FC 32, no la 21: reasignada. Tenía adjunto un comprobante ajeno, que se quitó |
| Spina FC 32 | Transferencia devuelta y pago nuevo | Anuladas OP 0247 y 0257; quedó la 0273 |
| Spina FC 39 y 41 | Transferencia rechazada y pago nuevo | Anuladas OP 0466 y 0470; quedó la 0481, enlazada a su línea |

**A revisar (sin tocar):**
- Massimino FC 9 ($50.000): figura pagada dos veces en el banco (29/09, «FC 8 y 9», y 23/10, «FC 9 OP 59»). No se puede saber qué pagó la segunda.
- Kuravsky FC 778, saldo $22.510: parece una retención sin certificado.
- OP 2025-0123: tiene la retención en el total pero no el renglón del certificado.
- Líneas del banco mal enlazadas: Ferraro $100.000 (30/09) apunta a la OP de Massimino 0413, y Falke $50.000 (23/10) a la 0461.

### 3. Caja chica
El arqueo «Rocio 09/12» nunca se había cargado como movimiento ni como saldo. Se sacó de la lista «a revisar».

### 4. Pruebas del 18/12
OP 2026-0001 y recibo RC-2026-001 anulados con reverso de sus asientos; las dos facturas volvieron a pendiente. Desde ahora un recibo se anula (no se borra).

### 5. Comisiones
- Waciarz: sin comisiones desde 06/2026; no había nada cargado a su favor desde entonces.
- Marzo: queda lo facturado ($357.099,88 cada uno), con la diferencia de $4.500 anotada como explicada.
- Regla nueva cargada con vigencia 11/2026 (se ve en Comercial → Comisiones): 4% de lo cobrado en el mes, sin IVA, de facturas Time Out **emitidas desde 11/2026**, sin descontar costos. Las reglas anteriores no se tocaron.
- Noviembre: cobrado $8.094.000 → **$323.760** (antes $229.760). Diciembre, parcial al 18/12: $2.194.000 → **$87.760**. Todo a Dahlman.
- **Para confirmar:** no entran los cobros de noviembre de facturas anteriores (FC 335 $8.100.000 y 348 $1.800.000), que ya tenían comisión con la regla vieja. Si entraran, noviembre daría $719.760. Con el cobro de la FC 335, la parte pendiente de agosto ($250.524,66) ya corresponde pagarla.

### 6. Banco, enero a junio
- Recalculado hacia atrás desde el inicio de julio ($38.879.592,13), la apertura del 01/01 da **−$22.651.592,50** contra $23.418.251,19 del cierre 2025: **diferencia $46.069.843,69**. Los saldos cargados no se modificaron.
- **La diferencia son débitos que no están en el archivo de enero a junio.** La línea diaria «Impuesto Ley 25.413 s/Débitos» es el 0,6% de lo debitado: de julio a noviembre cierra todos los días; de enero a junio hay 14 días con débitos de más. Sumados dan $46.069.847 (los $3 de diferencia son redondeo).

| Mes | Débitos que faltan | Días |
|---|---|---|
| Enero | $2.401.920 | 05/01 |
| Febrero | $15.717.924 | 02/02 $5.999.999 · 03/02 $1.350.001 · 24/02 $6.390.000 · 25/02 $1.977.924 |
| Marzo | $2.599.999 | 13/03 $1.250.000 · 31/03 $1.349.999 |
| Abril | $5.600.001 | 09/04 $1.300.000 · 30/04 $4.300.001 |
| Mayo | $4.950.001 | 15/05 $1.300.000 · 29/05 $3.650.001 |
| Junio | $14.800.002 | 11/06 $1.300.000 · 18/06 $5.500.001 · 25/06 $8.000.001 |

- Cuatro coinciden con OPs de Pitocco sin línea de banco: 05/01 ($2.401.920), 03/02 ($1.350.000), 31/03 ($1.350.000) y 30/04 ($4.300.000). Para el resto hay que pedir el extracto original al banco.
- El detalle diario está en `docs/banco-2026-ene-jun-recalculo.csv`.
- Conciliadas 6 líneas más (2 de Spina y 2 de Falke con su comprobante; VEP SICORE de enero y 1ª quincena de febrero). Quedan 227 sin conciliar en enero-junio.

### Controles de cuadre después de estos cambios
**7 ✅ / 10 🔴**. En verde: banco = extracto ($53.563.637,60), las 4 cajas, asientos balanceados y estados de facturas emitidas.

| Rojo | Por qué |
|---|---|
| 55 OPs sin conciliar (eran 60) | Diciembre (sin extracto todavía), pagos cuyo débito no está en el archivo de enero a junio y OPs sin línea que cruce |
| 91 facturas pagadas sin OP (eran 92) | Falta el comprobante de cada una |
| 200 diferencias con ARCA | Todas de 2025; no se tocaron |
| 7 retenciones de diciembre sin DDJJ | Período en curso |
| 102 facturas sin asiento (en dos controles) | Proveedores sin cuenta contable |
| 37 vencidas pendientes (eran 35) | Se suman facturas que volvieron a tener saldo (Kuravsky 778, prueba de Aisen) |
| Cuentas por defecto | Falta la cuenta de cada cliente y proveedor |
| 21101: diferencia −$63.368.864,30 (era −$72.542.738,77) | El mayor subió $24,4 M al sacar los pagos duplicados. El control compara contra el total de la factura, no contra el saldo: FBR 316 suma $15.000.000 aunque solo se deben $77.203,15 |
| 11301: $46.400,06 | Factura B 00000152 de Asunto Impreso: figura cobrada sin cobro |
