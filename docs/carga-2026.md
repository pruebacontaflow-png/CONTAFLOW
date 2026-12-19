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
