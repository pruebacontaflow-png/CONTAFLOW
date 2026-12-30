# Decisiones pendientes — ContaFlow

Generado: 22/11/2026. Actualizar con cada reunión con la contadora.

---

## 0. Retenciones Ganancias — verificación contra certificados Tango

### Regla implementada (confirmada por contadora 22/11/2026)
- Régimen 094 — Locaciones de obra y/o servicios
- Alícuota: 2% sobre importe neto sin IVA
- MNI: $67.170 acumulado por proveedor y por mes calendario
- Fórmula: `max(0, (acumulado_mes + base_nueva - 67170) × 0.02) - ya_retenido_en_mes`

### Certificados Tango — COINCIDEN (8)

| Proveedor | Período | Retenido Tango | Calculado | Diferencia |
|-----------|---------|---------------:|----------:|----------:|
| CIBEIRA | 2025-11 | $2.497,89 | $2.497,89 | $0,00 ✓ |
| Sosa Edgardo | 2025-11 | $5.256,60 | $5.256,60 | $0,00 ✓ |
| PILO | 2025-09 | $140.987,18 | $140.987,18 | $0,00 ✓ |
| Pilo | 2025-11 | $86.570,17 | $86.570,17 | $0,00 ✓ |
| Geo Media | 2025-10 | $347.980,20 | $347.980,20 | $0,00 ✓ |
| Geo Media | 2025-11 | $70.086,38 | $70.086,38 | $0,00 ✓ |
| FBR SA | 2025-11 | $130.888,00 | $130.888,00 | $0,00 ✓ |
| FBR SA | 2025-12 | $114.359,08 | $114.359,08 | $0,00 ✓ |

### Certificados Tango — NO COINCIDEN (6) — pendiente confirmar con contadora

| Proveedor | Período | Retenido Tango | Calculado por regla | Diferencia |
|-----------|---------|---------------:|--------------------:|-----------:|
| Pilo | 2025-10 | $445.989,29 | $114.940,44 | +$331.048,85 |
| Pilo | 2025-12 | $75.040,20 | $73.696,80 | +$1.343,40 |
| Kuarzo | 2025-11 | $180.366,60 | $92.546,96 | +$87.819,64 |
| Geo Media | 2025-09 | $702.692,66 | $646.989,51 | +$55.703,15 |
| Geo Media | 2025-12 | $295.566,28 | $288.954,71 | +$6.611,57 |
| FBR SA | 2025-09 | $81.790,63 | $81.301,23 | +$489,40 |

**Hipótesis:** Tango puede acumular distinto (distintas bases, distintos períodos, o incluye importes con IVA en la base).
**Acción:** Consultar a Soledad si tiene los certificados físicos o el criterio de base que usaba Tango.

---

## 1. Otros regímenes de Ganancias

La tabla `retenciones_config` tiene desactivados los regímenes 067, 217 y 001.
Los siguientes regímenes aparecen en `retenciones_aplicadas` importadas de Tango pero **no están configurados**:

| Código Tango | Descripción probable | Proveedor ejemplo |
|-------------|---------------------|-------------------|
| 116 | Honorarios | — |
| 30 | Alquiler | — |
| (en blanco) | Locaciones anteriores a sep 2025 | Varios |

**Acción:** Confirmar con Soledad si la empresa retiene por estos regímenes y cuál es la alícuota y MNI actual.

---

## 2. Alícuota para no inscriptos en Ganancias

No se conoce la alícuota aplicable a proveedores no inscriptos (ni en RG 830 ni en monotributo).

**Acción:** Consultar a Soledad la alícuota para no inscriptos (RG 830 art. 36).

---

## 3. Monotributistas

¿La empresa retiene Ganancias a monotributistas? ¿Hay MNI especial?

**Acción:** Confirmar con Soledad.

---

## 4. Certificados de exclusión de Ganancias

Se agregaron los campos en `proveedores`:
- `exclusion_ganancias_cert` — número de certificado
- `exclusion_ganancias_pct` — porcentaje de exclusión (0–100)
- `exclusion_ganancias_desde` / `exclusion_ganancias_hasta` — vigencia
- `exclusion_ganancias_pdf` — ruta al PDF

**Estado (15/12/2026):** implementado. Se carga desde la ficha del proveedor y se aplica al calcular la retención (OP manual y lote). Falta solo adjuntar el PDF del certificado.

---

## 5. Formato TXT SICORE

La contadora pidió exportación TXT SICORE (punto 8.2 del prompt).
Formato oficial ARCA no verificado en detalle.

**Acción:** Pedirle a Soledad el último TXT de ejemplo para validar el formato antes de implementar.

