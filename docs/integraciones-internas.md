# ContaFlow — Integraciones internas («todo conectado»)

Pedido de Ro del 22/12/2026 (`docs/prompt_contaflow_integracion.md`). Regla general: **ContaFlow es un solo sistema**. Lo que se carga una vez impacta solo en cuenta corriente, asientos, lotes, OP, Cash Flow, comisiones, impuestos y dashboard, sin cargarlo dos veces y sin depender de ningún Excel.

Convenciones de este documento: ✅ ya estaba · 🔧 corregido en este trabajo · ⬜ falta, con el motivo (decisión o dato que tiene que dar Ro).

Respaldo antes de tocar: `backups/contaflow-pre-integracion-2026-12-22-18-12.db` (y `…-pre-pruebas-punto2-…-18-31.db` antes de las pruebas con datos). Las pruebas con datos de prueba se hicieron sobre la base real y **se deshicieron restaurando ese respaldo** (la base quedó como antes: mismos 139 lotes, 1 recibo anulado, 1.134 OP; `integrity_check` ok). Los usuarios de prueba se borraron.

---

## 1. Cash Flow conectado al sistema (punto 1)

Pantalla `/cashflow`: **una sola pantalla, con el diseño de Mari** (`docs/referencia/cashflow-diseno-mari.jpg`), sin selector de fuente. Cada año se muestra con el Excel cargado si existe y, si no, con los datos del sistema (`cashflow_planes` puede estar vacía). Ver la sección «Cash Flow con el diseño de Mari (22/12)» más abajo.

Código: `src/lib/cashflow-sistema.ts` (cálculo), `src/lib/cashflow-diseno.ts` (lo arma con la estructura de la plantilla de Mari), `src/app/api/cashflow/proyeccion/route.ts` (devuelve Excel o sistema por año), `src/app/api/cashflow/sistema/route.ts` (detalle de comprobantes), `src/components/ProyeccionExcel.tsx` (pantalla).

### Real: lo que entró y salió, por rubro
| Rubro | De dónde sale |
|---|---|
| Cobranzas de clientes (por cliente) | Créditos del extracto vinculados a una factura emitida; recibos y facturas cobradas sin extracto cargado |
| Otros créditos del extracto | Créditos del extracto que no son cobro de una factura |
| Pagos a proveedores (por proveedor) | Débitos del extracto vinculados a una OP; OP pagadas de períodos sin extracto |
| Comisiones a comerciales | OP cuyo proveedor es un comercial (la comisión se paga por OP: no se cuenta dos veces) |
| Impuestos y DDJJ / Planes de pago | DDJJ pagadas vinculadas al débito del extracto; por fecha de pago si no hay extracto |
| Gastos e impuestos bancarios | Débitos clasificados como comisiones, impuesto a los débitos y créditos, SIRCREB |
| Pagos en efectivo (cajas), Ingresos de efectivo, Retiros y préstamos de caja | Movimientos de `fondo_fijo_movimientos`; la reposición entre cajas es transferencia interna |
| Otros débitos del extracto | Débitos del extracto todavía sin clasificar (se ven como tales: no se inventa rubro) |

**Sin duplicar.** Una OP o un cobro conciliado con una línea del extracto se cuenta una sola vez, con la fecha del banco. Si todavía no hay extracto que cubra la fecha (ej. diciembre), se cuenta por fecha de pago o cobro y queda marcado **«Sin conciliar»**.

### Proyección automática del sistema, mes a mes
Facturas emitidas pendientes (por vencimiento o, si no tiene, emisión + plazo del acuerdo comercial o del cliente) · facturas recibidas pendientes por vencimiento, y lotes aprobados por su fecha de pago · vencimientos fiscales y cuotas de planes de pago · servicios recurrentes · acuerdos comerciales recurrentes · comisiones a pagar. Lo vencido y no cobrado/pagado se arrastra al mes actual. Los acuerdos solo se proyectan si el cliente sigue facturando (última factura en los últimos 92 días): no se inventan ingresos de acuerdos que ya terminaron. El IVA de los acuerdos «+IVA» sale de la proporción de la última factura del cliente (no hay alícuotas en el código).

