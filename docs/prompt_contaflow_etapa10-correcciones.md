# Prompt para Claude Code — Etapa 10: correcciones con las respuestas de Ro al informe del paquete (23/12/2026)

Fuente: las respuestas de Ro a la sección 10 de `docs/control-paquete-2024-2026.md`. Ro verificó cada caso contra el PDF y ARCA.

Reglas de siempre:
- backup antes de empezar;
- todo con asiento y con reverso: nunca se borra, se anula o se reversa;
- comprobantes nuevos con su PDF si está en el paquete;
- commit + push por punto.

Al terminar, volvé a correr `node scripts/etapa10/f-control.mjs` y los controles de cuadre.

## 1. HITCOWORK SA — FA 00002-00005279
**El correcto es el paquete.** Es una factura en **USD: USD 1.573 a TC 1.440 = $ 2.265.120**. ContaFlow la cargó como $ 1.573.
- Corregila a moneda USD, importe USD 1.573, tipo de cambio 1.440 y total en pesos $ 2.265.120. Reversá el asiento de compra viejo y generá el nuevo.
- Se pagó el **14/11/2025 con la OP 164** (neto transferido $ 2.152.472). Vinculá la factura a esa OP. La diferencia entre $ 2.265.120 y $ 2.152.472 tiene que ser retención o NC: buscala en la OP 164 de Tango y en las retenciones, sin inventarla. Si no aparece, va a la lista a revisar.

## 2. PITOCCO MARICEL CINTYA — FC C 00001-00000228
- El PDF y ARCA dicen **$ 4.000.000**. El mismo día, el **27/10/2026**, emitió la **NC C 00001-00000011 por $ 100.000**.
- El pago del **02/11/2026 por $ 3.900.000** es la FC menos la NC.

Corregí la FC a $ 4.000.000, cargá la NC 00001-00000011 imputada a la FC 228 (aplicada) y dejá el pago de $ 3.900.000 cancelando las dos. Reversá y regenerá los asientos.

## 3. AZAR MATARRESE GERARDO MARTIN — FC C 00004-00000249
- El PDF y ARCA dicen **$ 1.100.000**. Los $ 10.000 de diferencia son **otra factura: FC C 00004-00000250 del 30/11/2026 por $ 10.000**.
- La transferencia del **02/11/2026 por $ 1.850.000** cubre la FC 226 ($ 740.000), la FC 249 ($ 1.100.000) y la FC 250 ($ 10.000).

Corregí la 249 a $ 1.100.000, cargá la 250 y dejá las tres pagadas el 02/11/2026 con la misma OP o pago, conciliada con esa línea del extracto. La fecha de la 250 (30/11) es posterior al pago (02/11): cargala tal como la informa Ro y anotalo en la lista a revisar para que lo confirme con el PDF.

## 4. DURAND JULIAN IGNACIO — FC C 00001-00000327 y 00001-00000328
- La **FC 327** ($ 1.640.000, del 27/03/2026) está **anulada por la NC C 00001-00000016 del 30/03/2026**.
- El mismo 30/03 emitió la **FC 00001-00000328 por $ 1.140.000**, que es la que vale.
- La 328 se pagó en dos transferencias: **16/04/2026 por $ 380.000 (OP 347)** y **11/05/2026 por $ 760.000 (OP 346)**. En el banco dicen "FC 327" porque se referenció el número viejo.

Dejá la 327 "Anulada (NC)" con la NC 16 imputada, cargá la 328 pagada y vinculá las OP 347 y 346 (y sus líneas del extracto) a la 328, no a la 327.

## 5. FE 00001-00000306 y 00001-00000307
**El correcto es el paquete.** Según ARCA:
- la **FC 306** es a **LIBERO CONTENIDOS S.A. por $ 4.980.701,23**;
- los $ 6.009.111,60 que ContaFlow tiene como MDA son la suma de la FC 306 y la **FC 307 a Libero por $ 1.028.410,37**.

Las dos son a Libero, del proyecto **Mendoza** (que Libero le refactura a MDA), y se cobraron el **29/05/2026 en dos transferencias de Libero**.

Corregí la 306 (cliente Libero, $ 4.980.701,23), cargá la 307 (Libero, $ 1.028.410,37), las dos con proyecto Mendoza y cobradas el 29/05/2026, con dos recibos conciliados a las dos líneas del extracto. Reversá el asiento viejo de MDA.