---

## 6. IIBB — CM vigencia

Las DDJJ de IIBB 2025 cargadas son de contribuyente local (SICOL, CABA).
Desde qué mes rige el Convenio Multilateral: **dato a confirmar con Soledad**.

---

## 7. IIBB Buenos Aires — alícuota

Actividad: 591110 Producción de filmes y videocintas.
Alícuota CABA: 3% (confirmada).
Alícuota Buenos Aires: **pendiente confirmar con Soledad**.

---

## 8. Tarjeta corporativa (Punto 3.5 — etapa 7)

Módulo nuevo tipo Clara:
- Tarjetas por persona con límite y consumo del mes.
- Gastos con comercio, categoría y comprobante.
- Gastos sin comprobante marcados automáticamente.
- Match con factura de proveedor al cargar el comprobante.

**Decisión pendiente:** ¿qué tarjeta/s usa la empresa? ¿tienen acceso a la API del emisor (Naranja, Visa Credicoop, AMEX)?

**Estado:** no implementado. Prioridad para después del 20/12.

---

## 9. Archivo banco Credicoop (Punto 2 — etapa 7)

El endpoint `/api/lotes-pagos/:id/archivo-banco` genera un CSV genérico.
El formato real de Credicoop para Pagos Masivos debe confirmarse con el ejecutivo de cuenta.

**Ver también:** `docs/conexion-banco.md`

---

## 10. Proveedores con cuenta de pasivo en el maestro (16/12/2026)

No se les asignó cuenta: una factura de gasto no puede imputarse a un pasivo. Sus facturas siguen sin asiento de compra.

| ID | Proveedor | CUIT | Cta del maestro | A confirmar |
|---:|-----------|------|-----------------|-------------|
| 54 | DEPOSITO PALERMO S.R.L. | 30-71168544-4 | 21112 Alquileres a Pagar | ¿Va 42221 Alquileres? |
| 66 | FRITZLER ARIEL HERNAN | 20-26836632-7 | 21112 Alquileres a Pagar | ¿Va 42221 Alquileres? |
| 76 | HITCOWORK SA S. A. | 30-71768513-6 | 21112 Alquileres a Pagar | ¿Va 42221 Alquileres? |
| 186 | SPS NOMINAS S.R.L. | 33-71767973-9 | 21701 Honorarios a Pagar | ¿Qué cuenta de gasto? |

La solapa «Sin cuenta - sugerida» no se cargó: la completa administración con la cuenta definitiva.

---

## 11. Datos de proveedores: maestro 2026 contra ContaFlow (16/12/2026)

Campos vacíos completados: CBU 23, alias 1, email 98, carpeta de Drive 0. Altas: 11.

### Diferencias (no se pisó nada: queda el dato de ContaFlow)

| ID | Proveedor | Campo | En ContaFlow | En el maestro |
|---:|-----------|-------|--------------|---------------|
| 83 | KUARZO ARGENTINA S.A. | Cuenta contable | 42221 | 21112 |
| 157 | EVANGELINA | Cuenta contable | 42209 | 42131 |

### Datos del maestro que no se cargaron o hay que revisar

- ALI FEDERICO EZEQUIEL: email «se habla por wpp» no es una dirección
- ALI NESTOR ANDRES: email «se habla por wpp» no es una dirección
- CANGARO GUSTAVO ADRIAN: email «se habla por wpp» no es una dirección
- KONSZTADT MAXIMILIANO: sin CUIT en el maestro; se cruzó por nombre (ID 162)
- LIBERO CONTENIDOS SOCIEDAD ANONIMA: email «n/a» no es una dirección
- MONTON MARIA BELEN: email «se habla por wpp» no es una dirección
- PESCI ROBERTA LOURDES: CBU de 21 dígitos (debe tener 22): 007002143004021864206
- PILO YAMILA NATALIA: email «se habla por wpp» no es una dirección
- RECABARREN MANUEL: CBU de 21 dígitos (debe tener 22): 143000171321217090019
- SPINA SEBASTIAN MATIAS: email «se habla por wpp» no es una dirección
- SZELSKE SOFIA: email «se habla por wpp» no es una dirección

### Proveedores dados de alta

