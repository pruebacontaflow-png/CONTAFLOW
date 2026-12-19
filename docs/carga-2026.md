# Carga completa del año 2026 (etapa 9)

Origen: carpeta «00. Año 2026» de Ro, abierta solo para lectura. Copias en `datos/2026/` y `facturas-pdf/2026/` (no se suben a GitHub).
Scripts: `scripts/etapa9/`. Backup antes de cada bloque en `backups/`.

## Bloque 1 — Bancos

| Qué | Cargado | Salteado | Conciliación contra la fuente |
|---|---|---|---|
| Enero a junio (archivo anual) | 854 líneas | Julio del archivo anual (145) | 23.418.251,19 → 84.949.435,82, sin saltos internos |
| Julio a noviembre (reemplaza el extracto viejo) | 698 líneas | — | 38.879.592,13 → 53.563.637,60, sin saltos |
| Julio en los dos archivos | — | — | 145 líneas contra 145, idénticas |
| Comentarios, Empresa Fantasía, Comentario Ro, Cta. Tango | En cada línea | — | |
| Asientos por reglas (borrador) | 491: 114 comisiones, 284 impuesto Ley 25.413, 74 SIRCREB, 19 marcadas «Comisión Bancaria» | — | Todos balanceados, $33.584.630,49 |

Pendientes de la etapa 8 resueltos: asiento de «Suscripción al Periódico Acción» (2025) y factura 00000338 (pasó a «cobro pendiente»).

### A revisar
1. **Salto de saldo entre el 30/06 y el 01/07: $46.069.843,69.** El archivo anual termina junio en $84.949.435,82 y julio arranca en $38.879.592,13 en los dos archivos. Faltan egresos (o sobran ingresos) en algún punto de enero a junio; el archivo no permite saber dónde. Pedir al banco los extractos originales de enero a junio.
2. «IVA-Ali Adic RG 2408 s/Comis» (23 líneas, $21.861) no tiene regla: queda sin conciliar.
