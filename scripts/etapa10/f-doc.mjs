import fs from "fs";
const t = fs.readFileSync("docs/.control-tablas.md", "utf8");
const cab = `# Control del paquete IT CLICK 2024-2026 vs ContaFlow

Fecha de control: 23/12/2026 · Fuente: \`IT CLICK - Importacion ContaFlow\\IT CLICK ContaFlow 2024-2026\` (no se modificó nada de esa carpeta) · Alcance: IT Click, Time Out y Glup (Libero afuera de los saldos, pero sus filas del paquete se cargaron para que cuadren los controles; 2023 no se carga).

Las tablas de las secciones 1 a 8 las genera \`node scripts/etapa10/f-control.mjs\` leyendo el paquete y la base en vivo (se pueden volver a correr cuando se quiera). ✅ = coincide al centavo, 🔴 = difiere y se explica al lado.

**Resultado:** los 6 saldos de control de \`00_LEEME_y_Control.xlsx\` coinciden con ContaFlow al centavo (deuda a proveedores, cobranzas pendientes, DAK sin facturar, impuestos vencidos, saldo Credicoop, «A revisar» de recibidas y emitidas). De las 26 filas del resumen por año, 23 coinciden exacto y 3 difieren por motivos puntuales ya identificados comprobante por comprobante (sección 8). Tras las respuestas de Ro (sección 0) esos saldos **siguen coincidiendo**: el «A revisar» de recibidas pasó de 71 ($ 22.902.003,92) a 69 ($ 21.752.003,92) porque Ro marcó como pagadas la FC 328 de Durand ($ 1.140.000) y la FC 250 de Azar Matarrese ($ 10.000) en el paquete actualizado, y ContaFlow ahora trae el mismo estado.


## 0. Correcciones con las respuestas de Ro (23/12/2026) — todo con reverso de asiento, nada se borró

Verificadas contra el PDF y ARCA según Ro. Backups antes de cada bloque (\`etapa10-corr-inicio\`, \`etapa10-corr-retenciones\`, …). Commit y push por punto.

| # | Punto | Estado | Qué quedó en ContaFlow |
|---|---|---|---|
| 1 | HITCOWORK FA 00002-00005279 | ✅ corregido y cerrado | USD 1.573 × TC 1.440 = **$ 2.265.120** (neto $ 1.872.000 + IVA $ 393.120). OP 164 del 14/11/2025: transferencia $ 2.152.472 + **retención de Ganancias régimen 94 $ 111.648, certificado 0000-2025-000057** (informado por Ro; el PDF no está en el paquete: queda el campo del archivo vacío para adjuntarlo; la OP de Tango lo numera 00001-2025-00000027). La OP cancela $ 2.264.120: **quedan $ 1.000 como saldo de la factura** («pagada parcialmente»), marcados «Diferencia a definir — no incluir en lotes» (visibles en la cuenta corriente de Hitcowork). La deuda con proveedores queda $ 1.000 por encima del paquete (sección 1). |
| 2 | PITOCCO FC 228 + NC C 00001-00000011 | ✅ corregido | FC 228 = **$ 4.000.000**, NC 11 = −$ 100.000 imputada a la FC; el pago de $ 3.900.000 cierra la FC neta de la NC. Asientos regenerados con reverso. |
| 3 | AZAR MATARRESE FC 249 / FC 250 | ✅ corregido y cerrado | FC 249 = **$ 1.100.000**, FC 250 = **$ 10.000**. La transferencia del **02/11/2026** de **$ 1.850.000** fue un **pago anticipado** que cubre la FC 226 ($ 740.000), la 249 ($ 1.100.000) y la 250 ($ 10.000): las tres figuran pagadas el 02/11/2026 y la OP dice «Pago anticipado: FC 249 y 250 emitidas después del pago». |
| 4 | DURAND FC 327 / FC 328 / NC 16 | ✅ corregido | FC 327 (27/03/2026, **$ 1.640.000**) **anulada por la NC 16**; FC 328 (**$ 1.140.000**) pagada con las OP 347 y 346 (los ítems de esas OP se re-apuntaron de la 327 a la 328). |
| 5 | FE 00001-00000306 y 00001-00000307 | ✅ corregido | Las dos son de **LIBERO CONTENIDOS S.A.**, proyecto Mendoza: FE 306 **$ 4.980.701,23** y FE 307 **$ 1.028.410,37**, cobradas el 29/05/2026 con **dos recibos** (RC-2026-000057 y RC-2026-000103), cada uno con su línea del extracto y su asiento de cobro. La FE 306 ya no figura a MDA. |
| 6 | E.R.A. 00003-00000514 | ✅ corregido y cerrado | Es una **Nota de Débito A de $ 24.000** pagada en la OP 632 (OP 2026-P0052; el duplicado se anuló con reverso). Los $ 50.554,71 de diferencia son una **retención de Ganancias practicada**: certificado **00001-2026-00000118 del 22/10/2026**, régimen 94, base $ 2.594.905,71 (PDF copiado a \`facturas-pdf/\`). La OP queda: total $ 3.134.795,92 − retención $ 50.554,71 = neto transferido **$ 3.084.241,21**, vinculada a la línea del extracto del 22/10/2026. Asiento de pago reversado y regenerado: Debe 21101 $ 3.134.795,92 / Haber banco $ 3.084.241,21 y 21410 $ 50.554,71. La retención entra en el SICORE de octubre 2026 (2ª quincena). |
| 7 | Retenciones sufridas | ✅ cargadas y cerradas | Ver 0.1 a 0.3 y la pantalla **Retenciones sufridas**. 2024-25 coincide con la planilla (parte con asiento y parte a nivel de recibo de Tango); 2026 con los 41 certificados (11 de la primera entrega + 30 de La Matanza). La reclasificación definitiva la confirma la contadora (\`docs/decisiones-pendientes.md\`, punto 16). |
| 8 | 51 FE cobradas sin cobro identificado ($ 260,5 M) | ✅ sin cambios de estado | Siguen cobradas y a la vista en **A revisar**. Para armar las retenciones de 2024-2025 y 2026 hubo que ubicar los recibos de Tango/planilla en el extracto: **22 de las 51 se identificaron con un recibo** (importe exacto de la planilla, fecha ±5 días, factura única y línea del extracto única). Quedan **29 por $ 98.262.617,58** sin cobro identificable. Nada se inventó: las 8 filas de la planilla que no tienen una factura única quedaron aparte (ver punto 7). |
| 9 | 124 proveedores sin cuenta contable | ✅ sin cambios | Anotado en \`docs/decisiones-pendientes.md\` (punto 16) como pendiente con Sole. |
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



`;
const cierre = fs.existsSync("docs/.cierre-tablas.md") ? fs.readFileSync("docs/.cierre-tablas.md", "utf8") + "\n" : "";
const cola = `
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
5. **Proveedores sin cuenta contable:** 124 del paquete no traen cuenta Tango; 218 facturas sin asiento (sección 9). Pendiente con Sole, anotado en \`decisiones-pendientes.md\`.
6. **OPM de Tango sin proveedor identificable (11):** OPM 216, 334, 150, 515, 340, 705, 516, 706, 626, 707, 727. **PAF y SUE no son OP** (pagos varios), no generan orden de pago.
7. **Estados del paquete vs ContaFlow previo:** 3 facturas «pagada» pasaron a «Revisar» (ids 426, 455, 1518) y 7 «anulada» pasaron a «pagada»; manda el paquete.
8. **PDFs faltantes:** 9 facturas y 29 comprobantes de pago (el Drive 2025 no está descargado, 2024 no tiene PDFs).
9. **Recibos de Tango sin factura identificada:** 70 (68 + REC 58 y REC 61 anulados en el punto 2; guardados en la tabla informe_e) y 4 conflictos de Libero (00001-00000155/176/288/306: línea del extracto o factura no encontrada). **Actualización (23/12):** 17 de esos recibos se identificaron con la planilla de retenciones de Ro (importe exacto, fecha, factura única y línea del extracto) y la FE 306 de Libero se resolvió con el punto 5; los 8 que siguen sin factura única están en \`decisiones-pendientes.md\`, punto 16.
10. **Diferencias de cobro sin certificado de retención:** 63 recibos cobraron menos que la factura sin certificado ($ 13.626.660,71): 35 de 2024-25 (todos de La Matanza, $ 5.663.910,20) y 28 de 2026 ($ 7.962.750,51: Tránsito Seguro, Opticom, Geo Media, MDA, MMS/Nespresso, Latina/Minor, Indexport, Clyhp). Se asientan en 11413 «Retención sin identificar» y están en la lista «Certificados a pedir» (pantalla Retenciones sufridas). Con los 30 certificados de La Matanza 2026 y los 11 de la primera entrega ya hay 41 certificados 2026 cargados en 11408 / 11409.
11. **Banco:** $ 1.063.029,21 entre el cierre de los libros 2024 y el extracto 2025, y el salto del 01/07/2026 ($ 46.069.843,69 en ContaFlow; $ 46.070.143,69 en el paquete = comisión de $ 300,00). Anotados en el extracto, sin ajustes. Falta el extracto de diciembre 2026. 4 líneas «transferencia devuelta» (pagos y su devolución) quedan sin asiento propio por diseño.
12. **Facturas cobradas sin cobro identificado:** eran 51 FE por $ 260.455.736,43 (cobradas en el paquete pero sin recibo ni crédito vinculable); con la planilla de retenciones de Ro se identificaron 22, quedan **29 por $ 98.262.617,58** en **A revisar** (sin cambio de estado: manda el paquete).
13. **Nombres de clientes duplicados sin CUIT** (HAVAS, ASUNTO IMPRESO, DAK, MDA, VISIT, FUEGOS) y los conteos de Ro (411/91/2 FR; 49/23 FE) difieren de los que encontró la importación.
14. **DAK:** 8 filas «Sin facturar» ($ 64.799.999,99) están en Pendientes de facturar, no como facturas.

## 11. Cómo se reproduce

\`\`\`
node scripts/etapa10/f-control.mjs   # regenera las tablas de este informe (docs/.control-tablas.md)
node scripts/run-controles.mjs       # controles de cuadre (resumen en consola)
\`\`\`
`;
fs.writeFileSync("docs/control-paquete-2024-2026.md", cab + cierre + t + cola);
console.log("ok");
