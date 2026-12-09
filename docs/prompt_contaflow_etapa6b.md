# Prompt para Claude Code — ContaFlow etapa 6b (correcciones + pendientes de la reunión del 13/11)

Seguimos con ContaFlow. Reglas de siempre:
- Cero datos inventados.
- Backup de `contaflow.db` antes de tocar la base.
- Un punto por vez. Al terminar cada uno: `npx tsc --noEmit` sin errores, la pantalla Controles de cuadre sin nada nuevo en rojo, commit con un mensaje claro y `git push`. Mostrame qué cambió y cómo probarlo, y frená hasta que te diga "seguí".
- Usá siempre los estados de `src/lib/estados.ts`. Nunca escribas un estado a mano.

## 0. Configuración de retenciones (urgente, antes que todo)
Fuente: respuestas de la contadora en `docs/referencia/Respuestas contadora 22-11.docx`. La empresa es agente de retención **solo de Ganancias (RG 830)**. **No es agente de IIBB.**

La tabla `retenciones_config` tiene valores de ejemplo que no son reales:
- Ganancias 6% régimen 067, 3% régimen 217 y 3% régimen 001.
- IIBB AGIP 2,5% e IIBB ARBA 1,5%, los dos activos.

Hoy el alta de OP calcula retenciones con esos valores.

1. Desactivar las dos de IIBB.
2. Reemplazar las de Ganancias por el régimen **94, Locaciones de obra y/o servicios**:
   - 2% sobre el importe neto sin IVA;
   - mínimo no imponible de $67.170, acumulado por proveedor y por mes;
   - retención = 2% × (pagos netos del mes al proveedor − $67.170) − retenciones ya hechas en el mes.

   Está verificado con los certificados de Tango. OP 0000100000638, Casa Ignacio: (230.200 − 67.170) × 2% = 3.260,60. OP 0000100000011, Pilo: (4.637.190,08 − 67.170) × 2% = 91.400,40.
3. Recalcular con esa regla los 28 certificados de Tango (`facturas-pdf/ops-tango/*_G*.pdf`, leídos en `retenciones_aplicadas`) y mostrarme cuáles coinciden y cuáles no, con la diferencia.
4. Lo que no está verificado queda **sin cargar** y listado en `docs/decisiones-pendientes.md` para la contadora:
   - otros regímenes (compras, honorarios);
   - alícuota para no inscriptos;
   - monotributistas.
5. **Exclusiones:** la contadora dice que las presenta el proveedor. Agregar en el proveedor "certificado de exclusión de Ganancias" con % de exclusión, vigencia desde y hasta, y PDF adjunto. Si está vigente, la retención se reduce o no se hace, y en la OP figura "Excluido según certificado N° …".
6. Revisar si alguna OP nueva de ContaFlow (no de Tango ni de 2025) ya se calculó con la configuración vieja, y listarla.

## 1. Corrección urgente: estado "pagado"
`/api/lotes-pagos/[id]` (al ejecutar) y `/api/rendiciones/generar-op` crean OPs con estado `'pagado'`. El estado correcto es `'pagada'`.
- Esto rompe el acumulado de retenciones: `calcular-retenciones` solo suma las OPs `emitida` o `pagada`.
- Corregí el código para que use `estados.ts`. Pasá a `'pagada'` las OPs que hayan quedado con `'pagado'`.
- Buscá en todo `src/` cualquier otro estado escrito a mano y reemplazalo por la constante.

## 2. Lote de pagos (corrección del punto 9)
1. **Candidatos:** además de las facturas de proveedores, traer las DDJJ de impuestos pendientes (`declaraciones_juradas` sin pagar), los servicios recurrentes y los sueldos con vencimiento hasta la fecha de pago, agrupados por tipo. Excluir lo que ya está en otro lote vigente y las facturas anuladas o NC.
2. **Al ejecutar el lote:** una OP por proveedor, no por factura.
   - Sus facturas van en `ordenes_pago_items` y se carga `proveedor_id` y `cuenta_bancaria_id`.
   - Las retenciones se calculan igual que en el alta manual (`calcular-retenciones`) y se guardan en `retenciones_aplicadas`.