| Proveedor | CUIT | Cuenta |
|-----------|------|--------|
| 4TIPOS S.R.L | 30-71676929-8 | 42131 |
| ALI FEDERICO EZEQUIEL | 20-37993367-0 | 42209 |
| CANGARO GUSTAVO ADRIAN | 20-26269360-1 | sin cuenta (maestro: 21701) |
| DE JUANO GUILLERMO TOMAS | 20-08106123-9 | 42131 |
| DUARTE GIMENA ILEANA | 23-32318405-4 | 42131 |
| GIORGIS NICOLAS | 20-30456692-3 | 42131 |
| MASIP SANTIAGO EMIGIO | 20-29154407-0 | 42131 |
| MONTON MARIA BELEN | 27-32383466-6 | sin cuenta (maestro: 21701) |
| ROMERO MAURO EZEQUIEL | 20-36028593-7 | 42131 |
| TORNESE VANINA LAURA | 27-25435368-5 | sin cuenta (maestro: 21701) |
| TROVATO NICOLAS MATEO | 20-22294974-3 | 42131 |

---

## 12. Facturas recibidas 2026 (16/12/2026)

Cargadas 780 de 785 filas de la solapa CxP.

**No cargadas: otra empresa**
- fila 65 · PILAR TAPIA · #23 · $ 2.553,00 (USD) — CROSSLATAM LLC
- fila 105 · PILAR TAPIA · #24 · $ 2.553,00 (USD) — CROSSLATAM LLC
- fila 622 · SLIPAK ROMINA MELISA · 00001C00000566 · $ 145.310,00 — LIBERO CONTENIDOS S.A.

Las únicas 2 facturas en USD del archivo son las de CROSSLATAM LLC: por eso no quedó ninguna factura en USD.

**No cargadas: ya estaban**
- fila 2 · WOW Creative Solutions SA · 0002A00000101 · $ 4.235.000,00 — ya está como Factura A del 2025-01-31 (estado pendiente_pago); el Excel dice Factura C
- fila 3 · FERRERO LEANDRO · 00001C00000097 · $ 550.000,00 — ya está como Factura C del 2025-11-17 (estado pendiente_pago)

**Cargadas, para revisar**
- fila 235 · SLESINGER VERENA · 00002A00001708 · $ 582.899,86: impuestos = 18.9 % del neto (no 21 %): revisar percepciones/exentos
- fila 236 · SLESINGER VERENA · 00002A00001709 · $ 399.221,86: impuestos = 18.1 % del neto (no 21 %): revisar percepciones/exentos
- fila 257 · SLESINGER VERENA · 00002A00001710 · $ 168.909,88: impuestos = 19.3 % del neto (no 21 %): revisar percepciones/exentos
- fila 258 · SLESINGER VERENA · 00002A00001711 · $ 97.860,40: impuestos = 18.9 % del neto (no 21 %): revisar percepciones/exentos
- fila 259 · SLESINGER VERENA · 00002A00001712 · $ 57.501,84: impuestos = 19.1 % del neto (no 21 %): revisar percepciones/exentos
- fila 375 · SLESINGER VERENA · 00002A00001722 · $ 52.968,08: impuestos = 17.2 % del neto (no 21 %): revisar percepciones/exentos
- fila 465 · ERA CONSULTORES LEGALES · 00003A00000514 · $ 58.160,00: neto $ 24.000,00 + impuestos $ 0,00 ≠ total (diferencia $ 34.160,00); se carga el total
- fila 689 · SLESINGER VERENA · 00002A00001756 · $ 317.511,96: impuestos = 17.5 % del neto (no 21 %): revisar percepciones/exentos
- fila 743 · SLESINGER VERENA · 00002A00001752 · $ 159.223,02: impuestos = 19.5 % del neto (no 21 %): revisar percepciones/exentos
- fila 751 · GEO MEDIA S.A · 00002A00002590 · $ 37.735.800,00: pagado parcial, queda pendiente por el total
- «MORELLO MARIA FLORENCIA» se cargó al proveedor MORELLO FLORENCIA (ID 168): confirmar que es la misma persona.
- El archivo no trae fecha de vencimiento: se puso fecha de emisión + 30 días, como en la carga 2025.
- Las pagadas no tienen OP (no venía en el archivo): quedaron «pendientes de conciliar».

**Sin asiento de compra por proveedor sin cuenta:** HITCOWORK SA S. A. (5), FRITZLER ARIEL HERNAN (14), SPS NOMINAS S.R.L. (3), DEPOSITO PALERMO S.R.L. (2), CANGARO GUSTAVO ADRIAN (1), MONTON MARIA BELEN (1), TORNESE VANINA LAURA (1).

---

## 13. Facturas emitidas 2026 (16/12/2026)

Cargadas 112 de 138 filas de la solapa CxC.

### ⚠️ Para confirmar primero: facturas con punto de venta 00002 en las columnas de LBO
11 facturas a la Municipalidad de La Matanza (00002B…) por $ 349.600.000,00 están en las columnas «Facturado x LBO», así que **no se cargaron**. El número tiene el formato de los comprobantes de IT Click (letra B), distinto del de LBO (001A…), aunque IT Click hasta ahora solo usó el punto de venta 00001. Confirmar quién las emitió.

