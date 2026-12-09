# Prompt para Claude Code — ContaFlow etapa 7: todo lo pedido, funcionando para el 20/12/2026

## Contexto y plazo
Hoy es 09/12. Para el **20/12** ContaFlow tiene que estar diseñado y funcionando completo, para revisar solo detalles en enero.

Este prompt junta todo lo pedido en las tres reuniones (06/11, 13/11 y 04/12) y en las respuestas de la contadora. Reemplaza a `prompt_contaflow_etapa6.md` y `prompt_contaflow_etapa6b.md`, que quedan solo como referencia: de la 6b ya está hecho el punto 0 (retenciones).

## Forma de trabajo (importante por el plazo)
- **No frenes después de cada punto.** Trabajá de corrido en el orden de abajo.
- Al terminar **cada punto**: `npx tsc --noEmit` sin errores, la pantalla Controles de cuadre sin nada nuevo en rojo, commit con un mensaje claro y `git push`.
- Antes del primer cambio hacé `git push` del commit pendiente (19d2dc1, importador de extractos).
- Frená **solo** si necesitás una decisión que no está acá o un dato que no existe. Si es así, anotalo en `docs/decisiones-pendientes.md`, seguí con el punto siguiente y volvé después.
- **Al final de cada día de trabajo**, actualizá `docs/estado-actual.md` con una tabla "Punto · Estado (hecho / parcial / pendiente) · Cómo probarlo".
- Reglas de siempre:
  - cero datos inventados;
  - backup de `contaflow.db` antes de tocar la base;
  - estados solo desde `src/lib/estados.ts`;
  - interfaz en español, formato argentino ($ 1.234,56; dd/mm/aaaa);
  - PDFs con el diseño propio de `src/lib/pdf/`.
- Probá cada pantalla con los datos reales de 2025 (y de 2026 donde haya), no solo que compile. Si algo no funciona con los datos reales, no está terminado.

---

## PRIORIDAD 1 — Para el 20/12

### 1. Correcciones pendientes (de la etapa 6b)
1. **Estado "pagado":** las OPs de lotes y rendiciones se crean con `'pagado'`. Corregir el código para que use `estados.ts` y pasar a `'pagada'` las OPs mal guardadas. Revisar todo `src/` por estados escritos a mano.
2. **PDF de la OP:** agregar el recuadro "Datos impositivos del proveedor":
   - condición de IVA, con la aclaración "según comprobantes, a confirmar" si está deducida;
   - condición en Ganancias;
   - Ingresos Brutos (número y jurisdicción);
   - régimen de retención aplicado o "No corresponde retención".

   Si falta un dato: "Sin datos". Agregar a `proveedores` los campos que falten.
3. **Fondo fijo**, rediseño completo:
   - efectivo disponible por moneda (ARS y USD), sin división por proyecto;
   - debajo, ingresos y egresos de la caja con saldo, filtrables por moneda y mes;
   - las OPE de rendiciones en efectivo aparecen como egreso;
   - el detalle de cada caja queda accesible.
   - Control: Time Out Pesos $136.250 + Control Mari $425.000 = ARS $561.250; USD 19.

### 2. Lote de pagos completo (reuniones 13/11 y 04/12)
1. **Candidatos al crear el lote:** todo lo vencido o por vencer hasta la fecha de pago, agrupado por tipo:
   - facturas de proveedores;
   - DDJJ de impuestos pendientes;
   - servicios recurrentes;
   - sueldos.

   Excluir lo que ya está en otro lote vigente y las facturas anuladas.
2. **Notas de crédito:** hoy el lote trae las NC como si fueran pagos. Una NC no se paga sola: si está imputada a una factura, las dos se excluyen; si no, resta del total de ese proveedor y se ve como "NC a favor".
3. **Una línea por proveedor:** si a un proveedor se le pagan varias facturas, el lote muestra una sola línea con el total que sale por banco (facturas − NC − retenciones) y el detalle desplegable.
4. **Circuito con aprobación:**
   - la asistente arma el lote (estado "borrador");
   - lo envía a aprobar ("pendiente de aprobación");
   - la jefa del área lo aprueba o lo modifica sacando facturas ("aprobado");
   - al pagarlo queda "ejecutado".

   Cada paso guarda quién y cuándo. Los permisos se configuran en **Usuarios**: un campo "rango" o "permisos" con *armar lotes* y *aprobar lotes*. Admin puede todo.
5. **Al ejecutar:**
   - una OP por proveedor, con sus facturas en `ordenes_pago_items`, `proveedor_id` y `cuenta_bancaria_id`;
   - retenciones calculadas igual que en el alta manual de OP (`calcular-retenciones`, régimen 94);
   - estado `pagada`;
   - factura pagada con la fecha del lote y marcada "pendiente de conciliar" hasta que aparezca el movimiento en el extracto.
6. **Vista de un lote ejecutado:** Proveedor · Nº factura · Descripción · Monto que salió por banco · Nº de OP (link al PDF).
7. **Imprimir el lote (legajo para auditoría):** botón "Imprimir legajo" que genera **un solo PDF** con:
   - la carátula del lote (fecha de pago, quién lo armó y quién lo aprobó, total);
   - el detalle por proveedor;
   - cada OP;
   - cada comprobante de retención;
   - los comprobantes de pago adjuntos.
