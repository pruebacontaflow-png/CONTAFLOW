# Prompt para Claude Code — ContaFlow etapa 8: reunión 18/12/2026

Fuente: Google Doc "REUNION 18.12" (carpeta de reuniones del Drive). Las capturas del doc no se pueden leer desde acá; si hace falta ver una, pedile a Ro que la pegue.

## Forma de trabajo
Es la misma de siempre:
- backup de `contaflow.db` antes de tocar la base;
- estados solo desde `src/lib/estados.ts`;
- cero datos inventados;
- PDFs con el diseño propio;
- interfaz en español y formato argentino;
- **probar cada punto en pantalla con datos reales** y borrar los datos de prueba;
- commit + push por punto;
- actualizar `docs/checklist-20-12.md` (nueva sección "Etapa 8") y `docs/estado-actual.md`.

Si falta una decisión, anotala en `docs/decisiones-pendientes.md` y seguí con el punto siguiente.

## Regla general que pidió la reunión (puntos 4, 5 y 12)
**Todo comprobante genera su asiento contable**, y modificarlo o anularlo lo corrige con un **asiento de reverso**: nunca se borra un asiento sin dejar rastro. Esto aplica a:
- facturas recibidas y emitidas;
- notas de crédito y de débito (también las internas);
- OPs y OPE;
- recibos de cobro;
- rendiciones;
- conciliaciones bancarias.

Desde cada comprobante tiene que haber un botón **"Ver asiento"**. Sumá a Controles de cuadre un control nuevo: "todo comprobante tiene asiento, y todo asiento tiene comprobante vigente o es un reverso".

---

## Bloque 1 — Órdenes de pago y contabilidad (prioridad máxima)
1. **Asiento de la OP como en Tango** (punto 4):
   - Debe 21101 Proveedores por el total de las facturas canceladas;
   - Haber cuenta del banco (o 11xxx Fondo fijo si es efectivo) por el neto pagado;
   - Haber 21410 Ret. Ganancias a depositar (y 21411 IIBB si corresponde) por las retenciones.

   Aplica a OP manual, OP de lote y OPE de rendiciones. Revisá que las OPs ya existentes tengan su asiento.
2. **Editar y anular OP** (punto 5):
   - al editar, se reversa el asiento anterior y se genera uno nuevo;
   - al anular, se reversa el asiento, la OP queda "anulada" y las facturas vuelven a pendiente;
   - si tenía retención, el comprobante de retención también queda anulado.

   Solo admin, o un usuario con permiso nuevo "editar/anular OP". Se pide el motivo y se guarda quién y cuándo.
3. **Buscador de OPs** (punto 6): por número de OP, proveedor, CUIT, rango de fechas, estado y número de factura cancelada.
4. **Efectivo → cuenta Fondo fijo** (punto 13): todo pago o rendición en efectivo imputa a la cuenta contable de fondo fijo del plan de cuentas (buscá la cuenta; si no existe, anotalo y no la inventes) y descuenta de la caja que corresponda por moneda. Esto resuelve la decisión abierta de "las rendiciones en efectivo no descuentan de ninguna caja".

## Bloque 2 — Cuenta corriente de proveedores y aging (puntos 7, 8 y 9)
1. **Listado de acreedores:**
   - no tiene que mostrar las OP como si fueran deuda;
   - hay facturas que figuran pagadas y siguen apareciendo pendientes: corregí el cálculo para que el saldo sea facturas − NC − pagos (OP);
   - revisalo contra los datos reales de 2025 y 2026.
2. **Colores:**
   - en rojo, lo que no está pago, con el botón **"+ Lote"**, que hoy no funciona: tiene que agregar la factura a un lote vigente o crear uno;
   - en verde, lo que está pago, y en lugar de "+ Lote" un botón **"Ver OP"** que abre la OP y su PDF.
3. **En el aging y en el listado de acreedores**, en el detalle de cada factura:
   - un ícono de ojo para ver el PDF de la factura (si no tiene PDF, que lo diga);
   - un botón "Ver asiento".

## Bloque 3 — Facturas recibidas (punto 2)
1. **Nota de crédito interna**, igual que la nota de débito interna que ya existe: motivo, aprobación, imputación a una factura y asiento contable.

## Bloque 4 — Clientes, cobranzas y recibos (puntos 15, 16, 18 y 20)
1. **Créditos y cobranzas** con exactamente el mismo formato que la cuenta corriente de proveedores:
   - listado de deudores, en rojo lo pendiente y en verde lo que está al día;
   - aging;
   - ojo para ver el PDF;
   - "Ver asiento".