### No cargadas: solo LBO
- fila 51 · MDA CONSULTORA S.A. · 001A000000156 · Febrero · $ 7.744.000,00
- fila 61 · IPG MEDIA BRANDS SA · 001A000000038 · Marzo · $ 5.324.000,00
- fila 71 · LIBERO CONTENIDOS SOCIEDAD ANONIMA · 001A000000164 · Abril · $ 15.000.000,01
- fila 75 · OMG ARGENTINA SRL · 001A000000165 · Mayo · $ 3.388.000,00
- fila 77 · MDA CONSULTORA S.A. · 001A000000167 · Mayo · $ 7.744.000,00
- fila 78 · LIBERO CONTENIDOS SOCIEDAD ANONIMA · 001A000000166 · Mayo · $ 15.000.000,01
- fila 80 · MMS COMUNICACIONES ARGENTINA SRL · 001A000000039 · Mayo · $ 13.431.000,00
- fila 95 · MUNICIPALIDAD DE LA MATANZA · 00002B00000033 · Agosto · $ 43.700.000,00
- fila 99 · MUNICIPALIDAD DE LA MATANZA · 00002B00000034 · Agosto · $ 21.850.000,00
- fila 100 · MUNICIPALIDAD DE LA MATANZA · 00002B00000035 · Agosto · $ 21.850.000,00
- fila 101 · MUNICIPALIDAD DE LA MATANZA · 00002B00000037 · Agosto · $ 43.700.000,00
- fila 113 · MUNICIPALIDAD DE LA MATANZA · 00002B00000038 · Septiembre · $ 43.700.000,00
- fila 121 · MUNICIPALIDAD DE LA MATANZA · 00002B00000039 · Septiembre · $ 43.700.000,00
- fila 125 · MUNICIPALIDAD DE LA MATANZA · 00002B00000040 · Septiembre · $ 21.850.000,00
- fila 126 · MUNICIPALIDAD DE LA MATANZA · 00002B00000041 · Septiembre · $ 21.850.000,00
- fila 130 · MUNICIPALIDAD DE LA MATANZA · 00002B00000042 · Septiembre · $ 43.700.000,00
- fila 131 · MUNICIPALIDAD DE LA MATANZA · 00002B00000043 · Septiembre · $ 21.850.000,00
- fila 132 · MUNICIPALIDAD DE LA MATANZA · 00002B00000044 · Septiembre · $ 21.850.000,00

### No cargadas: todavía sin número ni fecha de factura
- fila 29 · DAK GRUPO CREATIVO SRL · sin número · Agosto · $ 7.200.000,00
- fila 30 · DAK GRUPO CREATIVO SRL · sin número · Agosto · $ 9.000.000,00
- fila 31 · DAK GRUPO CREATIVO SRL · sin número · Septiembre · $ 7.200.000,00
- fila 32 · DAK GRUPO CREATIVO SRL · sin número · Septiembre · $ 9.000.000,00
- fila 103 · DAK GRUPO CREATIVO SRL · sin número · Octubre · $ 7.200.000,00
- fila 104 · DAK GRUPO CREATIVO SRL · sin número · Octubre · $ 9.000.000,00
- fila 105 · DAK GRUPO CREATIVO SRL · sin número · Noviembre · $ 7.200.000,00
- fila 106 · DAK GRUPO CREATIVO SRL · sin número · Noviembre · $ 9.000.000,00

