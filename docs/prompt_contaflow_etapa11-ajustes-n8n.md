# Prompt para Claude Code — Etapa 11: ajustes de Ro al reemplazo de n8n (29/12/2026)

Ro revisó `docs/n8n-a-contaflow.md`. Corregí esto antes de seguir con el Bloque 2:
- backup antes;
- commit + push por punto;
- **no toques nada de n8n.**

## 1. Facturas de proveedores desde el Drive (00:00) — ✅ queda como está
Los proveedores suben directo al Drive. Sin cambios.

## 2. Comprobantes de pago: se activa con el lote, no como barrido diario suelto
El circuito real es así:
1. Se arma el lote y se **aprueba**.
2. Al aprobarse, ContaFlow ya **calcula la retención antes del pago** y muestra el **monto a pagar** (neto) por proveedor, que es lo que sale por banco.
3. Al **ejecutar o pagar** el lote, ContaFlow genera las OP con su retención y su certificado.
4. **Desde ese momento**, ContaFlow busca en la carpeta Drive → Comprobantes → mes **los comprobantes de pago de ese lote**:
   - los matchea con cada OP por proveedor e importe neto;
   - los renombra "Comprobante de Pago - Proveedor - FC Nro X";
   - crea la subcarpeta por proveedor si hay retención;
   - **los archiva dentro del sistema**, adjuntos a la OP y visibles desde la OP, el lote y la cuenta corriente.
5. La búsqueda queda **activa para ese lote hasta encontrar todos sus comprobantes**, revisando en la corrida de las 00:00 y con un botón "Buscar comprobantes ahora" en el lote.
   - En el lote se ve cuántos comprobantes faltan.
   - Cuando están todos, el lote queda "comprobantes completos".
6. Un comprobante que no coincide con ninguna OP de un lote ejecutado no se renombra y va a la Bandeja, como hoy.
7. **Aviso de pago:** cuando la OP tiene su comprobante, se prepara el texto del aviso en "Mails a enviar", con la plantilla de siempre. n8n lo envía o lo deja en borrador.

Sacá el barrido genérico de comprobantes que no esté atado a un lote ejecutado, o dejalo solo como respaldo que manda a la Bandeja.

## 3. Retenciones para Sole: **no** se arma Excel, ni PDF en Downloads, ni mail
Sole entra a ContaFlow con su usuario de **contadora (solo lectura)** y ve las retenciones ahí.
- **Desactivá y sacá** la tarea "Retenciones quincenales para Sole": el Excel quincenal automático, la copia de PDF a `Downloads\RETENCIONES` y el mail. Sacala también de "Mails a enviar" y de los mails programados.
- Asegurate de que la pantalla de **retenciones practicadas** sea clara para Sole:
  - filtro por **quincena** (1-15 y 16-fin de mes) y por mes;
  - por cada retención: proveedor, CUIT, factura, OP, fecha de pago, base, régimen, importe y número de certificado;
  - acceso al PDF del certificado, de la OP, del comprobante de pago y de la factura;
  - totales de la quincena;
  - el botón para exportar el Excel queda para que lo use Sole si lo quiere, pero **no se genera solo**.
- Probalo entrando con el usuario contador: tiene que ver todo y no poder modificar nada.

## 4. Siguen en n8n: NO se contemplan en ContaFlow
- **Solicitud de factura mensual** (del 25 al 27): incluye la lista de a quién pedir y el texto.
- **Reclamo de facturas y de datos bancarios** (días 3 y 8).
- **Colaborador presentado por Sofi (Time Out).**

Desactivá y sacá de ContaFlow todo lo que se armó para estos tres:
- generadores de mails;
- tipos en "Mails a enviar";
- mails programados;
- pantallas o endpoints (por ejemplo `POST /api/colaboradores/desde-mail`).

No dejes interruptores para estas tareas. Si un endpoint no se usa, sacalo.

**Ojo:** el alta de proveedores nuevos que propone la corrida de facturas (con la creación de su carpeta en el Drive al aprobarlo) **se queda**, porque es parte de la carga de facturas, no del flujo de Sofi.

## 5. Documentación
- Actualizá `docs/n8n-a-contaflow.md`:
  - flujos 3, 4, 5 y 6 → "Queda en n8n — no se contempla en ContaFlow" (el 3 queda reemplazado por el acceso de Sole al sistema, sin mail);
  - flujo 2 → "se activa con el lote".
- Actualizá también `docs/como-se-alimenta-contaflow.md` y el checklist.

## Después
Seguí con el **Bloque 2** del `docs/prompt_contaflow_etapa11.md` y el resto del orden sugerido.