2. **Maestro de clientes:** rojo si tiene algo pendiente, verde si está al día.
3. **Recibos:**
   - columnas Nro Recibo · FC cancelada · Fecha · Cliente · Importe · Medio · Facturas;
   - al lado de "Ver recibo" y "Eliminar", un botón **"Ver asiento"**;
   - sacar la flecha que despliega o suprime la info;
   - eliminar un recibo reversa su asiento.
4. **Acuerdos comerciales:**
   - asociar el acuerdo comercial al cliente, como los contratos a los proveedores, para ver las condiciones de cobro desde la ficha del cliente;
   - en el dashboard comercial, en la sección de acuerdos, un botón para **ver el acuerdo** (PDF o detalle).

## Bloque 5 — Maestros (puntos 14, 17 y 21)
1. **Número correlativo:** en proveedores y en clientes, en lugar del código actual, un **número correlativo** (Nº de proveedor / Nº de cliente) que se asigna solo al dar de alta y sigue la numeración existente. Migrá los actuales sin perder el código viejo: guardalo en otro campo.
2. **Alta de proveedor:**
   - traer la información impositiva por CUIT (padrón ARCA, constancia de inscripción). Si no hay certificado de ARCA configurado, dejar el botón "Consultar ARCA" preparado y explicar en `docs/padron-arca.md` qué falta;
   - asignar el Nº de proveedor;
   - poder cargar los datos bancarios (banco, CBU, alias), que hoy no se puede desde el alta.
3. **Legajo del proveedor:** una solapa "Legajo" para subir y ver documentos por proveedor: factura de obra social, constancia de monotributo, celular, acuerdo o contrato, etc. Cada uno con tipo, fecha y vencimiento. Ejemplo pedido: el legajo de Maricel.

## Bloque 6 — Tipo de cambio (punto 13 de la reunión)
1. Por defecto, la cotización del **Banco Nación** del día (compra y venta). Investigá una fuente pública confiable; si no hay, carga manual.
2. Se puede editar a mano, o elegir el **promedio entre compra y venta**.
3. Guardar la fuente y quién la modificó.

## Bloque 7 — Reorganización del menú (puntos 22, 23 y 25)
1. **Inventario:** solo control de stock, depósitos y mercadería.
2. **Tesorería:** pasan acá Inversiones (desde Inventario) y Cash flow (desde Administración).
3. **Administración:** submódulos nuevos **Presupuesto** y **P&L**:
   - P&L mensual y anual desde los asientos, con ingresos y egresos por cuenta y resultado;
   - Presupuesto para cargar lo presupuestado por cuenta y mes y compararlo contra el real.
4. **Facturación:** pasa acá "ARCA — emisión CAE".

Revisá que no quede ningún link roto después de mover las pantallas.

## Bloque 8 — Asistente ContaFlow (puntos 1 y 27)
1. **Error 40x en las consultas** del asistente (`/consultas-ia` y `/api/chat`, que usa `ANTHROPIC_API_KEY`):
   - diagnosticá la causa: clave vacía o inválida, sin saldo, modelo inexistente, etc.;
   - mostrá un mensaje claro en pantalla en lugar del código de error;
   - **no imprimas ni subas la clave** a ningún archivo ni log.

   Si el problema es la clave o el saldo de la API, anotalo para que Ro lo resuelva: la API de Claude se paga aparte del plan de Claude.
2. **Asistente que consulta y modifica:**
   - consultas sobre los datos (por ejemplo "¿cuánto le debemos a X?");
   - pedidos de modificación por texto o audio. Cualquier cambio propuesto se muestra como borrador y **requiere confirmación del usuario** antes de grabarse, con registro de quién lo confirmó.

   Primero hacé las consultas (solo lectura); las modificaciones, después.

## Bloque 9 — Integraciones: investigar y documentar, NO implementar todavía (puntos 3, 24 y 26)
Escribí `docs/integraciones.md` con opciones reales, costos, requisitos, riesgos y un plan sugerido para enero:
1. **WhatsApp:** recibir el comprobante de pago por WhatsApp, descargarlo, machearlo con el lote o la factura y generar la OP automáticamente. Opciones: WhatsApp Business API oficial, proveedores tipo Twilio, o n8n, que Ro ya usa en su PC.
2. **Google Meet → minutas:** tomar la transcripción o el resumen de la reunión y cargarlo en Minutas.
3. **ARCA:** WSFEv1 para emitir con CAE, padrón y Mis Comprobantes.
4. **Bancos:** Credicoop (extractos y pagos masivos), resumiendo lo que ya está en `docs/conexion-banco.md`.
5. **Google:** Drive, que ya está; Calendar y Gmail.

---

## Al terminar
- Actualizá el checklist con una sección "Etapa 8 (reunión 18/12)": cada punto con su estado (✅ probado en pantalla / ⚠️ parcial / ⬜ pendiente) y cómo probarlo.
- Corré los controles de cuadre y explicá cada rojo.
- git push.