### Cargadas, para revisar
- fila 9 · DAK GRUPO CREATIVO SRL · 00001A00000282 · Octubre: la fecha de cobro (2026-01-04) es anterior a la de la factura (2026-02-04)
- fila 10 · DAK GRUPO CREATIVO SRL · 00001A00000283 · Octubre: la fecha de cobro (2026-01-04) es anterior a la de la factura (2026-02-04)
- fila 58 · OMG ARGENTINA SRL · 00001A00000303 · Marzo: la fila tiene además factura de LBO 001A000000157 por $ 2.662.000,00; se cargó el importe de IT Click $ 1.908.970,00 (sin IVA) a nombre de OMG ARGENTINA SRL: confirmar receptor e IVA
- fila 59 · UP COMUNICACION SA · 00001A00000304 · Marzo: la fila tiene además factura de LBO 001A000000158 por $ 1.936.000,00; se cargó el importe de IT Click $ 1.503.182,66 (sin IVA) a nombre de UP COMUNICACION SA: confirmar receptor e IVA
- fila 62 · MDA CONSULTORA S.A. · 00001A00000301 · Marzo: la fecha de cobro (2026-04-29) es anterior a la de la factura (2026-04-30)
- fila 62 · MDA CONSULTORA S.A. · 00001A00000301 · Marzo: la fila tiene además factura de LBO 001A000000159 por $ 7.744.000,00; se cargó el importe de IT Click $ 2.615.168,66 (sin IVA) a nombre de MDA CONSULTORA S.A.: confirmar receptor e IVA
- fila 63 · LIBERO CONTENIDOS SOCIEDAD ANONIMA · 00001A00000305 · Marzo: la fila tiene además factura de LBO 001A000000160 por $ 15.000.000,01; se cargó el importe de IT Click $ 7.247.605,41 (sin IVA) a nombre de LIBERO CONTENIDOS SOCIEDAD ANONIMA: confirmar receptor e IVA
- fila 68 · OMG ARGENTINA SRL · 00001A00000332 · Abril: la fecha de cobro (2026-08-19) es anterior a la de la factura (2026-08-24)
- fila 68 · OMG ARGENTINA SRL · 00001A00000332 · Abril: la fila tiene además factura de LBO 001A000000161 por $ 9.801.000,00; se cargó el importe de IT Click $ 6.000.000,00 (sin IVA) a nombre de OMG ARGENTINA SRL: confirmar receptor e IVA
- fila 70 · MDA CONSULTORA S.A. · 00001A00000306 y 00001A00000307 · Abril: la fila trae dos números (00001A00000306 y 00001A00000307); se cargó como una sola factura 00000306 por el total
- fila 70 · MDA CONSULTORA S.A. · 00001A00000306 y 00001A00000307 · Abril: la fila tiene además factura de LBO 001A000000163 por $ 7.744.000,00; se cargó el importe de IT Click $ 6.009.111,60 (sin IVA) a nombre de MDA CONSULTORA S.A.: confirmar receptor e IVA
- fila 79 · TRANSITO SEGURO S.A. · 00001A00000308 · Mayo: la fila tiene además factura de LBO 001A000000168 por $ 16.038.508,32; se cargó el importe de IT Click $ 12.444.108,91 (sin IVA) a nombre de TRANSITO SEGURO S.A.: confirmar receptor e IVA
- fila 97 · ASUNTO IMPRESO SRL · 00001B00000152 · Junio y Julio: cobrada sin fecha legible («Octubre»): sin asiento de cobro
- fila 120 · TRANSITO SEGURO S.A. · 00001A00000345 · Septiembre: la fecha de cobro (2026-10-05) es anterior a la de la factura (2026-10-06)

### Clientes dados de alta sin CUIT (el archivo no lo trae)
- MMS COMUNICACIONES ARGENTINA SRL
- INDEXPORT MESSE FRANKFURT SA
- CLYHP COMUNICACIONES SA
- HAVAS MEDIA ARGENTINA SA
- NEW SOUL SRL
- ER ENTERTAINMENT SAS
- VOLF S.A.

---

*Próxima revisión: reunión con contadora.*

---

## 14. Etapa 8 — reunión 18/12 (18/12/2026)

### Para Ro
1. **Clave de la API de Claude:** la de `.env.local` no es válida. Crear una en console.anthropic.com (la API se factura aparte del plan de Claude), reemplazarla y reiniciar.
2. **Modelo del asistente:** quedó `claude-haiku-4-5` (variable `ASISTENTE_MODELO`). Hay modelos más nuevos: Haiku 5.5, más barato, y Opus 5.5, más capaz.
3. **Qué puede cambiar el asistente:** vencimientos, datos de contacto, gestiones y presupuesto. No toca CBU/alias ni nada con asientos. ¿Se amplía? Hoy solo un admin confirma.
4. **Privacidad:** los resultados de las consultas se envían a la API de Anthropic y el dictado usa el reconocimiento de voz del navegador (Chrome y Edge envían el audio a su proveedor).
5. **Certificado de ARCA** para consultar el padrón (`padron-arca.md`).
6. **Integraciones:** las cuatro preguntas al final de `integraciones.md`.