## 6. E.R.A. CONSULTORES LEGALES SRL — 00003-00000514
**No es una factura de $ 58.160:** es una **Nota de Débito A por $ 24.000** (PDF y ARCA). Los $ 58.160 eran un error de la planilla.
- Corregila a ND A 00003-00000514 por $ 24.000.
- Está **pagada en la OP 632 del 22/10/2026**, junto con las FC 3018, 3019, 3020 y 3083. Vinculala a esa OP.
- **No la anules.**

## 7. Retenciones sufridas (cobros por menos que la factura)
Son retenciones que hace el cliente. **Se mantiene la cuenta 11413 "Retención sin identificar"** para las que no tienen certificado, igual que en Tango.

- **2024-2025:** clasificá según la hoja "Cobros 2024-2025 Tango" de `09_Retenciones_en_Cobros.xlsx` (sale de los asientos de Tesorería de Tango). Son 111 recibos con **$ 23.703.432,60**, que se dividen en:
  - Ganancias (11408): **$ 13.194.481,58**;
  - IIBB (11409): **$ 4.668.480,95**;
  - sin identificar (11413): **$ 5.840.470,07**.

  Los asientos de cobro de ContaFlow tienen que usar esas mismas cuentas y dar esos mismos totales.
- **2026:** son 54 cobros con **$ 25.940.463,78** de diferencia. Ro actualizó el paquete:
  - **`09_Retenciones_en_Cobros.xlsx`**: hoja "Cobros 2024-2025 Tango" (cada recibo con Ganancias 11408, IIBB 11409 y sin identificar 11413), hoja "Cobros 2026 Banco vs FC" (por cobro: total de las FC, ingreso al banco, retención de Ganancias e IIBB según certificado, diferencia sin certificado y archivo del certificado) y hoja "Notas" con las fuentes;
  - **`PDF/Retenciones_Cobros_2026/`**: los 11 certificados, nombrados con el cliente y la factura (Opticom FC 309, 310, 330, 339 y 346; Geo Media FC 316, 326 y 327; MDA FC 317, 344 y 352).

  Usá ese archivo como fuente:
  - cargá cada certificado en Retenciones sufridas con su PDF (copialo a `facturas-pdf/`);
  - reclasificá de 11413 a **11408 (Ganancias)** o **11409 (IIBB)** con el importe exacto de la planilla;
  - la "Diferencia sin certificado" queda en **11413**.

  Los totales de la planilla tienen que coincidir con los asientos de ContaFlow.
- Los demás no tienen certificado. Armá en Retenciones sufridas una lista **"Certificados a pedir"** por cliente, con factura, fecha e importe: La Matanza, Tránsito Seguro, Latina/Minor, Nespresso, Hotelga, Clyhp, OMD y los meses que faltan de Opticom, MDA y Geo Media.
- La reclasificación definitiva de cada una la confirma la contadora. Anotalo en `docs/decisiones-pendientes.md`.

## 8. 51 facturas emitidas cobradas sin cobro identificado ($ 260,5 M)
Quedan en **"A revisar"**, sin cambios. Ro todavía no las cruzó una por una contra el extracto 2025.

## 9. Proveedores sin cuenta contable (124)
Sin cambios. Falta que la contadora pase el maestro de proveedores de Tango con las cuentas, o que se defina proveedor por proveedor. Anotalo en `docs/decisiones-pendientes.md` como pendiente con Sole.

## 10. ASUNTO IMPRESO — FE 00000152
Se cobró el **18/11/2026** con una transferencia de Asunto Impreso por **$ 46.400** (el importe exacto de la FC).

Generá el recibo con fecha 18/11/2026, conciliado con esa línea del extracto, y el asiento de cobro. Con esto el control de 11301 tiene que quedar solo con los $ 9.300.000 de la apertura 2023.

## 11. Cobro de OMD — FC 335
El crédito del **26/11/2026 por $ 9.558.000**, que en el banco dice "AEROPUERTOS ARG FC 352", es en realidad el **cobro de la FC 335 de OMD ($ 9.801.000)**. Los **$ 243.000 de diferencia son la retención de IIBB** (3% sobre el neto).
- Desvinculá esa línea de la FC 352 si estaba vinculada.
- Generá el recibo de la FC 335 de OMD por $ 9.558.000 cobrados más $ 243.000 de retención de IIBB (11409), y conciliá la línea.
- Si la FC 352 queda sin cobro, revisá su estado y avisá.

## Al terminar
- `docs/control-paquete-2024-2026.md` actualizado con cada punto ✅ corregido.
- Volvé a correr `f-control.mjs`: los saldos de control tienen que seguir coincidiendo. Si alguno cambia por estas correcciones (por ejemplo, el resumen por año), explicá por qué.
- Controles de cuadre, checklist y estado actual actualizados.
- git push.
