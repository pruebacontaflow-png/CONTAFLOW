# Prompt para Claude Code — Cash Flow: proyección contra real (cambio enviado por Mari, 22/12/2026)

## Origen
Mari mandó un paquete con el cambio ya programado:
- el parche está en `datos/parches/ContaFlow-CashFlow.patch` (14 archivos, armado sobre `master` 0d8405d, que es el commit actual);
- la pantalla tiene que quedar como la captura que Ro pega en el chat.

El parche incluye:
- la pantalla de Cash Flow con filtros de moneda (ARS/USD), Desde/Hasta y tipo de cambio de prueba;
- el botón **"Cargar Excel"** con la proyección: vista previa y guardado versionado por año en una tabla nueva `cashflow_planes`;
- un gráfico compacto de ingresos contra egresos por mes;
- una tabla agrupada: saldo inicial, ingresos, egresos, flujo de caja neto, saldo al cierre y el detalle de rubros de la plantilla (cobranzas por caja y por banco, egresos operativos y financieros), desplegable;
- el real bancario donde corresponda;
- la exportación a XLS/XLSX;
- ajustes en `db.ts` (inicialización única y tablas que faltaban en instalaciones nuevas) y en el listado de Lotes de Pagos (mensajes de error en lugar de pantalla vacía).

Ya se verificó:
- `git apply --check` falla en `src/lib/db.ts` **solo por los finales de línea (CRLF)**;
- con `--ignore-whitespace` aplica entero;
- no tiene claves, borrados de datos ni llamadas externas.

## Pasos
1. Cerrá la app y hacé backup de `contaflow.db` en `backups/`.
2. Creá una rama: `git switch -c mejora/cashflow-excel`.
3. Aplicá el parche: `git apply --ignore-whitespace --index datos/parches/ContaFlow-CashFlow.patch`. Revisá `git diff --cached --stat`: tienen que ser los 14 archivos. Si algo no aplica, no lo fuerces: resolvelo a mano conservando todo lo que ya existe en `master`.
4. Revisá que el parche no pise nada de las etapas 7 a 9:
   - en `lote-pagos/page.tsx` tienen que seguir las pestañas Vigentes / Aprobados / Ejecutados / Rechazados, los permisos y el legajo;
   - `db.ts` tiene que seguir creando todo lo que crea hoy.

   **No ejecutes `npm run init-db`** sobre la base existente: el inicializador original puede borrar registros.
5. Corré `npx tsc --noEmit` sin errores.
6. **Probá en pantalla con datos reales** (`/cashflow`, que está en Tesorería):
   - filtros ARS/USD, Desde/Hasta y tipo de cambio de prueba;
   - cargar un Excel de proyección con vista previa y guardado;
   - grupos que se despliegan;
   - gráfico;
   - exportar a XLS y a XLSX, abriendo los archivos;
   - real bancario 2026 contra los extractos ya cargados.

   La pantalla tiene que verse como la captura: filtros arriba, título "Cash Flow: Proyección Vs. Real", gráfico de barras ingresos (verde) y egresos (rojo) por mes, tabla con Saldo inicial / Ingresos / Egresos / Flujo de caja neto / Saldo al cierre y el detalle de rubros, y abajo "Exportar Cash Flow" con Descargar XLS / XLSX.
7. Probá también `/lote-pagos`: que liste los lotes, que funcionen las pestañas y que, si la sesión vence, muestre el mensaje en lugar de quedar vacía.
8. **Excel de proyección:**
   - si no tenés el Excel que usa Mari, probá con uno armado a partir de la plantilla que descarga la pantalla y borralo después;
   - **no cargues datos inventados como proyección real**;
   - la proyección real la carga Ro o Mari con su Excel.
9. Si todo funciona:
   - commit en la rama: "Cash Flow: proyección desde Excel contra real, filtros, exportación (cambio de Mari)";
   - merge a `master`;
   - `git push`;
   - borrá la rama local.

   Si algo no funciona y no lo podés corregir, dejá la rama sin mergear, hacé `git push -u origin mejora/cashflow-excel` y explicá qué falla.
10. Actualizá `docs/checklist-20-12.md` (ítem Cash flow, que figuraba "Sin probar") y `docs/estado-actual.md`.

El parche y la carpeta `datos/` no se suben a GitHub: ya están en .gitignore.