### Para la contadora
1. **Fondo fijo:** confirmar que el efectivo en pesos va a 11102 y en dólares a 11111.
2. **OP históricas:** 61 tienen un neto distinto del crédito al banco en su asiento (neto −$31.845.472,31), 2 un débito distinto del bruto ($0,01), 1 una retención que no coincide y 2 un total de retenciones distinto de sus renglones. No se modificaron.
3. **OP sin detalle:** 13 no tienen facturas (casi todas «Pitocco Maricel - SIN FC»).
4. **Pagadas sin OP:** 835 se toman como pagadas. Y confirmar si las pendientes están realmente impagas.
5. **Pago parcial:** GEO MEDIA ($37.735.800, «Pagado Parcial») muestra el total como saldo.
6. **Estado de los asientos:** los de compra, venta, cobro y manuales cargados en la app nacen «confirmado»; los pagos y los históricos, «borrador». ¿Se unifica?
7. **Tipo de cambio:** se usa la cotización «billetes», venta. ¿O «divisas»?
8. **Rendiciones:** el gasto va a 42209; definir la cuenta.

### A tener en cuenta
- El reverso lleva la fecha del original si el período está abierto; si está cerrado, la de hoy.
- El número de proveedor y de cliente se asignó por orden de alta.
- Ninguna pantalla pide el tipo de cambio al cargar: se aplica en la ingesta.
- Faltan en el maestro los clientes de 3 acuerdos: Ambrosía, Lo de Jesús y Lobo Café.
- Los archivos del legajo (`datos/legajos`) no entran en el backup de la base: copiarlos aparte.
- En el PDF de la OP, los títulos de sección se superponen con la primera línea.

## 15. Respuestas de Ro (18/12): lo que queda para decidir

### Para la contadora
1. **SICORE diciembre:** el certificado 00001-2026-00000138 (FBR, $77.203,15) se anuló en ContaFlow. No entró en ninguna DDJJ presentada: hay que excluirlo de la DDJJ de diciembre y anularlo en Tango.
2. **FBR, certificado 00001-2026-00000133** (OP 2026-0530): retuvo $247.933,89 sobre el neto completo de la factura, pero el certificado muestra una base de $8.469.366,85. Revisar antes de informarlo.
3. **Kuravsky FC 778:** saldo de $22.510, igual a una retención del régimen 116 sin certificado. ¿Se retuvo?
4. **Massimino FC 9:** dos pagos de banco (29/09 y 23/10) para una factura de $50.000. ¿A qué se imputa el segundo?

### Para Ro
1. **Comisión 4%:** confirmar que la base es sin IVA y solo de facturas emitidas desde 11/2026 (noviembre $323.760; con los cobros de facturas anteriores sería $719.760).
2. **Extracto enero a junio:** pedir el original al banco. Faltan débitos por $46.069.843,69 en 14 días (detalle en `carga-2026.md` y el CSV).
3. **Transferencia del 03/12 a FBR ($4.674.862,97):** solo la respalda la OP 654 de Tango; el extracto de diciembre todavía no está cargado y el comprobante guardado es el del 25/11.

## 16. Correcciones de la Etapa 10 con las respuestas de Ro (23/12)

### Para la contadora (Sole)
1. **Retenciones sufridas (cobros por menos que la factura):** se mantiene la cuenta 11413 «Retención sin identificar» para las que no tienen certificado, igual que en Tango. 2024-2025: la clasificación sale de los asientos de Tesorería de Tango (Ganancias 11408 / IIBB 11409 / sin identificar 11413). 2026: 41 certificados cargados con su PDF (Opticom, Geo Media, MDA y La Matanza); el resto queda en 11413 y en la lista «Certificados a pedir» (pantalla Retenciones sufridas). **La reclasificación definitiva de cada una la confirma la contadora.**
2. **Proveedores sin cuenta contable (124):** sin cambios. Falta que la contadora pase el maestro de proveedores de Tango con las cuentas o que se defina proveedor por proveedor (pendiente con Sole). Hasta entonces sus facturas no llevan asiento (por ejemplo Hitcowork).
3. **Cuenta 11413:** en el plan se llama «Retenciones ARBA»; en el uso real es «Retención sin identificar». Confirmar el nombre.

### Para Ro (después del cierre del 23/12)
1. **51 facturas emitidas cobradas sin cobro identificado ($ 260,5 M):** quedan 29 por $ 98,3 M en A revisar (22 se identificaron). Cruzarlas una por una contra el extracto 2025.
2. **Hitcowork FA 00002-00005279:** adjuntar el PDF del certificado de Ganancias 0000-2025-000057 (la OP de Tango lo numera 00001-2025-00000027: confirmar que son el mismo) y definir los **$ 1.000** que quedan como saldo de la factura («Diferencia a definir», fuera de lotes).
3. **8 recibos de Tango sin factura única ($ 470.842,87 de retenciones):** están cargados a nivel de recibo; falta que Ro asigne la factura de cada uno (lista con candidatas en `docs/control-paquete-2024-2026.md`, 0.2). Al asignarla se asienta y deja de estar «sin asiento». En La Cabrera (REC 21 y 24) las FC 167 y 169 de TKG están en A revisar con el mismo importe de $ 1.210.000.
4. **La Matanza, grupos de varias facturas (FC 129/130/132 y 128/131):** el certificado no indica la factura; las OP se asignaron por orden de fecha de cobro. Los importes por factura no cambian.
5. **Nombre de la cuenta 11413:** en el plan se llama «Retenciones ARBA»; se usa como «Retención sin identificar».