### Saldos, detalle y diferencias
- **Saldo inicial** = saldo real de bancos + cajas a la fecha «Desde» (último saldo de extracto + saldo de cajas). Saldo al cierre encadenado mes a mes: real en meses cerrados, proyección en los futuros.
- **Clic en cualquier importe** abre la lista de comprobantes (OP, cobro, factura, línea de extracto) con su estado.
- **Real − proyectado** por mes y rubro (en meses cerrados «proyectado» es lo que vencía ese mes).
- Selector Flujo / Real / Proyectado / Diferencia; descarga XLSX; modo claro y oscuro.

### Prueba contra los extractos 2026 (con datos reales, sin Excel cargado)
Para cada mes de enero a diciembre 2026: *real por rubro − sin conciliar − movimiento neto de extractos + cajas* = **0** (cuadra al peso). Esto corre como control permanente (ver §4).

**Diferencia explicada — hueco entre extractos.** El extracto 4 (01/01–30/06/2026) termina en **$ 84.949.435,82** y el extracto 5 (01/07–30/11/2026) empieza en **$ 38.879.592,13**: faltan **$ 46.069.843,69** de movimientos entre ambos (dato de la carga, no un error del Cash Flow). En la pantalla aparece como fila «Ajuste por extractos faltantes» en julio y el saldo se reanuda con el real del banco. Hay que conseguir el movimiento del 30/06 al 01/07 o confirmar el saldo inicial de julio.

**Diciembre (mes actual).** Las OP pagadas del 1 al 4 de diciembre todavía no están en un extracto: figuran «Sin conciliar» (−$ 52,8 M) y se reemplazan por la fecha del banco cuando se cargue el extracto de diciembre.

---

## 2. Matriz de integración (punto 2)

