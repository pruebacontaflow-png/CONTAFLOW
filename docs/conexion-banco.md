# Conexión con el banco — Banco Credicoop

> Estado: **documentación sin implementar** (Prioridad 3 — enero 2025 en adelante)

---

## Opciones evaluadas

### 1. API bancaria directa (Credicoop Open Banking)

**Qué hace:** consultar saldos y movimientos en tiempo real desde ContaFlow.

**Estado actual:** Credicoop adhirió a la normativa BCRA sobre Open Banking (Com. A 7859 / A 8028) pero la implementación para clientes corporativos pequeños aún no está disponible públicamente. El acceso es por invitación o a través de un integrador autorizado.

**Requisitos:**
- Habilitar Open Banking en el homebanking corporativo (hablar con ejecutivo de cuenta).
- Obtener client_id y client_secret de Credicoop.
- Implementar OAuth 2.0 (token de 24 h, renovable).
- IP de ContaFlow debe estar en whitelist (si corre en nube, IP fija).

**Costo:** sin costo adicional según la norma del BCRA, pero puede haber costo de setup con el integrador.

**Riesgos:**
- Credicoop puede cambiar el endpoint sin previo aviso.
- Tokens expiran; necesita refresh automático y manejo de errores.
- En producción necesita HTTPS y certificado válido.

**Endpoints esperados (RFC BCRA):**
```
GET /accounts/{account-id}/transactions?dateFrom=YYYY-MM-DD&dateTo=YYYY-MM-DD
GET /accounts/{account-id}/balances
```

---

### 2. Agregadores financieros

Empresas que ya tienen la conexión con Credicoop y la exponen por API:

| Agregador    | Web                     | Costo aprox.  | Notas                                    |
|-------------|-------------------------|---------------|------------------------------------------|
| Belvo        | belvo.com               | desde USD 99/mes | Tiene Credicoop en su catálogo AR        |
| Fintoc       | fintoc.com              | desde USD 50/mes | Originalmente Chile, expandiendo AR      |
| Pomelo       | pomelo.la               | consultar     | Más orientado a emisión de tarjetas      |
| Prometeo     | prometeoapi.com         | desde USD 79/mes | Credicoop incluido, credenciales scraping |

**Riesgos de agregadores por scraping:** algunos usan las credenciales del homebanking → el banco puede bloquear la cuenta. Verificar que usen Open Banking real.

---

### 3. Descarga programada del extracto (manual asistida)

**Qué hace:** el usuario descarga el extracto desde el homebanking y lo sube a ContaFlow.

**Estado actual:** ya implementado en ContaFlow (`/extractos` → importar CSV/XLSX).

**Mejora posible:** automatizar la descarga con un script RPA (Playwright/Selenium) que:
1. Abre el homebanking Credicoop.
2. Navega a la sección de movimientos.
3. Descarga el XLSX del período.
4. Lo sube al endpoint `/api/extractos`.

**Costo:** desarrollo interno (~2 días) + mantenimiento si Credicoop cambia el homebanking.

**Riesgos:** muy frágil (cualquier cambio de UI rompe el script). No recomendado para producción.

---

### 4. Archivo de pagos masivos (transferencias desde el lote)

El lote de pagos de ContaFlow genera un CSV (`/api/lotes-pagos/:id/archivo-banco`).

**Formato requerido por Credicoop Homebanking Empresas (a confirmar con el banco):**

Credicoop utiliza el estándar Interbanking o su propio formato CSV. Los campos típicos son:

```
CUIT_BENEFICIARIO;CBU;IMPORTE;CONCEPTO;REFERENCIA
```

**Acción pendiente:** pedir al ejecutivo de Credicoop el diseño de archivo para transferencias masivas ("Pagos Masivos" o "Transferencias en Lote") y actualizar el endpoint `/api/lotes-pagos/:id/archivo-banco`.

---

## Recomendación

**Corto plazo (ahora):** usar la descarga manual del extracto XLSX desde el homebanking y subirlo a ContaFlow. Ya está funcionando.

**Mediano plazo (Q1 2026):** evaluar Belvo o Prometeo según precio y si tienen Credicoop con Open Banking real (no scraping de credenciales).

**Largo plazo:** API directa con Credicoop cuando el banco habilite corporativos pequeños.

---

## Contacto banco

Ejecutivo de cuenta Credicoop IT Click Media: *a completar por el equipo*.

Preguntar:
1. ¿Está disponible Open Banking para nuestra cuenta?
2. ¿Cuál es el diseño de archivo para Pagos Masivos en el homebanking empresas?
3. ¿Hay fee por uso de la API o por transacciones vía archivo?