## 17. Etapa 11 (29–30/12/2026): lo que queda por decidir o cargar

### Para Ro
1. **Paquete del 29/12 sin cargar:** 23 facturas recibidas nuevas del CxP (sueldos y honorarios de diciembre, Azar 253 a 256, Falke 36 a 40, Geo Media 2594, Fritzler 112…), la NC 00001-00000013 de Ali Néstor (anula la FC 114), los pagos de impuestos del 29/12 (Anticipo Ganancias 2025 y SICORE 1.ª quincena de diciembre) y los lotes programados del 05/01 y 07/01/2027. El cierre pidió solo el cobro de la FC 356, por eso la sección 1 del control de paquete figura en rojo (41 facturas por $ 65.002.638,89 contra 20 por $ 21.869.142,41). ¿Se cargan en la próxima tanda?
2. **Cheque de MDA (Banco Macro N° 261223665):** el paquete no trae la fecha de emisión del cheque; quedó vacía (se guardó la fecha de recepción, 29/12/2026). Si Ro la tiene, se completa desde **Tratamiento cheques**.
3. **Retención de IIBB de $ 243.000 del recibo RC-2026-000105** (informada por Ro, 3 % sobre $ 8.100.000): sigue sin certificado; no está en la planilla 09.
4. **Acuerdo "Miniguías 2025":** importe mensual de $ 12.000.000 × 12 = $ 144 M contra ≈ $ 25,7 M facturados. Confirmar si el importe es mensual o total.
5. **Centros de costo parecidos** para unificar o dejar (Viáticos/Viaticos, LJ/Lucas Jinkis, Barreda/VB - Barreda, …). 622 facturas recibidas siguen sin centro y ningún proveedor tiene centro por defecto.
6. **Excel de Mari:** cargar el real en Cash Flow y comparar al peso (se verificó con un Excel sintético).
7. **Banco de cada proveedor** en el maestro (la planilla del lote dice "SIN BANCO").
8. **Reconexiones:** Google Drive con permiso de escritura (para renombrar con "CXP-") y clave de Claude válida; reiniciar la app real (puerto 3000) para que corran las migraciones nuevas.
9. **Fecha "Invalid Date"** en la columna "Creado" de `/usuarios` (error viejo, no se tocó).
10. **Multiempresa:** (a) para que los mails de otra empresa salgan hay que adaptar el flujo de n8n para que pase `x-empresa-id` (no se tocó n8n); (b) la empresa nueva usa la misma clave de Claude y la misma aplicación de Google que IT Click: si quieren otra clave o cuenta por empresa, hay que definirlo; (c) restaurar siempre juntas la base de IT Click y `datos/empresas/`; (d) crear la empresa real que corresponda desde **Sistema → Empresas** (razón social + CUIT) y cargar su plan de cuentas.

### Para la contadora (Sole)
1. **Asientos de cobro en borrador:** el del recibo RC-2026-000108 (Valores a Depositar 11121 + 11408 contra 11301) queda en borrador como los otros cobros del paquete; confirmarlo cuando corresponda. El de depósito del cheque también nacerá en borrador mientras el del cobro lo esté.
2. **Cuenta 11121 «Valores a Depositar»:** se usa como cartera de cheques de terceros. Confirmar que es la cuenta que quiere usar para eso.


## 18. Pendientes de la etapa 11 resueltos el 30/12/2026 (respuestas de Ro)

