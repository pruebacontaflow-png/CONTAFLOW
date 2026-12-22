# Prompt para Claude Code — Todo conectado: integración entre módulos y Cash Flow real (pedido de Ro, 22/12/2026)

## Principio
ContaFlow es **un solo sistema**: cada operación que se carga una vez impacta sola en todos los módulos que corresponden, como en cualquier ERP. Nunca hay que cargar lo mismo dos veces ni depender de un Excel para que un módulo tenga datos.

Reglas de siempre:
- backup antes de tocar la base;
- cero datos inventados;
- todo con asiento, y reverso si se modifica o anula;
- probar en pantalla con datos reales y borrar los datos de prueba;
- commit + push por punto.

## 0. Ajuste chico en Configuración
En `/configuracion` → Apariencia, las opciones dicen solo **"Claro"**, **"Oscuro"** y **"Automático"**, sin texto debajo. Sacá los `detalle` de cada opción y también la línea "Ahora se ve en modo … porque así está configurado tu equipo".

## 1. Cash Flow conectado al sistema
Hoy la pantalla toma la proyección **solo del Excel** y el real **solo de las líneas del extracto**. Tiene que funcionar **aunque no haya ningún Excel cargado**.

### Real
Es lo que efectivamente entró y salió, tomado de lo cargado en el sistema y agrupado por rubro.

**Ingresos:**
- cobros y recibos de facturas emitidas (por cliente y por banco o caja);
- otros créditos del extracto que no correspondan a un cobro.

**Egresos:**
- OPs pagadas (por proveedor y por cuenta contable o rubro);
- OPE y rendiciones;
- pagos en efectivo del fondo fijo;
- impuestos y DDJJ pagadas, y planes de pago;
- sueldos y comisiones pagadas;
- tarjetas corporativas;
- gastos bancarios del extracto (comisiones, impuesto a los débitos y créditos, SIRCREB).

**Sin duplicar:** si una OP o un cobro está conciliado con una línea del extracto, se cuenta una sola vez, con la fecha del banco. Si todavía no tiene extracto (por ejemplo, diciembre), se cuenta por su fecha de pago o de cobro, marcado como "sin conciliar".

### Proyección automática del sistema
Por mes:
- facturas emitidas pendientes, por fecha de vencimiento o por el plazo del acuerdo comercial del cliente;
- facturas recibidas pendientes, por vencimiento, y lotes aprobados por su fecha de pago;
- vencimientos fiscales y cuotas de planes de pago;
- servicios recurrentes;
- acuerdos comerciales recurrentes;
- comisiones a pagar.

**El Excel de Mari es opcional:** si hay uno cargado, se puede ver la proyección del Excel, la del sistema o las dos. Sumá un selector "Proyección: Sistema / Excel".

### Saldos y detalle
- **Saldo inicial:** el saldo real de bancos más cajas a la fecha "Desde", sacado del sistema.
- **Saldo al cierre:** se encadena mes a mes, con el real en los meses cerrados y la proyección en los futuros.
- **Detalle:** clic en cualquier importe abre la lista de comprobantes que lo forman (OP, recibo, factura, línea de extracto).
- **Diferencias:** proyectado contra real por mes y por rubro.

### Prueba
- Comparar 2026 contra los extractos ya cargados: el real de cada mes tiene que coincidir con el movimiento neto del banco más el de las cajas. Explicá cualquier diferencia.
- Probar sin ningún Excel cargado.

## 2. Matriz de integración: auditar y completar
Revisá cada evento de esta tabla de punta a punta. Corregí lo que falte. Documentá el resultado en `docs/integraciones-internas.md`, con una tabla "Evento → qué tiene que pasar → estado (✅ ya estaba / 🔧 corregido / ⬜ falta y por qué)".

| Evento | Tiene que impactar solo en |
|---|---|
| Se carga una factura recibida | Asiento de compra; cuenta corriente y aging del proveedor; Libro IVA Compras; liquidación de IVA e IIBB; candidatos del lote; vencimientos; Cash Flow proyectado; dashboard |
| Se carga una nota de crédito o de débito (también las internas) | Ajusta el saldo de la factura y de la cuenta corriente, el asiento, el Libro IVA, el lote (resta) y el Cash Flow |
| **Se paga un lote (ejecutar o marcar como pagado)** | **Se generan solas las OP de todas las facturas del lote**, una por proveedor, con sus facturas, retención y certificado, el asiento de pago y el comprobante adjunto. La factura queda pagada con fecha. Baja la cuenta corriente. Queda pendiente de conciliar. Entra en Cash Flow real, SICORE y la DDJJ de retenciones. Verificá que no exista ningún camino para marcar un lote como pagado sin generar sus OPs. |
| Se concilia una línea de extracto con una OP o un cobro | La OP o el recibo quedan conciliados, la factura queda "pagada conciliada" o "cobrada conciliada" y el Cash Flow real usa la fecha del banco. Si un crédito del extracto coincide con una factura emitida sin recibo, ContaFlow **propone** generar el recibo (con confirmación). Lo mismo para un débito contra un lote aprobado: propone ejecutarlo. |
| Se emite una factura de venta | Asiento de venta; Libro IVA Ventas; IIBB por jurisdicción; créditos y cobranzas y aging del cliente; Cash Flow proyectado; comisiones del comercial (pendientes hasta el cobro) |
| Se registra un cobro o recibo | Factura cobrada; cuenta corriente del cliente; asiento; Cash Flow real; **comisión calculada sola** (4% de lo cobrado desde 11/2026, regla vigente del módulo); dashboard |
| Rendición o pago en efectivo | OPE u OP; egreso de la caja; asiento a fondo fijo; Cash Flow real |
| Gasto de tarjeta corporativa | Al matchear la factura, el asiento y el Cash Flow real (por la fecha de débito del resumen) |
| Se paga una DDJJ o una cuota de plan | Vencimiento "pagado"; asiento; Cash Flow real; conciliación con el débito del extracto |
| Se anula o edita cualquier comprobante | Reverso en todos los módulos donde impactó: asiento, cuenta corriente, lote, Cash Flow, comisiones, Libro IVA |
| Dashboard, P&L, Presupuesto (real) y Controles de cuadre | Salen siempre de los datos del sistema, nunca de planillas cargadas aparte |

## 3. Controles nuevos en Controles de cuadre
- Lotes pagados o ejecutados sin todas sus OPs.
- Recibos sin asiento o sin comisión calculada cuando corresponde.
- Cash Flow real del mes distinto del movimiento neto de bancos más cajas.
- Comprobantes que no impactaron en algún módulo de la matriz.

## Al terminar
- `docs/integraciones-internas.md` completo.
- Checklist y estado actual actualizados.
- Controles corridos y cada rojo explicado.
- git push.
