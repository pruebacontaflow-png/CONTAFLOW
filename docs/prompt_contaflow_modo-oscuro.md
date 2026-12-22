# Prompt para Claude Code — Modo claro / modo oscuro (pedido de Ro, 22/12/2026)

## Qué se pide
Hoy el **Dashboard Comercial** se ve en modo oscuro y el resto del sistema en modo claro. Ro quiere elegir la apariencia de **todo** ContaFlow desde una opción en **Configuración**:
- **Claro**, como se ve hoy el sistema;
- **Oscuro**, con el estilo del Dashboard Comercial (mismo fondo, tarjetas, bordes y colores de texto);
- **Automático**, que sigue la configuración de Windows o del navegador.

El Dashboard Comercial también sigue la opción elegida: en modo claro se ve en claro, con su misma estructura y colores de gráficos.

## Cómo
1. **Pantalla nueva "Configuración"** en el menú **Sistema** (`/configuracion`), con una sección "Apariencia" y las tres opciones con una vista previa chica. Dejala preparada para sumar más opciones después.
2. **Preferencia por usuario:** guardala en la base (tabla `usuarios`, columna `tema` con valor `claro` / `oscuro` / `auto`, por defecto `claro`) y aplicala al iniciar sesión. Para que no haya parpadeo al cargar, cacheala en el navegador y aplicala antes del primer render (script en el `<head>`).
3. **Tema con variables CSS:** ya existen en `globals.css` (`--color-bg`, `--color-card`, `--color-text`, `--color-border`, etc.).
   - Sumá un bloque `[data-theme="oscuro"]` que tome la paleta del Dashboard Comercial.
   - Reemplazá en todas las pantallas los colores escritos a mano (`style={{...}}` con `#fff`, `white`, `#f1f3f6`, grises, etc.) por esas variables. Hay unas 49 páginas con estilos en línea: revisalas todas.
   - Configurá Tailwind con `darkMode` por atributo para las clases que lo usen.
4. **Qué tiene que verse bien en oscuro:** menú lateral, encabezado, tarjetas, tablas (filas alternadas, encabezados, totales), formularios, desplegables, modales, mensajes y alertas, badges de estado (rojo/verde/amarillo con buen contraste), gráficos (ejes, grillas, leyendas y tooltips), el aging y la cuenta corriente en rojo/verde, Cash Flow (tabla agrupada y colores de ingresos/egresos) y la pantalla de login.
5. **No cambia:** los PDF (OP, retención, recibos, legajos) y los Excel exportados siguen siempre en claro. Es solo la pantalla.
6. **Contraste:** el texto tiene que ser legible en los dos modos (nivel AA). Revisá especialmente los grises secundarios y los textos sobre fondos de color.

## Prueba
- Recorré **todas las pantallas del menú** en los dos modos, más el login, con datos reales.
- Cambiá el modo desde Configuración: tiene que aplicarse al instante y mantenerse al cerrar y volver a entrar.
- Probá que cada usuario tenga su propia preferencia.
- Anotá en el checklist cualquier pantalla que quede con colores fijos.

## Al terminar
- Backup antes del cambio de la base, `npx tsc --noEmit` sin errores, commit + push.
- Actualizá `docs/checklist-20-12.md` (ítem nuevo "Modo claro / oscuro") y `docs/estado-actual.md`.