| # | Evento | Qué tiene que pasar | Estado |
|---|---|---|---|
| a | **Factura recibida cargada** | Asiento de compra | ✅ `asientoCompra` desde alta manual, bandeja, importación e ingesta. ⬜ **102 facturas (12+ proveedores: Fritzler, Tapia, Cetani, Hitcowork, Ganin…) no tienen asiento porque el proveedor no tiene cuenta contable**: hay que asignársela (no se inventa). Controles 13 y 14 |
| | | Cuenta corriente / aging proveedor | ✅ `lib/cuenta-corriente.ts` lee las facturas y OP |
| | | Libro IVA Compras y liquidación IVA/IIBB | ✅ `lib/libro-iva.ts` y `liquidacion-impuestos` leen `facturas_recibidas` |
| | | Candidatos del lote, vencimientos | ✅ pendientes de pago con vencimiento |
| | | Cash Flow proyectado y dashboard | 🔧 Cash Flow: proyección del sistema (nuevo). ✅ dashboard lee las tablas del sistema |
| b | **NC / ND (también internas)** | Saldo de la factura y cuenta corriente | ✅ `credito_interno`, `nc_imputa_id`, `lib/notas-internas.ts` |
| | | Asiento | ✅ `asientoCompra` (IVA negativo) y `asientoNotaInterna` |
| | | Libro IVA | ✅ con signo |
| | | Lote (resta) | ✅ `validarNetosPorProveedor`: una NC no queda sola ni deja el pago en cero |
| | | Cash Flow | 🔧 la proyección resta el crédito interno y las NC aplicadas |
| c | **Pagar un lote** | Una OP por proveedor, con facturas, retención y asiento | ✅ `PUT /api/lotes-pagos/[id]` ya las generaba |
| | | **Certificado de retención** | 🔧 faltaba: el lote creaba la retención sin numerar el certificado. Ahora `ejecutarLote` (nuevo `lib/lotes-ejecucion.ts`) lo numera (probado: GAN-2026-0000xx) |
| | | Factura pagada con fecha, baja de cuenta corriente, pendiente de conciliar | ✅ + 🔧 la OP conciliada con el extracto deja de estar pendiente (y vuelve a estarlo si se desconcilia) |
| | | Entra en CF real, SICORE y DDJJ retenciones | ✅ las OP del lote son `ordenes_pago` normales |
| | | **No existe camino para marcar «ejecutado» sin generar las OP** | 🔧 faltaba: el servidor aceptaba cualquier cambio de estado (p. ej. borrador → ejecutado o reabrir uno ejecutado). Ahora solo avanza borrador → pendiente → aprobado → ejecutado (rechazar: borrador/pendiente), `ejecutarLote` es el único camino, y no se puede borrar un lote con OP. Probado: 409 en los tres casos |
| | | Anular una OP de un lote | 🔧 el lote vuelve a «aprobado» y la OP anulada se libera, así se ejecuta solo lo pendiente sin duplicar (probado con 2 proveedores) |
| | | Comprobante adjunto | ⬜ el lote no sube un comprobante bancario (se adjunta por OP desde «Pagar»). El legajo PDF y el archivo para banco salen del lote. Decisión de Ro si quiere adjuntar el comprobante del banco al lote |
| | | Lotes históricos | ⬜ 138 lotes «ejecutados» vienen de la planilla (Etapa 9): 56 facturas de 32 lotes figuran pagadas **sin OP** (importe ≈ $ 92,7 M, sobre todo abril 2026) y 616 pagos varios (sueldos, VEP, honorarios) no tienen factura. No se inventan OP: Ro decide si se generan. Control 14 |
| d | **Conciliar línea de extracto con OP o cobro** | OP/recibo conciliados, factura «pagada/cobrada conciliada», CF real con fecha del banco | ✅ `referencia_tipo/id` + `linea_extracto_id`; el CF toma la fecha del banco |
| | | Crédito que coincide con una factura emitida sin recibo | 🔧 nuevo: el panel **«El sistema propone»** (extracto) ofrece **generar el recibo** (con confirmación): crea el recibo, la factura queda cobrada con fecha, asiento de cobro y la línea conciliada. Probado en pantalla |
| | | Débito que coincide con un lote aprobado | 🔧 nuevo: propone **ejecutar el lote** (coincide por total o por lo que se paga a un proveedor, ±10 días); al confirmar genera las OP y las concilia con los débitos del extracto. Probado |
| e | **Emitir factura de venta** | Asiento de venta | ✅ `asientoVenta` |
| | | Libro IVA Ventas, créditos y cobranzas, aging cliente | ✅ leen `facturas_emitidas` |
| | | IIBB por jurisdicción | ✅ la liquidación de IIBB (Convenio Multilateral) sale del Libro IVA de ventas, con las alícuotas de la tabla de parámetros (la de Buenos Aires está vacía hasta que Ro la cargue: no se inventa) |
| | | CF proyectado | 🔧 nuevo (vencimiento o emisión + plazo del acuerdo/cliente) |
| | | Comisiones (pendientes hasta el cobro) | ✅ `comisionPorCobrado` se calcula en vivo desde lo cobrado |
| f | **Registrar cobro / recibo** | Factura cobrada, CC cliente, asiento, dashboard | ✅ |
| | | **Fecha de cobro y comisión 4 % sola** | 🔧 faltaba: el recibo solo ponía `estado='cobrada'`; la comisión toma `estado_cobro='Cobrado'` y `fecha_cobro`, así que **no se calculaba**. Ahora `lib/cobros.ts` (`registrarRecibo`) los completa. Probado: factura 358 Time Out ($ 3.367.430) → comisión de diciembre pasó de $ 87.760 a $ 199.080 y volvió a $ 87.760 al anular |
| | | CF real | ✅ por la línea del extracto, o por fecha de cobro «sin conciliar» |
| | | Anular el recibo | 🔧 ahora deshace todo: factura a pendiente (con `estado_cobro` y `fecha_cobro` limpios), línea del extracto liberada y asiento reversado |
| g | **Rendición o pago en efectivo** | OPE/OP, egreso de caja, asiento a fondo fijo | ✅ `asientoRendicion`, `movimientoCaja` |
| | | CF real | ✅ rubro «Pagos en efectivo (cajas)» desde los movimientos de caja |
| h | **Gasto de tarjeta corporativa** | Al matchear factura: asiento y CF real con la fecha de débito del resumen | ⬜ las tablas de tarjetas están vacías (no hay resúmenes cargados), así que no se pudo probar con datos reales. El flujo de matcheo existe (`/api/tarjetas/gastos`); el CF del sistema todavía no lo cuenta aparte porque el débito del resumen entra por el extracto. A revisar cuando haya un resumen real |
| i | **Pagar DDJJ o cuota de plan** | Vencimiento «pagado» | 🔧 al marcar la DDJJ pagada se pasa a «pagado» el único vencimiento pendiente con ese importe y fecha cercana (si hay duda, no toca nada) |
| | | Conciliación con el débito del extracto | 🔧 se vincula sola con el único débito del extracto de ese importe (±7 días); si hay más de uno avisa |
| | | CF real | ✅ rubro Impuestos / Planes, con la fecha del banco |
| | | Asiento del pago | ⬜ nace al conciliar la línea del extracto con su cuenta contable (impuestos a pagar): no se genera solo porque requiere elegir la cuenta |
| j | **Anular / editar comprobante** | Reverso en asiento, CC, lote, CF, comisiones, Libro IVA | ✅ facturas (`facturas-cambios.ts`), OP (`anularOP`), recibos y asientos se reversan, nunca se borran. 🔧 recibos (CF, comisión, extracto) y OP de lote (lote) |
| k | **Dashboard, P&L, Presupuesto, Controles de cuadre** | Siempre de datos del sistema | ✅ no leen `cashflow_planes` ni ninguna planilla (solo las rutas del Cash Flow en modo «Excel» la usan): salen de facturas, extractos, asientos y vencimientos |