3. **La factura:** queda pagada con la fecha del lote y marcada "pendiente de conciliar" hasta que aparezca el movimiento en el extracto. Al conciliar se quita la marca.
4. **Vista de un lote ejecutado:** columnas Proveedor · Nº factura · Descripción · Monto que salió por banco · Nº de OP (con el link al PDF).
5. Si la OP 2026-0001 (borrador, $380.000, del 19/11) es de prueba, borrala.
6. Probá un lote completo con datos de prueba y borralo después.

## 3. Fondo fijo (Bloque B punto 12, no se hizo)
Rediseño completo:
- Arriba, el efectivo disponible por moneda (ARS y USD), sin división por proyecto.
- Debajo, ingresos y egresos de la caja con fecha, concepto, importe y saldo, filtrables por moneda y mes.
- Las 4 cajas actuales se suman por moneda y el detalle de cada una queda accesible.
- Saldos que tienen que dar: Time Out Pesos $136.250, Time Out USD 19, Glup! USD 0, Control Mari $425.000. Total ARS $561.250, total USD 19.
- Las OPE de rendiciones pagadas en efectivo tienen que aparecer como egreso de caja.

## 4. PDF de la OP: datos impositivos del proveedor
El diseño propio queda como está. Agregar un recuadro **"Datos impositivos del proveedor"** con:
- condición frente al IVA;
- condición frente a Ganancias;
- Ingresos Brutos (número y jurisdicción o Convenio Multilateral);
- régimen de retención aplicado en esta OP (código y descripción) o "No corresponde retención".

Si un dato no está cargado, va "Sin datos" y no se inventa. La condición de IVA hoy está deducida del tipo de factura: mostrarla con la aclaración "(según comprobantes, a confirmar)".

Agregar los campos que falten en `proveedores`: `condicion_ganancias`, `nro_iibb`, `jurisdiccion_iibb`, `exento_ganancias`, `exento_iibb`. También se muestran y editan en la ficha del proveedor (ver punto 6).

## 5. Bloque B que falta
- Punto 6: Dashboard bancos (reemplaza "Saldos bancarios") con datos de la cuenta y botón "Descargar datos bancarios (PDF)" con el diseño propio.
- Punto 7: `docs/conexion-banco.md` con las opciones para conectar Credicoop.
- Punto 8: asientos al conciliar, con reglas editables, en estado "borrador a validar con la contadora".
- Punto 10: tarjeta corporativa estilo Clara.

## 6. Bloque C que falta
- Punto 13: maestro de proveedores con columnas CÓDIGO · RAZÓN SOCIAL · CUIT · SERVICIO · CBU · ESTADO, y desplegable con mail, carpeta de Drive, teléfono y los datos impositivos del punto 4.
- Punto 14: retención sugerida por padrón de ARCA. Las reglas que mande la contadora se cargan en la tabla de reglas.
- Punto 15: imputación de NC nuevas a su factura.

## 7. Bloque D: impuestos
Calendario de vencimientos y liquidación automática (borrador), como dice `docs/prompt_contaflow_etapa6.md`.

## 8. Lo que pidió la contadora (Soledad)
Fuente: `docs/referencia/Respuestas contadora 22-11.docx`, en azul sus respuestas.

1. **Excel quincenal de retenciones para SICORE.** Desde Impuestos, botón "Exportar retenciones" por quincena o mes, con una fila por retención:
   - fecha de la factura, importe neto, importe bruto;
   - tipo de servicio (régimen) y monto de la retención;
   - fecha de pago, proveedor, CUIT, N° de certificado y N° de OP.
