# Prompt para Claude Code — Etapa 10: cierre de los "Para confirmar" y retenciones de La Matanza (23/12/2026)

Fuente: las respuestas de Ro a la sección "Para confirmar" de `docs/control-paquete-2024-2026.md`, verificadas por Ro contra el mail, el banco y ARCA.

Reglas de siempre:
- backup antes;
- todo con asiento y con reverso: nada se borra;
- commit + push por punto.

Al terminar, volvé a correr `node scripts/etapa10/f-control.mjs` y los controles de cuadre.

## 1. HITCOWORK SA — FA 00002-00005279 ($ 2.265.120)
- Existe el certificado de **retención de Ganancias N° 0000-2025-000057 por $ 111.648**, enviado por el proveedor el 14/11/2025. La OP 164 suma la transferencia ($ 2.152.472) más esa retención: **$ 2.264.120**.
- Cargá la retención practicada en la OP 164 con ese número de certificado, régimen 94 e importe. El PDF no está en el paquete: dejá el campo del archivo vacío para adjuntarlo después.
- Contra la factura de $ 2.265.120 quedan **$ 1.000 sin cancelar**. La FC 662 se pagó completa el 26/12 y no los compensó.
- **Dejalos como saldo pendiente de la factura** (la factura queda "pagada parcialmente", saldo $ 1.000), marcados "Diferencia a definir — no incluir en lotes" para que no entren solos en un lote. Mostralos en la cuenta corriente de Hitcowork.
- En el control del paquete, explicá que la deuda con proveedores queda $ 1.000 por encima del paquete por este motivo.

## 2. AZAR MATARRESE — pago anticipado
- El comprobante del banco confirma la **transferencia del 02/11/2026 por $ 1.850.000**. Fue un **pago anticipado**: las FC 249 (13/11) y 250 (30/11) se emitieron después.
- El pago cubre la FC 226 ($ 740.000), la 249 ($ 1.100.000) y la 250 ($ 10.000), y la fecha de pago correcta de las tres es **02/11/2026**.
- Dejalo así, sacalo de "Para confirmar" y anotá en la OP "Pago anticipado: FC 249 y 250 emitidas después del pago".
- En el informe, corregí el texto que dice "02/11/2025": es **02/11/2026**.

## 3. E.R.A. CONSULTORES LEGALES — OP 632
Los $ 50.554,71 son una **retención de Ganancias practicada**. La OP 632 queda así:
- total $ 3.134.795,92;
- retención de Ganancias $ 50.554,71;
- neto transferido $ 3.084.241,21.

Cargá la retención con el **certificado 00001-2026-00000118 del 22/10/2026**, régimen 94, base sujeta a retención $ 2.594.905,71. El PDF está en el paquete: `PDF/OP_y_Retenciones_Practicadas_2026/OCTUBRE/ERA LEGALES/O_P_0000100000632_G00000118.pdf`. Copialo a `facturas-pdf/`.

Ajustá el asiento de pago de la OP 632 con reverso: Debe 21101 $ 3.134.795,92 / Haber banco $ 3.084.241,21 y 21410 $ 50.554,71. Verificá que la retención entre en el SICORE de octubre 2026.

## 4. FE 00001-00000303 y 00001-00000332
**Lo correcto es el paquete.** En ARCA las dos están emitidas a **LIBERO CONTENIDOS S.A. (CUIT 30-71206355-2)**:
- FC 303 del 22/05/2026 por $ 1.908.970 (proyecto Audi Q3);
- FC 332 del 24/08/2026 por $ 6.000.000.

OMG es cliente de Libero, no de IT Click. Cambiá el cliente a Libero en las dos, con reverso y nuevo asiento de venta, y movelas en sus recibos y cuentas corrientes.