### Centros de costo (punto 7 del checklist)
- **Unificados:** Viaticos + Viáticos → **Viáticos**; LJ + LUCAS JINKIS + Lucas Jinkis → **Lucas Jinkis**; Barreda + BARREDA → **Barreda**. Los nombres viejos quedan como alias (se aceptan al cargar o importar facturas y se traducen al centro vigente) y cada factura que cambió de centro queda registrada en `centros_costo_cambios` (valor anterior y nuevo). Se deshace con `node scripts/etapa11/p2-centros-costo.mjs --revertir`.
- **No se unificaron** (Ro los pidió separados): «Viáticos Comerciales» (rendiciones del área comercial) y «VB - BARREDA» / «VB - PEPITA PISTO.» (hasta que Mari confirme).
- **La hoja «1 - Unificar nombres» propone una unificación que Ro no incluyó: «Varios» + «VARIOS»** (3 facturas). Es solo de mayúsculas y el maestro y los filtros ya las tratan como el mismo centro; no se tocó el texto de la factura. Si Ro lo aprueba, se agrega al mismo script.
- **Facturas sin centro (615 en la base; la hoja tenía 618, tres ya tienen centro):** se asignó el centro solo a los proveedores que usan el mismo en el 80 % o más de sus facturas con centro (**163 facturas «asignadas por historial»**, con el detalle en la nota de cada factura). **452 quedan sin centro y marcadas «A revisar»** (309 de proveedores que usan varios centros y 143 de proveedores que nunca tuvieron uno). Se ven en **A revisar → Facturas recibidas sin centro de costo** (con filtro) y en Facturas recibidas con la marca «A revisar» / «por historial». Los números coinciden con la hoja de Ro (164 / 309 / 145, menos las 3 que ya tienen centro).
- **Pendiente de Ro:** definir el centro de las 452 facturas «A revisar» (o el centro por defecto de cada proveedor, que ahora se puede cargar en Proveedores y se completa solo en las facturas nuevas).

### Acuerdos Miniguías (punto 11 del checklist)
- **Resuelto el pendiente 4 de la sección 17:** las Miniguías **no son mensuales**. Miniguías 2025 (acuerdo #16): OC 00293 del 24/07/2025 (Aeropuertos Argentina, vía OMD), **$ 12.000.000 + IVA en total** por 10 miniguías, desde agosto 2025, hasta el 03/11/2025, estado **finalizado** (cerrado), sin cuotas futuras. Miniguías 2026 (acuerdo nuevo): orden comercial 00009/26, mayo a julio 2026, **$ 2.800.000 + IVA en total**, finalizado.
- Las facturas de cada acuerdo (**Libero Contenidos**: FC A 0010-00000145 del 11/08/2025, FC A 0010-00000152 del 03/11/2025 y FC A 0010-00000165 del 22/05/2026) quedan citadas en las notas del acuerdo; **no se cargaron como facturas emitidas de IT Click** (son de Libero). Las facturas de IT Click a Libero por «Recupero Gastos Aeropuertos» no se vincularon a estos acuerdos.
- **Acuerdos por importe total:** el formulario de Acuerdos ahora tiene el campo «Importe total del acuerdo». Con el mensual en 0, Clientes comerciales reparte ese total en partes iguales entre los meses de la vigencia (sin fecha de fin, va todo en el mes de inicio). Resultado: Libero Contenidos, proyectado de acuerdos 2026 de $ 180.000.000 a $ 38.800.000; 2027 de $ 180.000.000 a $ 36.000.000 (ya no aparecen los $ 144 M); 2025 de $ 242.200.000 a $ 194.200.000.
- Se deshace con `node scripts/etapa11/p3-miniguias.mjs --revertir`.

### Banco de cada proveedor
- **Hecho:** `proveedores.banco` se completó con los tres primeros dígitos del CBU según la tabla oficial del BCRA (Comunicación «B» 13179 del 21/05/2026, Cuadros I y III; 74 entidades, guardadas en `src/lib/bancos-bcra.ts` con su fuente). 163 proveedores con CBU o alias, ninguno quedó sin banco. Los casos especiales: 000… → «Billetera virtual (CVU)» (1), alias en lugar de CBU → «Alias (sin CBU)» (3). Un código que no esté en la tabla queda vacío (no pasó con ninguno).
- **CBU actualizados desde el maestro del paquete:** Cubic Post (sin CBU → 0720204120000000318840; su CUIT provisorio pasó a 30-71658908-7), Villarreal (sin CBU → 0140068703501553654810) y Dalceggio (de Santander 0720484988000001293418 a BBVA 0170228840000035074278). Taboada ya tenía el mismo CBU. En 5 proveedores la base tiene CBU y el paquete no (figuran «SIN DATOS»): se conservó el de la base.
- **Comparación con el paquete:** 0 bancos distintos; el paquete usa nombres cortos («Banco Galicia») y ContaFlow la denominación oficial del BCRA («Banco de Galicia y Buenos Aires»). Detalle en `docs/bancos-proveedores.md`.
- **Autocompletado:** al guardar un proveedor con CBU (o al escribirlo en el formulario) el banco se completa solo; la planilla del lote usa el mismo cálculo. En el lote 81, «SIN BANCO» queda solo para los 5 proveedores sin CBU en el maestro.
- Se deshace con `node scripts/etapa11/p4-bancos-proveedores.mjs --revertir`.
