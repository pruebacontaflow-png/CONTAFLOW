# Proyección comercial 2027 de Mari — carga y comparación al peso

*Generado el 2026-12-30 por `scripts/etapa11/p1-proyeccion-2027.mjs`. Archivo leído (solo lectura): `Downloads\IT CLICK - Importacion ContaFlow\Proyección Económica 2027 - Comercial - LD.xlsx` (hoja «TIME OUT - Comercial», 945 filas declaradas, 39 con contenido).*

## Qué se cargó y dónde

- **Cash Flow 2027** (versión nueva del plan 2027, con el cargador de Mari adaptado a esta planilla; el archivo no se tocó): ingresos = fila «Facturación» (suma de los 17 clientes); egresos = «Flujos Operativos – Costos Comerciales» + «Flujos Operativos – Gastos Área Comercial»; el resultado operativo de la planilla tiene que dar ingresos − egresos (lo verifica el cargador). La planilla **no trae saldos de caja**: el saldo inicial arranca en 0 y el saldo al cierre acumula el resultado (aviso visible en pantalla).
- **Proyectado del Dashboard comercial y de Clientes comerciales** (tabla `presupuesto_comercial`, período 2027-01 a 2027-12, marca `origen='planilla-mari-2027'`): una fila por cliente y mes con los ingresos proyectados de la planilla (el prefijo «Cliente » del rótulo se saca: «Cliente Mendoza» → «Mendoza») y la fila «Área Comercial Total» con ingresos = «Facturación» y gastos comerciales = «Flujos Operativos – Gastos Área Comercial» (comisiones + sueldo gerente comercial + viáticos comerciales). Los costos de proyecto (Mendoza, otros proyectos) quedan solo en el Cash Flow.
- **Real:** en 2027 se ve solo la proyección; la columna Real de cada mes aparece desde el 1.º del mes siguiente (hoy no hay ningún mes de 2027 terminado).
- **Deshacer:** `node scripts/etapa11/p1-proyeccion-2027.mjs --revertir`.

## Comparación mes a mes (planilla vs ContaFlow, en pesos)

**Ingresos** — la planilla (fila 8 «Facturación») contra lo guardado en el Cash Flow y contra la suma de los clientes en el proyectado comercial:

| | Ene | Feb | Mar | Abr | May | Jun | Jul | Ago | Sep | Oct | Nov | Dic | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Planilla · Facturación (fila 8) | 13.150.000,00 | 11.850.000,00 | 13.350.000,00 | 18.550.000,00 | 16.750.000,00 | 16.750.000,00 | 20.350.000,00 | 18.350.000,00 | 16.750.000,00 | 20.350.000,00 | 18.050.000,00 | 26.850.000,00 | 211.100.000,00 |
| ↳ ContaFlow | 13.150.000,00 | 11.850.000,00 | 13.350.000,00 | 18.550.000,00 | 16.750.000,00 | 16.750.000,00 | 20.350.000,00 | 18.350.000,00 | 16.750.000,00 | 20.350.000,00 | 18.050.000,00 | 26.850.000,00 | 211.100.000,00 |
| ↳ diferencia | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 |
| Planilla · suma de las filas de clientes (9–25) | 13.150.000,00 | 11.850.000,00 | 13.350.000,00 | 18.550.000,00 | 16.750.000,00 | 16.750.000,00 | 20.350.000,00 | 18.350.000,00 | 16.750.000,00 | 20.350.000,00 | 18.050.000,00 | 26.850.000,00 | 211.100.000,00 |
| ↳ ContaFlow | 13.150.000,00 | 11.850.000,00 | 13.350.000,00 | 18.550.000,00 | 16.750.000,00 | 16.750.000,00 | 20.350.000,00 | 18.350.000,00 | 16.750.000,00 | 20.350.000,00 | 18.050.000,00 | 26.850.000,00 | 211.100.000,00 |
| ↳ diferencia | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 |
| Planilla · Facturación vs Clientes comerciales (suma de clientes en ContaFlow) | 13.150.000,00 | 11.850.000,00 | 13.350.000,00 | 18.550.000,00 | 16.750.000,00 | 16.750.000,00 | 20.350.000,00 | 18.350.000,00 | 16.750.000,00 | 20.350.000,00 | 18.050.000,00 | 26.850.000,00 | 211.100.000,00 |
| ↳ ContaFlow | 13.150.000,00 | 11.850.000,00 | 13.350.000,00 | 18.550.000,00 | 16.750.000,00 | 16.750.000,00 | 20.350.000,00 | 18.350.000,00 | 16.750.000,00 | 20.350.000,00 | 18.050.000,00 | 26.850.000,00 | 211.100.000,00 |
| ↳ diferencia | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 |
| Planilla · Facturación vs «Área Comercial Total» (Dashboard comercial) | 13.150.000,00 | 11.850.000,00 | 13.350.000,00 | 18.550.000,00 | 16.750.000,00 | 16.750.000,00 | 20.350.000,00 | 18.350.000,00 | 16.750.000,00 | 20.350.000,00 | 18.050.000,00 | 26.850.000,00 | 211.100.000,00 |
| ↳ ContaFlow | 13.150.000,00 | 11.850.000,00 | 13.350.000,00 | 18.550.000,00 | 16.750.000,00 | 16.750.000,00 | 20.350.000,00 | 18.350.000,00 | 16.750.000,00 | 20.350.000,00 | 18.050.000,00 | 26.850.000,00 | 211.100.000,00 |
| ↳ diferencia | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 |