2. **TXT de importación SICORE.** La contadora dice que le sirve (no el de IVA ni el de Seguridad Social). Usar el diseño de registro oficial de SICORE de ARCA y no inventar el formato. Si no tenés el diseño exacto, dejá la exportación preparada y anotá en decisiones pendientes que hay que pedirle a Sole el último TXT de ejemplo. Validar contra las DDJJ SICORE de 2025 cargadas.
3. **Reporte mensual ARCA contra contabilidad.** Ella presenta IVA e IIBB desde lo precargado en ARCA y elimina lo que nosotros no registramos.
   - Un reporte por mes, exportable a Excel, con los comprobantes de ARCA que no están en ContaFlow (para que no los compute o los rechace) y los de ContaFlow que no están en ARCA.
   - En facturas recibidas, agregar el estado **"rechazada"** (no corresponde a la empresa) para que salga en ese reporte.
   - Meta: ARCA y la contabilidad coinciden al 100%. Sumarlo a Controles de cuadre.
4. **Asientos por cada movimiento, no resumen mensual.** Pide el mayor detalle. Un asiento por:
   - factura de proveedor y factura de venta;
   - OP (con su retención) y cobro/recibo;
   - movimiento de banco conciliado.

   Cada asiento queda vinculado a su comprobante y registra quién lo generó. Esto completa el Bloque B punto 8.
5. **Asientos mensuales de impuestos que manda la contadora** (IVA, IIBB, SICORE, sueldos, moratorias): pantalla para cargarlos o importarlos desde Excel, en estado "borrador" hasta confirmarlos.
6. **Período contable:** las compras se imputan al período en que se contabilizan, no por fecha de emisión (una factura de octubre cargada en noviembre computa en noviembre). Agregar `periodo_contable` (AAAA-MM) en facturas recibidas y emitidas.
   - Se completa con el mes de carga y se puede editar.
   - Para 2025, completar con el mes de `fecha_emision` y anotarlo como supuesto.
   - El libro IVA y las liquidaciones usan `periodo_contable`.
7. **Reportes para libros societarios:** Libro Diario, Libro IVA Ventas y Libro IVA Compras, imprimibles en PDF con el diseño propio y en Excel.
8. **Reportes para el balance:** Mayores por cuenta y Sumas y saldos, por rango de fechas, en PDF y Excel.
9. **IIBB: Convenio Multilateral, CABA y Buenos Aires.** IT Click está en sus primeros 6 meses de CM y se asigna en forma directa por jurisdicción (art. 14), no por coeficientes.
   - Agregar `jurisdiccion` (CABA / Buenos Aires) en cada factura emitida y en cada gasto.
   - Por defecto, la que tenga el cliente o proveedor, editable.
   - La liquidación de IIBB del Bloque D sale por jurisdicción con eso.
   - Las DDJJ de IIBB 2025 cargadas son de contribuyente local (SICOL, CABA): anotar desde qué mes rige CM como dato a confirmar.
10. **Actividad:** solo se presta 591110, Producción de filmes y videocintas. Alícuota única de la DDJJ: 3% en CABA. La de Buenos Aires queda a confirmar, no inventarla.
11. **Retenciones y percepciones sufridas** (IVA, IIBB, Ganancias). Ella las baja de ARCA (Mis Retenciones), AGIP y ARBA.
    - Módulo "Retenciones sufridas" con importación de esos archivos (CSV/Excel) y control de que cada una tenga su respaldo: certificado, factura o extracto.
    - Las percepciones y SIRCREB del extracto ya cargadas cuentan como respaldo.
12. **Usuario para la contadora:** rol "contadora", solo lectura, con todas las exportaciones habilitadas.
13. **Calendario de entregas a la contadora** (con alertas en el dashboard):
    - compras y ventas: todos los meses;
    - retenciones SICORE: cada quincena;
    - revisión general (respaldos de retenciones sufridas, saldos): cada 4 a 6 meses.
14. **Respaldo digital:** backup automático diario de la base y de las carpetas `facturas-pdf/` y `datos/` a un lugar fuera de la PC (Drive de la empresa, cuenta dueña info@itclickmedia.com). Explicar cómo restaurarlo. Ella acepta respaldo digital mientras no haya riesgo de perder la documentación.

## Al terminar
Actualizá `docs/estado-actual.md` y `docs/decisiones-pendientes.md`. Hacé commit y push.
