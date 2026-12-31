# Conexión Google Drive — ContaFlow

Guía de configuración para integrar Google Drive con la importación automática de facturas PDF.

---

## 1. Crear credenciales en Google Cloud Console

1. Ir a [https://console.cloud.google.com](https://console.cloud.google.com)
2. Crear un proyecto nuevo (ej.: `contaflow-itclick`) o usar uno existente
3. Activar la **Google Drive API**:
   - Menu → APIs & Services → Library → buscar "Google Drive API" → Enable
4. Crear credenciales OAuth 2.0:
   - Menu → APIs & Services → Credentials → + Create Credentials → OAuth 2.0 Client ID
   - Application type: **Web application**
   - Nombre: `ContaFlow local`
   - Authorized redirect URIs: `http://localhost:3000/api/drive/callback`
   - Copiar el **Client ID** y el **Client Secret**

---

## 2. Configurar `.env.local`

```
GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxx
GOOGLE_REDIRECT_URI=http://localhost:3000/api/drive/callback
GOOGLE_ACCOUNT_HINT=info@itclickmedia.com
ANTHROPIC_API_KEY=sk-ant-xxxxx
```

> El archivo `.env.local` nunca se sube a git (está en `.gitignore`).

---

## 3. Conectar la cuenta de Google desde la UI

1. Iniciar ContaFlow con `npm run dev`
2. Iniciar sesión como **admin**
3. Ir a **Configuración → Google Drive** (menú lateral)
4. Hacer clic en **"Conectar con Google"**
5. Se abre la pantalla de consentimiento de Google → seleccionar la cuenta `info@itclickmedia.com`
6. Aceptar los permisos (solo lectura de Drive)
7. ContaFlow guarda el token en `datos/drive-token.json` (excluido de git)

---

## 4. Elegir la carpeta madre (una sola vez)

En **Configuración → Google Drive y tareas → Carpeta madre de la empresa** se elige **una sola carpeta**: la que contiene una carpeta por año. ContaFlow encuentra solo todo lo demás.

1. Hacer clic en **"Elegir carpeta"**, navegar el Drive de `info@itclickmedia.com` y elegir **«Usar esta»** en la carpeta madre (la que tiene adentro «00. Año 2026», «00. Año 2027»…).
2. Si antes había una carpeta de proveedores o de comprobantes configurada, la pantalla **propone** la carpeta madre que la contiene y pide confirmación («Confirmar … como carpeta madre»). Hasta que se confirma siguen usándose las carpetas viejas; después quedan sin uso (no se borran).
3. En la misma pantalla se ve **qué detectó**: el año, y la subcarpeta de facturas de proveedores, pagos, ventas, impuestos y legal. Las que no reconoce figuran como «no reconocidas».

La carpeta madre es **por empresa** (cada empresa tiene la suya, con su propia cuenta de Google).

### Cómo armar la carpeta del año nuevo (la hace Ro cada diciembre/enero)

Copiar la del año anterior **con los mismos nombres, cambiando solo el año**:

```
<Carpeta madre>
└── 00. Año 2027
    ├── 01. Facturas de Proveedores - 2027   → una subcarpeta por proveedor
    ├── 02. Pago de Proveedores - 2027       → una subcarpeta por mes (ENERO … DICIEMBRE)
    ├── 03. Facturación y Ventas             → una subcarpeta por cliente o proyecto
    ├── 04. Impuestos y Contabilidad
    └── 05. Legal y Societario
```

- **No hace falta tocar ContaFlow**: en la próxima corrida (00:00) detecta la carpeta 2027.
- La carpeta del año se reconoce porque su nombre **contiene el año de 4 dígitos** («00. Año 2027» o «2027»). Cada subcarpeta se reconoce por palabras de su nombre, sin importar el número de adelante, las mayúsculas ni las tildes:

| Palabras en el nombre | Qué hace ContaFlow |
|---|---|
| «Facturas de Proveedores» | Carga automática de facturas (cada subcarpeta es un proveedor; los archivos «CXP-…» se saltean) |
| «Pago de Proveedores» o «Comprobantes» | Comprobantes de pago atados al lote ejecutado (una subcarpeta por mes) |
| «Facturación» o «Ventas» | Vincula cada PDF a su **factura emitida por número** (si no existe, va a la Bandeja; no se crea sola) |
| «Impuestos» | Propone vincular DDJJ, VEP y acuses al impuesto y período; **se confirma en la Bandeja** |
| «Legal» o «Societario» | Propone sumarlo al Legajo de la empresa; **se confirma en la Bandeja** |

- Si un año cambia un nombre y no coincide con ninguna palabra, queda «no reconocida» y se la **asigna a mano** en Configuración (selector al lado de cada subcarpeta); la corrección se guarda para ese año.
- **Qué año se revisa:** el año en curso. **Del 1 al 31 de enero también el anterior** (facturas y comprobantes de diciembre que se suben tarde).
- **Si todavía no existe la carpeta del año** (por ejemplo el 1/1 antes de crearla) no hay error: ContaFlow sigue con la del año anterior y muestra en el Inicio **«No se encontró la carpeta 2027 en el Drive»** hasta que aparece.
- Nombres de los números de factura en Ventas: para vincular por número el nombre del PDF tiene que traerlo («FC 00001-00000156.pdf», «NC 00001-00000012.pdf», «00003-00000356.pdf»); con «FC A» / «FC B» se distingue el mismo número de dos letras. Si no se puede leer, va a la Bandeja.

### Profundidad y solo lo nuevo
Se recorre año → tipo → proveedor o mes → archivos (hasta 3 niveles debajo de cada carpeta de tipo), sin recorrer el resto del Drive ni los años anteriores. Cada archivo procesado se guarda con su id y su fecha de modificación: en cada corrida solo se procesan los **nuevos o modificados**. La misma factura (CUIT + tipo + punto de venta + número) no se carga dos veces aunque esté en dos carpetas.

---

## 5. Sincronización manual

Desde la página de configuración, el botón **"Sincronizar ahora"** procesa solo los archivos nuevos desde la última sincronización exitosa.

---

## 6. Sincronización automática: todos los días a las 00:00 (Etapa 11)

> Reemplaza al sincronizador viejo de cada 10 minutos (`scripts/drive-sync.js`, ya no se usa).

**Qué hace.** A las 00:00 (hora de Argentina) la tarea programada de Windows llama a ContaFlow, que:
1. recorre la carpeta raíz de proveedores y todas sus subcarpetas, y toma los PDF/JPG/PNG que no empiezan con `CXP -`;
2. lee cada factura con la API de Claude y la valida (receptor = IT Click, emisor en el maestro, duplicados, importes que suman, confianza);
3. si está todo bien la **carga sola** (asiento de compra, PDF adjunto, cuenta corriente, candidata para el lote) y le agrega `CXP - ` al nombre en el Drive; si no, la deja en la **Bandeja** con el motivo y no la renombra;
4. si hay lotes ejecutados esperando comprobantes, lee "Comprobantes → mes" y busca **solo los comprobantes de las OP de esos lotes**: los vincula, los renombra ("Comprobante de Pago - Proveedor - FC Nro X") y deja el aviso de pago en "Mails a enviar". La búsqueda sigue hasta completar cada lote; también está el botón "Buscar comprobantes ahora" en el lote. **Nunca marca una factura pagada solo por el comprobante.**

**Prefijo.** n8n renombra con `CXP - ` (con espacios), no `CXP-`. ContaFlow usa ese mismo y saltea todo lo que empiece con `CXP -` o `CXP-`. Se cambia en el parámetro `drive_prefijo_cargado`.

**Interruptores.** Cada tarea (Configuración → Google Drive y tareas: son dos, facturas y comprobantes) arranca **apagada**. Ro la prende cuando apagó el flujo equivalente de n8n; nunca tienen que correr las dos juntas.

**Si la PC estaba apagada a las 00:00.** La tarea programada corre apenas se prende la PC (`StartWhenAvailable`) y, además, al abrir ContaFlow se verifica si falta la corrida de hoy y se hace sola. No se duplica nada.

### Instalar / quitar la tarea programada (una sola vez, en la PC de Ro)

```powershell
cd C:\Users\rocio\Documents\contaflow
powershell -ExecutionPolicy Bypass -File scripts\instalar-tarea-programada.ps1
```
Crea "ContaFlow - Sincronizacion 00hs" (no pide administrador; si Windows no deja agregar el disparador "al iniciar sesión", queda solo el de las 00:00). Para quitarla:
```powershell
powershell -ExecutionPolicy Bypass -File scripts\desinstalar-tarea-programada.ps1
```
ContaFlow tiene que estar abierto en `http://localhost:3000`: si no responde, la tarea espera hasta 10 minutos y deja el motivo en `datos/sync-programada.log`.

### Lo que tiene que dejar listo Ro (no se piden claves por chat)
- **Reconectar la cuenta de Google (info@itclickmedia.com)** desde Google Drive y tareas: ahora hace falta el permiso de **escritura** (`drive`) para poder renombrar y crear carpetas.
- **Clave de la API de Claude** en `.env.local` (`ANTHROPIC_API_KEY=`). La de hoy es inválida. El modelo se elige en la misma pantalla.
- **Elegir la carpeta raíz de proveedores** (y la de Comprobantes) en la misma pantalla. El panel "Estado de la conexión" muestra en verde/rojo cada una de esas cuatro cosas.
- Las claves `AUTOMATICO_API_KEY` y `MAILS_API_KEY` ya están en `.env.local` (no se muestran en ningún lado).

---

## 7. Cómo funciona la extracción

1. **Drive** → se listan PDFs nuevos o modificados en la carpeta configurada
2. **Descarga** → el PDF se baja como buffer en memoria (nunca se guarda en disco)
3. **Claude AI** → el PDF se envía a `claude-sonnet-4-6` con un prompt estructurado
4. **Resultado** → se parsea el JSON con todos los campos del comprobante argentino:
   - CUIT emisor/receptor, tipo de comprobante, punto de venta, número
   - Fechas, moneda, tipo de cambio
   - Neto gravado, IVA 21%/10.5%/27%, percepciones, total
   - CAE y vencimiento de CAE
5. **Ingesta** → se llama a `procesarIngesta()` que:
   - Detecta duplicados por hash SHA-256 del PDF
   - Busca o crea el proveedor por CUIT
   - Crea la factura en la base de datos
   - Genera el asiento automático

> El script standalone guarda en `ingesta_pendiente` (tabla de revisión); el endpoint `/api/drive/sync` ejecuta la ingesta completa.

---

## 8. Token de Drive

- Ruta: `datos/drive-token.json`
- Contiene: `access_token`, `refresh_token`, `expiry_date`, `token_type`
- Google renueva automáticamente el `access_token` usando el `refresh_token`
- Para revocar el acceso: botón "Desconectar" en la UI, o eliminar el archivo manualmente

---

## 9. Seguridad

| Elemento | Ubicación | Git |
|---|---|---|
| Credenciales OAuth | `.env.local` | ❌ excluido |
| Token de Drive | `datos/drive-token.json` | ❌ excluido |
| Facturas PDF | Solo en memoria durante el procesamiento | — |
| API Key Anthropic | `.env.local` | ❌ excluido |
| Base de datos | `contaflow.db` | ❌ excluido |

---

## 10. Solución de problemas

| Problema | Solución |
|---|---|
| "Token de Drive no encontrado" | Reconectar desde la UI: /configuracion-drive |
| "Error 403: access_denied" | Verificar que la cuenta tenga permisos en la carpeta |
| "JSON parse error" en extracción | El PDF podría estar corrupto o no ser una factura válida |
| "Drive no conectado" en API | El token expiró sin refresh; desconectar y reconectar |
| El script falla al arrancar | Verificar que `datos/drive-token.json` exista y `.env.local` tenga las variables |
