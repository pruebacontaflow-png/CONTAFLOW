# Prompt para Claude Code — Drive: conectar la carpeta madre y detectar el año solo (pedido de Ro, 31/12/2026)

## Contexto
Todos los años Ro crea en el Drive de la empresa (info@itclickmedia.com) una carpeta del año nuevo, por ejemplo **2027**, con la misma estructura que la de 2026:

```
<Carpeta madre>
└── 00. Año 2027
    ├── 01. Facturas de Proveedores - 2027   → una subcarpeta por proveedor
    ├── 02. Pago de Proveedores - 2027       → una subcarpeta por mes (ENERO … DICIEMBRE)
    ├── 03. Facturación y Ventas             → una subcarpeta por cliente o proyecto
    ├── 04. Impuestos y Contabilidad         → IVA, IIBB, SICORE, BALANCES…
    └── 05. Legal y Societario
```

Hoy ContaFlow tiene configurada una "carpeta raíz de proveedores" (`src/lib/drive-sync.ts`, profundidad máxima 3) y por separado la carpeta de Comprobantes, así que **habría que cambiar la configuración cada año**. Ro quiere conectar **una sola vez la carpeta madre** y que ContaFlow encuentre solo el año y las subcarpetas.

Reglas de siempre:
- backup antes;
- no modificar ni mover nada del Drive salvo los renombrados que ya hace el sistema ("CXP-" y "Comprobante de Pago - …");
- probar con una carpeta de prueba;
- commit + push.

## 1. Configuración: una sola carpeta madre
- En **Configuración → Google Drive y tareas**, un solo campo: **"Carpeta madre de la empresa"**. Reemplaza la carpeta raíz de proveedores y la de comprobantes, que pasan a calcularse solas. Por empresa, porque es multiempresa.
- Migrá la configuración actual sin perderla: si hoy hay una carpeta configurada, proponé la madre que la contiene y pedí confirmación en pantalla.

## 2. Detección del año
- En cada corrida, ContaFlow busca dentro de la madre la carpeta del **año en curso**: el nombre contiene el año de 4 dígitos, por ejemplo "00. Año 2027" o "2027".
- **Del 1 al 31 de enero también revisa la carpeta del año anterior**, para las facturas y los comprobantes de diciembre que se suben tarde.
- Si no encuentra la carpeta del año (por ejemplo, el 1/1 antes de que Ro la cree):
  - no da error: sigue con la del año anterior;
  - avisa en el dashboard: "No se encontró la carpeta 2027 en el Drive".
- Mostrá en Configuración qué carpetas detectó: año, facturas de proveedores, pagos, ventas, impuestos.

## 3. Detección de las subcarpetas por su nombre
Dentro de la carpeta del año, identificá cada subcarpeta por palabras clave, sin depender del número de adelante ni de mayúsculas o tildes:

| Palabras clave en el nombre | Qué hace ContaFlow |
|---|---|
| "Facturas de Proveedores" | **Carga automática de facturas** (bloque 1.1): cada subcarpeta es un proveedor; los archivos que empiezan con "CXP-" se saltean. |
| "Pago de Proveedores" / "Comprobantes" | **Comprobantes de pago atados al lote ejecutado** (ajustes de Ro, punto 2): subcarpetas por mes. |
| "Facturación" / "Ventas" | **Facturas emitidas:** vincula cada PDF a su factura emitida por número. Si no existe la factura, va a la Bandeja; no la crea sola. |
| "Impuestos" | **DDJJ, VEP y acuses:** propone vincularlos a la DDJJ o al vencimiento por impuesto y período. Va a la Bandeja para confirmar; no se carga solo. |
| "Legal" / "Societario" | Propone sumarlo al **Legajo de la empresa** (Bandeja para confirmar). |

- Si una subcarpeta no coincide con ninguna, se ignora y se muestra como "no reconocida" en Configuración.
- Permití en Configuración **corregir a mano** qué subcarpeta es cada cosa, por si un año cambia un nombre. La corrección se guarda por año.
- Subí la profundidad máxima lo necesario para la estructura de arriba (año → tipo → proveedor o mes → archivos), sin recorrer todo el Drive.

## 4. Solo lo nuevo
- Procesá solo archivos **nuevos o modificados desde la última corrida**: guardá el id y la fecha de modificación de cada archivo procesado. Así no se recorre todo el histórico cada noche.
- Duplicados: la misma factura (CUIT + tipo + punto de venta + número) nunca se carga dos veces, aunque se suba en dos carpetas.

## 5. Prueba
- Armá en el Drive de prueba, o con la carpeta local de prueba, una madre con "00. Año 2026" y "00. Año 2027" con la estructura de arriba.
- Probá:
  - que en enero procese los dos años;
  - que desde febrero procese solo 2027;
  - que sin la carpeta 2027 siga con 2026 y avise;
  - que reconozca cada subcarpeta y que una con nombre cambiado se pueda asignar a mano.
- Actualizá `docs/conexion-google-drive.md` y `docs/como-se-alimenta-contaflow.md` con cómo debe armar Ro la carpeta del año nuevo: mismos nombres que 2026, cambiando solo el año.
- Checklist y git push.