**Costos (egresos)** — filas 29 «Costos Comerciales» + 33 «Gastos Área Comercial»:

| | Ene | Feb | Mar | Abr | May | Jun | Jul | Ago | Sep | Oct | Nov | Dic | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Planilla · costos + gastos (29 + 33) | 4.734.320,00 | 4.682.320,00 | 4.742.320,00 | 4.950.320,00 | 4.878.320,00 | 4.878.320,00 | 5.022.320,00 | 4.942.320,00 | 4.878.320,00 | 5.022.320,00 | 4.930.320,00 | 5.282.320,00 | 58.943.840,00 |
| ↳ ContaFlow | 4.734.320,00 | 4.682.320,00 | 4.742.320,00 | 4.950.320,00 | 4.878.320,00 | 4.878.320,00 | 5.022.320,00 | 4.942.320,00 | 4.878.320,00 | 5.022.320,00 | 4.930.320,00 | 5.282.320,00 | 58.943.840,00 |
| ↳ diferencia | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 |
| Planilla · gastos área comercial (33) vs gastos del Dashboard comercial | 2.017.320,00 | 1.965.320,00 | 2.025.320,00 | 2.233.320,00 | 2.161.320,00 | 2.161.320,00 | 2.305.320,00 | 2.225.320,00 | 2.161.320,00 | 2.305.320,00 | 2.213.320,00 | 2.565.320,00 | 26.339.840,00 |
| ↳ ContaFlow | 2.017.320,00 | 1.965.320,00 | 2.025.320,00 | 2.233.320,00 | 2.161.320,00 | 2.161.320,00 | 2.305.320,00 | 2.225.320,00 | 2.161.320,00 | 2.305.320,00 | 2.213.320,00 | 2.565.320,00 | 26.339.840,00 |
| ↳ diferencia | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 |

**Neto** — fila 38 «RDO OPERACIONAL NETO» de la planilla contra ingresos − egresos en ContaFlow:

| | Ene | Feb | Mar | Abr | May | Jun | Jul | Ago | Sep | Oct | Nov | Dic | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Planilla · RDO operacional neto (fila 38) | 8.415.680,00 | 7.167.680,00 | 8.607.680,00 | 13.599.680,00 | 11.871.680,00 | 11.871.680,00 | 15.327.680,00 | 13.407.680,00 | 11.871.680,00 | 15.327.680,00 | 13.119.680,00 | 21.567.680,00 | 152.156.160,00 |
| ↳ ContaFlow | 8.415.680,00 | 7.167.680,00 | 8.607.680,00 | 13.599.680,00 | 11.871.680,00 | 11.871.680,00 | 15.327.680,00 | 13.407.680,00 | 11.871.680,00 | 15.327.680,00 | 13.119.680,00 | 21.567.680,00 | 152.156.160,00 |
| ↳ diferencia | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 | 0,00 |

**Columna «Total» de la propia planilla** (columna O) contra la suma de los doce meses: ingresos 211.100.000,00 (suma de meses 211.100.000,00), costos comerciales 32.604.000,00 (32.604.000,00), gastos área comercial 26.339.840,00 (26.339.840,00), neto 152.156.160,00 (152.156.160,00).

## Por cliente (total anual)

