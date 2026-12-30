# Prompt para Claude Code — Etapa 11: cierre de los pendientes 2 a 5 con las respuestas de Ro (30/12/2026)

Reglas de siempre:
- backup antes;
- **no modifiques nada de las carpetas de Ro** en Downloads;
- cero datos inventados;
- todo con reverso;
- commit + push por punto;
- checklist y estado actual actualizados.

## 1. Proyección de Mari en el Cash Flow (punto 18 de la reunión)
- **Archivo:** `C:\Users\rocio\Downloads\IT CLICK - Importacion ContaFlow\Proyección Económica 2027 - Comercial - LD.xlsx`. Al lado está el original `.xls` con el mismo nombre: usá el `.xlsx`.
- **Qué es:** la **proyección comercial 2027 por cliente** (ingresos y costos por mes, de enero a diciembre) que mandó Mari el 11/12. Tiene una hoja, "TIME OUT - Comercial", con unas 945 filas; el encabezado de meses está en la fila 6 y el año 2027 en la fila 5.
- **Cargala como la proyección 2027:**
  - en el **Cash Flow**, con el cargador de Mari ("Cargar Excel"). Si su formato no coincide con la plantilla que espera el cargador, adaptá el cargador para leer esta planilla **sin cambiar el archivo**: ingresos por cliente y costos por rubro;
  - también como **proyectado** del Dashboard comercial y de Clientes comerciales (puntos 10 y 11).
- **Compará al peso:** por mes y en total, ingresos, costos y neto, ContaFlow contra la planilla. Entregá la tabla en `docs/cashflow-proyeccion-2027.md`. Si algo no coincide, explicá fila por fila por qué (filas de subtotal, celdas con fórmulas, clientes sin match, etc.). **No ajustes números para que cierren.**
- Recordá la regla: en 2027 se ve solo la proyección; la columna Real de cada mes aparece cuando el mes termina.

## 2. Centros de costo (punto 7)
Decisiones de Ro:
- **Unificar:**
  - "Viaticos" y "Viáticos" → **"Viáticos"**;
  - "LJ", "LUCAS JINKIS" y "Lucas Jinkis" → **"Lucas Jinkis"**;
  - "Barreda" y "BARREDA" → **"Barreda"**.

  Re-apuntá facturas, proveedores, presupuesto y cualquier otra tabla al centro unificado y dejá los nombres viejos como alias. **No borres historia.**
- **Quedan aparte:**
  - **"Viáticos Comerciales"**: son las rendiciones del área comercial (Dahlman, Waciarz) y en el budget van en un bloque separado;
  - **"VB - BARREDA"**: hasta que Mari confirme si es el mismo proyecto. El prefijo "VB -" también aparece en "VB - PEPITA PISTO.".
- **Facturas sin centro de costo** (detalle en `Downloads\IT CLICK - Importacion ContaFlow\Revisar - Centros de costo.xlsx`, hoja "2 - Facturas sin centro"):
  - asigná el centro **solo** en las de proveedores que usan el mismo centro en el **80% o más** de sus facturas (grupo "Clara", unas 164), y marcá el centro como "asignado por historial";
  - las de proveedores con varios centros ("Mixta", unas 309) y las de proveedores sin historial ("Sin historial", unas 145) quedan **vacías y marcadas "A revisar"**, visibles en la pantalla A revisar con un filtro.
- Si la hoja "1 - Unificar nombres" propone otras unificaciones que no están en esta lista, **no las apliques**: anotalas en `docs/decisiones-pendientes.md`.

## 3. Acuerdos Miniguías (punto 11)
- **Miniguías 2025:** el importe **no es mensual**. La OC 00293 del 24/07/2025 (Aeropuertos Argentina, vía OMD) es por **$ 12.000.000 + IVA en total por 10 miniguías**, con inicio en agosto 2025. Se facturó completa **desde Libero** en dos partes:
  - FC A 0010-00000145 del 11/08/2025: adelanto, $ 6.000.000 + IVA;
  - FC A 0010-00000152 del 03/11/2025: saldo, $ 6.000.000 + IVA.

  Corregí el acuerdo:
  - tipo "importe total" (no mensual), $ 12.000.000 + IVA, fin 03/11/2025, estado **cerrado**, sin cuotas futuras;
  - número de OC 00293 y en notas las dos facturas;
  - **esas facturas son de Libero: no las cargues como facturas emitidas de IT Click**.
- **Miniguías 2026:** orden comercial 00009/26, de mayo a julio 2026, **$ 2.800.000 + IVA en total**, facturado con la FC A 0010-00000165 del 22/05/2026, también **cerrado**. Cargalo o corregilo igual (total, cerrado, factura de Libero en notas).
- Las facturas de IT Click a Libero por "Recupero Gastos Aeropuertos" **no** forman parte de estos acuerdos: no las vincules.
- Verificá que el proyectado contra real de Clientes comerciales ya no muestre los $ 144 M.

## 4. Banco de cada proveedor (para el total por banco del lote)
- Completá el **banco** de los proveedores que tienen CBU y no tienen banco (unos 161), con los **3 primeros dígitos del CBU** según la tabla oficial de códigos del BCRA.
- Casos especiales:
  - si empieza con **000**, es un CVU: "Billetera virtual (CVU)";
  - si el campo tiene un **alias** en lugar de CBU: "Alias (sin CBU)";
  - si el código **no está** en la tabla del BCRA, queda vacío. No completes nada a mano.
- Guardá la tabla de códigos en el código, con la fuente, para que los proveedores nuevos se completen solos.
- **Reimportá el maestro del paquete** (`IT CLICK ContaFlow 2024-2026\01_Maestro_Proveedores.xlsx`), que ya trae la columna "Banco" calculada y CBU completados para **Cubic Post, Villarreal y Taboada** y actualizado para **Dalceggio**:
  - actualizá esos CBU;
  - cotejá tu cálculo de banco contra la columna del paquete e informá las diferencias.
- Verificá que la planilla del lote ya no diga "SIN BANCO" donde hay CBU.

## Al terminar
- Checklist: los puntos 7, 11 y 18 en ✅ o con lo que falte explicado, más la fila de "Banco de cada proveedor".
- Controles de cuadre corridos y `scripts/etapa10/f-control.mjs` sin cambios en los saldos.
- git push.
