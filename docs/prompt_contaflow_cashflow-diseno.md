# Prompt para Claude Code — Cash Flow con el diseño exacto de Mari (corrección, 22/12/2026)

## Problema
Mari dice que el Cash Flow **no quedó tal cual** su diseño. Las causas:
1. El cambio de Mari (commit 09238de) se aplicó entero.
2. Después, en el commit 7a8cd7e ("Cash Flow conectado al sistema"), se agregó un componente propio, `CashFlowSistema`, y un selector "Proyección: Sistema / Excel / Sistema y Excel" con **"Sistema" por defecto**.

Resultado: al abrir la pantalla se ve la vista de `CashFlowSistema` y no la de Mari (`ProyeccionExcel`). La de Mari solo aparece eligiendo "Excel", y sin un Excel cargado queda vacía.

## Qué tiene que quedar
**Una sola pantalla con el diseño de Mari**, exactamente como la captura `docs/referencia/cashflow-diseno-mari.jpg`, alimentada por los datos del sistema.

1. **Barra de filtros** igual a la de Mari: Moneda · Desde · Hasta · Cambio de prueba · **Aplicar** · Restablecer y, a la derecha, **Cargar Excel**. Sacá el selector "Proyección" de la barra.
2. **Título** "Cash Flow: Proyección Vs. Real".
3. **Gráfico** de barras por mes, ingresos en verde y egresos en rojo/marrón, con su leyenda.
4. **Tabla** con el mismo formato, colores, jerarquía y tipografía de `ProyeccionExcel`. Usá su componente y sus clases de `globals.css` (`.cashflow-compacto`, `.plan-tabla`, `.plan-ingreso`, `.plan-egreso`, `.plan-saldo`, `.plan-neto`, `.plan-grupo`, etc.). No armes una tabla nueva:
   - Saldo inicial / Ingresos / Egresos / Flujo de caja neto / Saldo al cierre;
   - "Detalle de rubros";
   - INGRESOS → Cobranzas por ventas → por medio (Caja, Banco Credicoop, …) → por cliente, desplegable con ▸;
   - EGRESOS → Egresos operativos / Egresos financieros → detalle, desplegable;
   - columnas ENE…DIC y una columna de total.
5. **Exportar Cash Flow** con Descargar XLS y Descargar XLSX, igual que en el diseño de Mari.

## De dónde salen los números
- **Sin Excel cargado:** los rubros y montos salen del sistema, con la lógica que ya está en `lib/cashflow-sistema.ts`:
  - real en los meses pasados;
  - proyección en los futuros;
  - sin duplicar;
  - saldo inicial de bancos más cajas.

  Hay que mapearlos a la misma estructura de grupos de la plantilla de Mari (`lib/cashflow-grupos.ts` / `cashflow-plantilla.ts`): Cobranzas por ventas por banco o caja y por cliente; Egresos operativos (proveedores por rubro, sueldos, comisiones, impuestos, gastos de caja); Egresos financieros (gastos e impuestos bancarios, planes de pago).
- **Con el Excel de Mari cargado:** se ve el Excel como proyección, tal como lo diseñó ella.
- **Comparación con lo real:** dejá la que ya tenía Mari ("Ver real bancario por separado" / comparación). Que el real use los datos del sistema (`cashflow-sistema`), que ya cuadra al peso con bancos más cajas.
- **El clic en un importe** que abre los comprobantes queda, siempre que no cambie el aspecto.

## Modo oscuro
En **modo claro** la pantalla tiene que verse **idéntica** a la captura de Mari: mismos colores de fondo, filas y textos. En modo oscuro usa sus equivalentes.

## Prueba
- Abrí `/cashflow` en modo claro, del 01/01/2027 al 31/12/2027 y del 01/01/2026 al 31/12/2026, y compará lado a lado con la captura: filtros, título, gráfico, tabla, colores, desplegables y exportación.
- Probalo con un Excel de prueba armado con la plantilla, y después borralo.
- Exportá a XLS y a XLSX y abrí los archivos.
- Backup antes, `npx tsc --noEmit`, commit + push y actualizá el checklist.
