> **REEMPLAZADO por `docs/prompt_contaflow_etapa10.md` (23/12/2026).** No ejecutar este archivo: los puntos 1 a 4 están incluidos allá y el 5 se resuelve con el paquete 2024-2026.

# Prompt para Claude Code — Asientos en conciliados, firma, PDFs prolijos, recibos y pendientes reales (pedido de Ro, 23/12/2026)

Reglas de siempre:
- backup antes de tocar la base;
- cero datos inventados;
- todo con asiento y con reverso;
- probar en pantalla con datos reales, **abriendo cada PDF y mirándolo**;
- commit + push por punto.

## 1. Ver asiento en todo lo conciliado
En Extractos → pestaña Conciliados, las líneas de comisiones e impuestos muestran el botón **"Asiento"**, pero las conciliadas con una **Orden de pago** (o con un cobro o recibo) solo muestran "Orden de pago #877".

Toda línea conciliada tiene que tener el botón "Asiento":
- si está vinculada a una OP, el asiento de pago de esa OP (Debe 21101 / Haber banco y retenciones);
- si está vinculada a un cobro, el asiento de cobro;
- si es por regla, el asiento de la regla.

El link a la OP o al recibo se mantiene al lado.

Si alguna línea conciliada no tiene asiento, generalo (en borrador) o informala en Controles de cuadre.

## 2. Firma de Lucas Jinkis en las OP y en los recibos
- La imagen está en `datos/firmas/firma-lucas-jinkis.png` (PNG con fondo transparente, 199×129). `datos/` no se sube a GitHub, así que la firma **no tiene que quedar en el repositorio**.
- Cargala desde ese archivo al generar el PDF. Si no existe, el PDF sale con la línea de firma vacía, sin error.
- Ubicala sobre la línea "Lucas Jinkis / Presidente / Por IT CLICK VIDEO SA" del **PDF de la OP** y del **PDF del recibo de cobro**, centrada sobre la línea, a escala proporcional y sin deformarla.
- En el comprobante de retención se mantiene el texto como está (no se pidió la firma ahí). Dejá una opción en `parametros` para activarla si después se quiere.

## 3. PDFs prolijos (OP, comprobante de retención y recibo)
En los tres PDFs (`src/lib/pdf/`) los títulos de sección están desfasados de su banda gris. Por ejemplo, en el comprobante de retención:
- "AGENTE DE RETENCIÓN", "SUJETO RETENIDO" y "DATOS DE LA RETENCIÓN" quedan pegados arriba de la banda;
- "Razón Social" y los demás datos se superponen con ella;
- en el encabezado, la etiqueta verde "ORIGINAL" tapa el título "COMPROBANTE DE RETENCIÓN".

Arreglalo así:
- cada título de sección queda **centrado verticalmente dentro de su banda**, con un margen fijo antes de los datos;
- las filas de datos van alineadas en columnas (etiqueta / valor) sin pisar las bandas;
- la etiqueta ORIGINAL o DUPLICADO no tapa el título: el título se achica o se baja, y la etiqueta va en su propio lugar;
- la línea separadora queda pareja.

Unificá el diseño de los tres PDFs en `base.ts` con una función común de "sección" para que no vuelva a pasar. Probalo con nombres largos de proveedor o cliente y con importes grandes.

## 4. Recibos de cobro: modelo como el de la OP y carga de los cobros reales
Hoy hay **1 solo recibo**, pero hay **235 facturas emitidas cobradas**.

### Diseño
El PDF del recibo usa el mismo modelo que la OP:
- encabezado azul con los datos de IT CLICK VIDEO SA y "RECIBO DE COBRO" con su número (RC-AAAA-NNNNNN);
- fecha;
- datos del cliente (razón social, CUIT, condición de IVA);
- detalle de las facturas que cancela (tipo, número, fecha, importe);
- medio de cobro (banco y cuenta o efectivo, con la referencia de la transferencia);
- retenciones sufridas, si las hay;
- total cobrado en números y en letras;
- firma de Lucas Jinkis (punto 2).

### Carga de los recibos reales 2025 y 2026
- En los extractos bancarios de cada año, el **Comentario** de cada crédito identifica el cliente y el número de factura (por ejemplo, "Cobranza MINOR HOTELS - FC Nro 244"). Con eso generá un recibo por cada cobro real:
  - cliente;
  - facturas canceladas;
  - **importe que efectivamente entró por banco**;
  - fecha del banco;
  - línea del extracto conciliada;
  - asiento de cobro, sin duplicar el que ya exista.
- Si el importe que entró por banco es menor que la factura, la diferencia queda como **retención sufrida** solo si hay un certificado que la respalde. Si no lo hay, queda como saldo pendiente de la factura y va a la lista a revisar. No se inventa.
- Las cobranzas en efectivo (caja) llevan su recibo con medio "Efectivo", si figuran en la planilla de cajas.
- Las facturas "cobradas" sin crédito en el banco ni movimiento de caja **no** reciben recibo: van a la lista a revisar con su importe.

### Al terminar
Informá en `docs/carga-2026.md`:
- recibos generados por año;
- total cobrado contra el total de créditos de clientes de los extractos;
- la lista a revisar.

## 5. Facturas pendientes de pago: que coincidan con el CxP real
En ContaFlow figuran **53 facturas recibidas pendientes**:
- 31 de 2025, por $ 17,3 M;
- 22 de 2026, por $ 71,2 M.

En el CxP real hay muchas menos.

1. Cruzá cada factura pendiente con:
   - el CxP de 2026 (`C:\Users\rocio\Downloads\AÑO 2026\00. Año 2026\Cuentas por Pagar y Cobrar IC - TO 2026.xlsx`, solapa CxP);
   - el CxP o la planilla de 2025 que se usó en la carga 2025 (ver `docs/carga-datos-2025.md`);
   - los comprobantes de pago (`02. Pago de Proveedores - 2026` y los de 2025);
   - los débitos de los extractos.
2. **Solo se marca pagada** una factura que tenga comprobante de pago o débito bancario identificado. En ese caso se genera su OP con asiento y conciliación. Si el CxP la marca pagada pero no hay comprobante ni débito, no se cambia: va a la lista a revisar con lo que dice el CxP.
3. Las que en el CxP están en "NO PAGAR" quedan con ese estado de pago y fuera de los candidatos del lote.
4. Las NC que ya anularon una factura: la factura queda anulada, no pendiente.
5. Entregá una tabla en `docs/pendientes-vs-cxp.md` con:
   - proveedor;
   - factura;
   - importe;
   - estado en ContaFlow;
   - estado en el CxP;
   - qué se hizo y con qué respaldo.

   El total pendiente de ContaFlow tiene que quedar igual al del CxP, o con cada diferencia explicada.

Nota: si Ro actualizó el CxP en el Drive después de esa copia, usá el archivo más nuevo que ella deje en la misma carpeta.

## Al terminar
- Controles de cuadre corridos.
- Checklist y estado actual actualizados.
- git push.