### Otros hallazgos del recorrido
- **Numeración de certificados de retención.** Los 99 certificados de 2026 cargados desde la planilla usan la serie de Tango (`00001-2026-000001…141`). Los que genera ContaFlow usan `GAN-2026-000001…`. Son series distintas (no se pisan). ⬜ Ro decide si ContaFlow debe continuar la serie `00001-2026-` (el siguiente sería el 142).
- **Saldo 11301 vs. pendiente de cobro:** diferencia de $ 46.400,06 (preexistente).
- La factura emitida 00000152 (Time Out, agosto 2026) figura cobrada **sin fecha de cobro** y sin línea de extracto: ⬜ hace falta la fecha para que entre al Cash Flow real (no genera comisión: es anterior a 11/2026).

---

## 3. Controles nuevos (punto 3)

En «Controles de cuadre» (`/api/controles`) y en `node scripts/run-controles.mjs`:

| Control | Resultado | Explicación |
|---|---|---|
| Lotes pagados o ejecutados con todas sus OP | 🔴 | 56 facturas de 32 lotes de la planilla histórica pagadas sin OP, más 616 pagos varios sin factura. Es el ⬜ del evento (c) |
| Recibos de cobro con asiento y con comisión calculada | ✅ | Ningún recibo vigente sin asiento ni sin fecha de cobro |
| Cash Flow real del mes = movimiento neto de bancos + cajas | ✅ | Los 12 meses de 2026 cuadran al peso |
| Comprobantes que impactaron en todos los módulos | 🔴 | 1 factura cobrada sin fecha ni asiento de cobro (la 00000152, arriba). Cuenta también facturas pagadas sin fecha, OP sin asiento y retenciones sin certificado: hoy todas en 0 |

## 4. Controles de cuadre al 22/12/2026

Antes: 7 ✅ / 10 🔴. Ahora: **9 ✅ / 12 🔴** (dos controles nuevos en verde, dos en rojo con explicación; ninguno de los 10 anteriores empeoró). Los rojos anteriores siguen igual: 55 OP pagadas sin conciliar (diciembre, sin extracto), 91 facturas «pagadas» sin OP (planilla), 200 diferencias con ARCA, 7 retenciones de diciembre sin DDJJ SICORE, 102 facturas recibidas sin asiento (proveedor sin cuenta), 38 facturas vencidas pendientes, líneas en cuentas por defecto, saldo 21101 (a causa de las 102 sin asiento) y saldo 11301 ($ 46.400).

