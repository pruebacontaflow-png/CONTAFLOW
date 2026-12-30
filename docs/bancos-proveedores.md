# Banco de cada proveedor — carga y comparación con el paquete

*Generado el 2026-12-30 por `scripts/etapa11/p4-bancos-proveedores.mjs`.*

**Regla:** el banco sale de los tres primeros dígitos del CBU, según la tabla oficial del BCRA (BCRA, Comunicación «B» 13179 (21/05/2026), Cuadros I y III; 74 entidades, en `src/lib/bancos-bcra.ts`). Empieza con 000 → «Billetera virtual (CVU)»; un alias en lugar de CBU → «Alias (sin CBU)»; un código que no está en la tabla → se deja vacío (no se carga a mano). Los proveedores nuevos o con el CBU cambiado se completan solos al guardar (y el formulario de Proveedores lo propone al escribir el CBU).

## Resultado en la base

- Proveedores activos: 235 · con CBU o alias: 163 · con banco: 163 · **con CBU y sin banco: 0**.
- Banco completado en esta carga: 163.

| Banco | Proveedores completados |
|---|---:|
| Banco Santander Argentina | 49 |
| Banco de Galicia y Buenos Aires | 41 |
| Banco BBVA Argentina | 22 |
| Banco Macro | 8 |
| Banco de la Nación Argentina | 7 |
| Industrial and Commercial Bank of China (Argentina) | 7 |
| Banco de la Ciudad de Buenos Aires | 7 |
| Banco de la Provincia de Buenos Aires | 7 |
| Alias (sin CBU) | 3 |
| Banco Patagonia | 3 |
| Brubank | 2 |
| Banco Credicoop Cooperativo Limitado | 2 |
| Banco Supervielle | 2 |
| Billetera virtual (CVU) | 1 |
| Banco Hipotecario | 1 |
| Nuevo Banco de Santa Fe | 1 |

## CBU actualizados desde el maestro del paquete (`01_Maestro_Proveedores.xlsx`)

- **CUBIC POST S.R.L.**: sin CBU en la base → 0720204120000000318840; el CUIT provisorio (SIN-CUIT-CUBIC-POST) pasó a 30716589087.
- **DALCEGGIO LUCIA NAZARENA**: CBU de la base 0720484988000001293418 → 0170228840000035074278.
- **VILLARREAL CRISTIAN EZEQUIEL**: sin CBU en la base → 0140068703501553654810.

En el resto, el CBU de la base y el del paquete son iguales; los proveedores donde el paquete no trae CBU (figuran «SIN DATOS») conservan el de la base.

## Comparación con la columna «Banco» del paquete

- Mismo banco con el mismo nombre: 20. Mismo banco con otro nombre (el paquete usa nombres cortos, el BCRA la denominación oficial): 137. **Banco distinto: 0.** Filas del paquete sin CBU (no se calcula): 78.

| Código | Nombre BCRA (ContaFlow) | Nombre en el paquete | Filas |
|---|---|---|---:|
| 007 | Banco de Galicia y Buenos Aires | Banco Galicia | 40 |
| 011 | Banco de la Nación Argentina | Banco Nación | 5 |
| 014 | Banco de la Provincia de Buenos Aires | Banco Provincia | 7 |
| 015 | Industrial and Commercial Bank of China (Argentina) | ICBC | 7 |
| 017 | Banco BBVA Argentina | BBVA | 21 |
| 029 | Banco de la Ciudad de Buenos Aires | Banco Ciudad | 6 |
| 072 | Banco Santander Argentina | Banco Santander | 48 |
| 191 | Banco Credicoop Cooperativo Limitado | Banco Credicoop | 2 |
| 330 | Nuevo Banco de Santa Fe | Banco Santa Fe | 1 |

No hay ninguna fila en la que el paquete y la tabla del BCRA indiquen bancos distintos.