8. **Archivo para el banco:** botón "Generar archivo para el banco" con los pagos del lote aprobado (CBU, CUIT, importe, referencia).
   - Investigá el formato real de transferencias masivas o pago a proveedores de **Banco Credicoop**.
   - Si no hay documentación pública confiable, generá un Excel/CSV genérico con esas columnas y anotá en `docs/decisiones-pendientes.md` que hay que pedirle al banco el diseño del archivo. No inventes el formato.
   - El objetivo es que al aprobar el lote quede un borrador en el banco y quien paga solo firme.
9. Borrar la OP 2026-0001 (borrador, $380.000, del 19/11) si es de prueba.

### 3. Tesorería: nueva estructura (reunión 04/12)
1. **Menú.** Tesorería tiene un submódulo **Bancos** con:
   - **Cuentas bancarias:** dashboard de bancos con una tarjeta por banco (saldo, último movimiento, movimientos sin conciliar). Al entrar a un banco se ven los datos de la cuenta (banco, titular IT CLICK VIDEO S.A., CUIT 30-71475972-4, tipo y nº de cuenta, CBU, alias) y el botón "Descargar datos bancarios (PDF)". Los datos que falten quedan vacíos y editables, sin inventar el CBU.
   - **Extractos bancarios.**
   - **Saldos bancarios:** pasa a ser parte del dashboard de bancos y se elimina como pantalla aparte.
2. **Extractos:** dentro de cada extracto, filtro por **mes** (un extracto de julio a septiembre se puede ver mes por mes) y por estado de conciliación.
3. **Conciliación con asiento:** al conciliar (automático o manual) se genera el asiento de doble partida y queda vinculado a la línea.
   - Ejemplo: comisión bancaria $100 → Debe 42701 Comisiones Bancarias $100 / Haber 11154 Banco Credicoop $100.
   - La contrapartida sale de la `cuenta_tango` de la línea o de la OP o cobro asociado (pago a proveedor 21101, cobro 11301, impuestos según la cuenta del impuesto).
   - Tabla de reglas editable. Estado "borrador a validar con la contadora".
   - Sin cuenta o con dos cuentas: va a una lista de pendientes.
4. **Conexión con el banco:** escribir `docs/conexion-banco.md` con las opciones reales para Credicoop (API del banco, agregadores, descarga programada del extracto, archivo de pagos masivos), con costo, requisitos y riesgos. No implementar todavía.
5. **Tarjeta corporativa** al estilo Clara:
   - tarjetas por persona con límite y consumo del mes;
   - gastos con comercio, categoría y comprobante;
   - los gastos sin comprobante quedan marcados;
   - al cargar la factura del gasto, se matchea con el consumo (reunión 06/11).
6. **Rendiciones:** revisar que estén agrupadas, con desglose, "Medio de pago", categorías "Viático comida / transporte / celular" y OP u OPE.

### 4. Dashboard (reuniones 13/11 y 04/12)
1. **Cada tarjeta y cada gráfico del dashboard lleva a su origen al hacer clic, con el filtro aplicado.** Ejemplos:
   - el saldo del banco abre el banco con sus movimientos;
   - "Cobros por vencer 7 días" abre las facturas emitidas filtradas;
   - "Egresos por banco" abre el extracto del período.
2. **Aging de cuentas por cobrar** (0-30, 31-60, 61-90, +90) y **facturas vencidas**, si no están (reunión 06/11).
3. **Desde el aging de proveedores, botón "Agregar al lote"** (reunión 06/11). Lo vencido a más de 60 días se marca como prioritario.

### 5. Proveedores
1. **Maestro:**
   - columnas CÓDIGO · RAZÓN SOCIAL · CUIT · SERVICIO · CBU · ESTADO;
   - desplegable con mail, teléfono, dirección, carpeta de Drive, cuenta contable y datos impositivos;
   - certificado de exclusión de Ganancias (% de exclusión, vigencia y PDF).
2. **Retención sugerida al dar de alta**, por padrón de ARCA (constancia de inscripción). Si no hay certificado de ARCA configurado, dejarlo preparado y explicar en `docs/padron-arca.md` qué hace falta. Las reglas quedan en una tabla editable.
3. **Facturas recibidas:**
   - las NC nuevas se imputan a su factura, que queda "Anulada (NC)" con la NC en el detalle;
   - nuevo estado "rechazada" (no corresponde a la empresa);
   - **nota de débito interna** para ajustar diferencias (reunión 06/11), con motivo y aprobación.
4. Revisar que la OP manual (proveedor → facturas pendientes → retenciones → neto → PDF) funcione de punta a punta con un caso de prueba, y borrarlo después.

### 6. Contabilidad e impuestos (contadora)
1. **Asientos por cada movimiento**, como pide la contadora:
   - factura de proveedor y factura de venta;
   - OP con su retención;
   - cobro/recibo;
   - movimiento bancario conciliado.

   Cada uno vinculado a su comprobante y con quién lo generó. Debe = haber siempre (control en Controles de cuadre).