## 5. Pruebas hechas en pantalla / con la aplicación corriendo (datos reales)
- Cash Flow 2026 sin Excel: tabla, clic en importes (detalle de 11 cobros de enero), filtros, XLSX, modo claro y oscuro.
- Recibo de la factura 00000358 (HAVAS, $ 3.367.430): cobrada con fecha, asiento, comisión recalculada; anulación deshace todo.
- Panel «El sistema propone»: crédito de prueba igual al de la factura → confirmación en pantalla → recibo generado y línea conciliada (claro y oscuro).
- Lote aprobado de prueba + débito igual → propuesta → ejecutar → OP, retención con certificado, asiento, factura pagada y línea conciliada; lote de 2 proveedores con retención; anular una OP devuelve el lote a aprobado; reejecutar solo genera la OP faltante; 409 al saltar estados y al borrar un lote con OP.
- Todo lo de prueba se deshizo restaurando el respaldo; los datos reales no cambiaron.


## Cash Flow con el diseño de Mari (22/12/2026, `docs/prompt_contaflow_cashflow-diseno.md`)

Mari avisó que el Cash Flow no era igual a su diseño: el cambio de «Cash Flow conectado al sistema» había agregado un componente propio y un selector «Proyección» con *Sistema* por defecto. Se unificó:

- **Una sola pantalla**: la de Mari (`ProyeccionExcel`: barra de filtros, título «Cash Flow: Proyección Vs. Real», gráfico, tabla con las clases `.plan-*` y exportación XLS/XLSX). Se sacó el selector y se eliminó `CashFlowSistema.tsx`. El botón dice «Cargar Excel».
- **Con Excel cargado** para ese año: se ve el Excel como proyección, tal como lo diseñó ella, más «Ver real bancario por separado» (la comparación contra lo real, que ahora usa el real del sistema).
- **Sin Excel**: `reportesDelSistema` arma el mismo formato (Saldo inicial / Ingresos / Egresos / Flujo neto / Saldo al cierre + «Detalle de rubros»):
  - INGRESOS → *Cobranzas por Ventas* → por medio (Caja o banco: el del extracto; sin extracto, el banco donde ese cliente ya cobró, o la única cuenta) → *Cliente - X*. Otros ingresos (otros créditos del extracto, efectivo en cajas, NC recibidas) en un grupo aparte.
  - EGRESOS → *Egresos Operativos* (proveedores, comisiones, sueldos, impuestos y DDJJ, pagos en efectivo, servicios, otros débitos del extracto) y *Egresos Financieros* (gastos e impuestos bancarios, planes de pago, retiros y préstamos de caja).
  - Meses cerrados = real; mes actual = real + pendiente; meses que vienen = proyección. Se muestran meses completos, como la plantilla. El saldo se encadena desde el último dato real, así que un año futuro arranca con el cierre de diciembre.
  - Las filas en cero no se muestran. Los grupos arrancan cerrados, salvo el primero de ingresos (como en la captura).
  - Si faltan extractos entre dos meses aparece una fila «Ajuste por extractos faltantes» (hoy: julio 2026, $ 46.069.843,69) y avisos debajo del título; en el caso normal no hay ninguna fila ni texto extra.
- **Clic en un importe** (filas de detalle): abre los comprobantes que lo forman (`/api/cashflow/sistema?detalle=1&mes&ref=…`), sin cambiar el aspecto de la tabla (solo subrayado punteado al pasar el mouse).
- **Límites conocidos**: los proveedores no tienen rubro cargado (`categoria` vacía en 176 de 177), por eso los egresos se detallan por rubro del sistema y no por rubro de proveedor; el efectivo de las cajas no se puede atribuir a un cliente, así que «Caja» no aparece dentro de Cobranzas por Ventas (queda en «Otros ingresos»).
- **Verificación**: 2027 y 2026 comparados lado a lado con la captura en modo claro (filtros, título, gráfico, tabla, desplegables, exportación); con un Excel de prueba armado con la plantilla se ve igual a la captura (mismos importes y desplegables); XLS y XLSX descargados y reabiertos con los mismos datos. Excel de prueba borrado restaurando el respaldo `pre-cashflow-diseno`.