## 5. Retenciones 2024-2025 de 8 recibos de Tango ($ 470.842,87)
En Tango las retenciones se registran **por recibo, no por factura**, así que está bien que queden a nivel de recibo. Cargalas así en ContaFlow: retención asociada al recibo, con la cuenta de la planilla (11408, 11409 o 11413), aunque no tenga factura única.

Entregá a Ro la lista de esos 8 en `docs/control-paquete-2024-2026.md` con:
- número de recibo de Tango;
- fecha;
- leyenda completa tal como viene;
- importe cobrado;
- cada retención por cuenta;
- facturas candidatas del mismo cliente.

Ro los va a revisar uno por uno. Con esto los totales 2024-2025 tienen que coincidir con la planilla: Ganancias $ 13.194.481,58 · IIBB $ 4.668.480,95 · sin identificar $ 5.840.470,07.

## 6. Retenciones de La Matanza 2026 (30 certificados)
Ro bajó del Portal de Proveedores de la Municipalidad **30 certificados (15 de Ganancias y 15 de IIBB)**, que corresponden a las FC 122 a 144.
- Están en `PDF/Retenciones_Cobros_2026/MATANZA/` (30 PDF) y el detalle en `09_Retenciones_en_Cobros.xlsx`, hoja "Cobros 2026 Banco vs FC". Ya verifiqué que la planilla suma **15 cobros, Ganancias $ 5.641.216,88 e IIBB $ 8.580.000,00**.
- En cada cobro, Ganancias más IIBB es exactamente la diferencia entre la factura y lo que entró al banco.

| FC | OP Municipalidad | Ret. Ganancias | Ret. IIBB |
|---|---|---:|---:|
| 122 | 396 | 600.000,00 | 840.000,00 |
| 124 | 319 | 298.656,60 | 420.000,00 |
| 125 | 591 | 246.590,48 | 420.000,00 |
| 129, 130 y 132 | 1223, 1301 y 1398 | 300.000,00 c/u | 420.000,00 c/u |
| 128 y 131 | 1403 y 1478 | 300.000,00 c/u | 420.000,00 c/u |
| 136 | 1755 | 298.656,60 | 480.000,00 |
| 135 | 2510 | 600.000,00 | 960.000,00 |
| 134 | 2859 | 600.000,00 | 960.000,00 |
| 138 | 3337 | 298.656,60 | 480.000,00 |
| 139 | 3718 | 300.000,00 | 480.000,00 |
| 140 | 4108 | 298.656,60 | 480.000,00 |
| 144 | 4428 | 600.000,00 | 960.000,00 |
| **Total** | | **5.641.216,88** | **8.580.000,00** |

Cómo cargarlos:
- Cargá cada certificado en Retenciones sufridas con su PDF, copiado a `facturas-pdf/`.
- Reclasificá en el asiento de cobro de **11413 a 11408 (Ganancias) y 11409 (IIBB)**, con reverso.
- **FC 129, 130 y 132, y FC 128 y 131:** los certificados no traen el número de factura, solo la OP de la Municipalidad. Como las facturas son del mismo importe y las retenciones son idénticas, asigná cada OP a una factura del grupo por orden de fecha de cobro. Anotá en cada uno "OP asignada por orden: el certificado no indica la factura". Los importes por factura quedan correctos igual.
- **FC 151 y 156 no van a IT Click:** se anularon con NC y desde agosto factura Libero. Verificá que figuren anuladas por su NC y sin cobro ni retención.
- Sacá a La Matanza de la lista "Certificados a pedir" en lo que corresponda a estas facturas.

## Al terminar
- `docs/control-paquete-2024-2026.md`: sección "Para confirmar" cerrada punto por punto, la lista de los 8 recibos del punto 5 y la tabla de retenciones 2026 actualizada (planilla contra ContaFlow por cuenta).
- `f-control.mjs`: los saldos de control tienen que seguir coincidiendo, salvo los $ 1.000 de Hitcowork, explicados.
- Controles de cuadre, checklist y estado actual actualizados.
- git push.