| Fila | Cliente en la planilla | Nombre en ContaFlow | Total planilla (col. O) | Suma de meses | En ContaFlow (presupuesto comercial) | ¿Existe ya en ContaFlow? |
|---:|---|---|---:|---:|---:|---|
| 9 | Cliente Mendoza | Mendoza | 82.800.000,00 | 82.800.000,00 | 82.800.000,00 | sí, en el presupuesto comercial 2025/2026 |
| 10 | Cliente VB | VB | 24.000.000,00 | 24.000.000,00 | 24.000.000,00 | no: sin match (queda con el nombre de la planilla) |
| 11 | Lo de Jesus | Lo de Jesus | 5.400.000,00 | 5.400.000,00 | 5.400.000,00 | sí, en el presupuesto comercial 2025/2026 |
| 12 | Hierro | Hierro | 6.000.000,00 | 6.000.000,00 | 6.000.000,00 | sí, en el presupuesto comercial 2025/2026 |
| 13 | La cabrera | La cabrera | 5.500.000,00 | 5.500.000,00 | 5.500.000,00 | sí, en el presupuesto comercial 2025/2026 |
| 14 | Adidas | Adidas | 0,00 | 0,00 | 0,00 | sí, en el presupuesto comercial 2025/2026 |
| 15 | Aeropuertos | Aeropuertos | 27.200.000,00 | 27.200.000,00 | 27.200.000,00 | sí, en el presupuesto comercial 2025/2026 |
| 16 | Nespresso | Nespresso | 0,00 | 0,00 | 0,00 | sí, en el presupuesto comercial 2025/2026 |
| 17 | Moscu AG | Moscu AG | 5.400.000,00 | 5.400.000,00 | 5.400.000,00 | no: sin match (queda con el nombre de la planilla) |
| 18 | Potenciales | Potenciales | 18.000.000,00 | 18.000.000,00 | 18.000.000,00 | no: sin match (queda con el nombre de la planilla) |
| 19 | Santa Rosa/ Casoio | Santa Rosa/ Casoio | 1.800.000,00 | 1.800.000,00 | 1.800.000,00 | no: sin match (queda con el nombre de la planilla) |
| 20 | Potenciales2 | Potenciales2 | 13.500.000,00 | 13.500.000,00 | 13.500.000,00 | no: sin match (queda con el nombre de la planilla) |
| 21 | Carpano | Carpano | 0,00 | 0,00 | 0,00 | sí, en el presupuesto comercial 2025/2026 |
| 22 | Hotelga | Hotelga | 1.600.000,00 | 1.600.000,00 | 1.600.000,00 | sí, en el presupuesto comercial 2025/2026 |
| 23 | Premios Time Out 2027 | Premios Time Out 2027 | 15.000.000,00 | 15.000.000,00 | 15.000.000,00 | no: sin match (queda con el nombre de la planilla) |
| 24 | MatchMedia | MatchMedia | 4.900.000,00 | 4.900.000,00 | 4.900.000,00 | no: sin match (queda con el nombre de la planilla) |
| 25 | Volf | Volf | 0,00 | 0,00 | 0,00 | sí, en el maestro de clientes |

## Diferencias y cosas de la planilla que conviene saber

- **Fila 25 «Volf»:** tiene el texto «o» en una celda de mes (no es un importe). Excel lo ignora en la suma y ContaFlow lo toma como «sin dato»: la diferencia es $ 0,00. Si era un importe, hay que corregirlo en la planilla.
- **Fila 35 «Sueldo Gte. Comercial»:** la columna Total de la planilla está vacía (sin fórmula), aunque la fila 33 la incluye mes a mes. El total del año de esa fila es 18.000.000,00; no se completó nada en el archivo.
- **Fila 8 «Facturación»:** es la suma de las filas 9 a 25, que incluyen los renglones «Potenciales» y «Potenciales2». Se cargan tal cual, con ese nombre: ContaFlow no los separa de los clientes con acuerdo.
- **Filas 14, 16, 21 y 25 (Adidas, Nespresso, Carpano, Volf):** proyección en cero todo el año. Se cargan con cero y no aparecen en las pantallas (que ocultan los clientes sin importes).
- **Comisiones (fila 34):** es una fórmula de la planilla, (ingresos − costos comerciales) × 4 %. Se carga el valor calculado que trae el archivo, no se recalcula.
- **Clientes sin match:** los nombres que figuran «no» en la tabla de arriba no coinciden con ningún cliente del presupuesto comercial 2025/2026 ni del maestro de clientes (por ejemplo «VB» y «MatchMedia»; el presupuesto de 2026 tiene «VISIT BUE» y «MACHMEDIA»: no se unificaron solos, si son el mismo cliente hay que confirmarlo). Eso significa que en «Clientes comerciales» aparecen como filas aparte hasta que se confirme.

**Resultado:** todas las diferencias entre la planilla y ContaFlow son **$ 0,00** (los importes se cargaron sin ajustar ningún número).