2. **Asientos mensuales de impuestos** que manda la contadora (IVA, IIBB, SICORE, sueldos, moratorias): carga manual o importación desde Excel, en estado borrador.
3. **`periodo_contable`** (AAAA-MM) en facturas recibidas y emitidas: por defecto el mes de carga, editable. Para 2025, el mes de emisión, anotado como supuesto. El libro IVA y las liquidaciones usan este campo.
4. **Reportes:**
   - Libro Diario, Libro IVA Ventas y Libro IVA Compras, imprimibles en PDF y en Excel (libros societarios);
   - Mayores por cuenta y Sumas y saldos, por rango de fechas.
5. **Reporte mensual ARCA contra contabilidad:** comprobantes de ARCA que no están en ContaFlow y al revés, exportable a Excel para la contadora. Sumarlo a Controles de cuadre.
6. **Impuestos:**
   - **Calendario de vencimientos** de IVA, SICORE, IIBB CM, anticipos de Ganancias, Bienes Personales y cargas sociales, para CUIT terminado en 4. Las fechas salen del calendario oficial: si no lo podés descargar, dejá la tabla para importarlo, sin inventar fechas. Con alertas en el dashboard y vinculado a las DDJJ y pagos cargados.
   - **Liquidación borrador:**
     - IVA: débito − crédito − retenciones y percepciones − saldo a favor anterior;
     - SICORE: retenciones de las OPs por quincena y mes;
     - IIBB Convenio Multilateral CABA y Buenos Aires: asignación directa por jurisdicción (art. 14), con el campo `jurisdiccion` en cada factura y gasto; alícuota CABA 3%, Buenos Aires a confirmar.

     Comparar contra las DDJJ 2025 cargadas.
   - **Excel quincenal de retenciones para la contadora:** fecha de factura, neto, bruto, régimen, retención, fecha de pago, proveedor, CUIT, N° de certificado y N° de OP.
   - **TXT SICORE** con el diseño oficial de ARCA. Si no tenés el diseño exacto, dejá la exportación preparada y anotalo como pendiente.
   - **Retenciones y percepciones sufridas:** importación de Mis Retenciones (ARCA), AGIP y ARBA, con control de respaldo.
7. **Usuario "contadora"**, solo lectura con todas las exportaciones.
8. **Backup diario automático** de la base y de las carpetas `facturas-pdf/` y `datos/` fuera de la PC (Drive de la empresa, dueña info@itclickmedia.com), con instrucciones para restaurar.

### 7. Facturación y cobranzas (reunión 06/11)
1. **Recibos de cobro:** al registrar un cobro se genera el recibo en PDF con el diseño propio y su asiento.
2. **Créditos y cobranzas:** seguimiento por cliente. Si un cliente pasó el plazo acordado (`plazo_dias` del acuerdo comercial), se marca "vencido fuera de plazo — avisar a legales".
3. **Tipo de cambio:** el promedio de compra y venta del Banco Nación de la fecha, usado en facturas en USD de proveedores y clientes. Si no se puede consultar automático, carga manual diaria.

---

## PRIORIDAD 2 — Si queda tiempo antes del 20/12, si no en enero
- Minutas: carga del resumen de un Meet y clasificación en comercial, admin o producción.
- Inventario: alta de producto o servicio, categorías y stock, solo si se venden productos.
- RRHH: alta de empleados, haberes y cargas sociales.

## PRIORIDAD 3 — Enero (no hacer ahora, solo dejar documentado)
- Chatbot (app y WhatsApp) para consultas como "¿cuánto le debemos a X?".
- Emisión de factura con CAE directo en ARCA.
- Conexión real con el banco.

---

## Checklist de aceptación para el 20/12
Al terminar, armá `docs/checklist-20-12.md` con cada ítem de abajo, si funciona o no y cómo probarlo:
- [ ] Todo lo del dashboard lleva a su origen.
- [ ] Bancos: tarjeta por banco, datos de la cuenta con su PDF y extracto filtrable por mes.
- [ ] Conciliar una línea genera su asiento.
- [ ] Lote: armar, enviar a aprobar, aprobar sacando una factura, ejecutar, ver OPs, imprimir legajo, generar archivo para el banco.
- [ ] Las NC no aparecen como pago y una línea por proveedor.
- [ ] OP manual con retención régimen 94 y PDF con datos impositivos.
- [ ] Rendición en efectivo → OPE → egreso en fondo fijo.
- [ ] Fondo fijo por moneda con los saldos correctos.
- [ ] Facturas anuladas por NC y estado "rechazada".
- [ ] Maestro de proveedores con las columnas nuevas y exclusiones.
- [ ] Libro Diario, IVA Ventas/Compras, Mayores y Sumas y saldos.
- [ ] Reporte ARCA contra contabilidad y Excel de retenciones para la contadora.
- [ ] Calendario de impuestos y liquidación borrador.
- [ ] Recibos de cobro.
- [ ] Usuario contadora y backup diario.
- [ ] Controles de cuadre en verde, o con cada rojo explicado.
- [ ] Todo subido a GitHub.
