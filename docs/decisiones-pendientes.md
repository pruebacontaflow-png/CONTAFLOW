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

*Próxima revisión: reunión con contadora.*
