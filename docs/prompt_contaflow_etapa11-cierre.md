# Prompt para Claude Code — Etapa 11: cierre (cobro FC 356 de MDA, documentación y multiempresa)

Reglas de siempre:
- backup antes;
- cero datos inventados;
- todo con asiento y con reverso;
- commit + push por punto.

## 1. Cobro de la FE 00001-00000356 (MDA CONSULTORA S.A.)
Ro actualizó el paquete (`IT CLICK - Importacion ContaFlow\IT CLICK ContaFlow 2024-2026`):
- **`04_Facturas_Emitidas_2024-2026.xlsx`:** la FC 356 (Factura A, 01/12/2026, $ 7.744.000, proyecto Mendoza) figura cobrada el **29/12/2026**, con la observación "OP 23665 del 23/12/2026: cheque Macro $ 7.617.343,40 + ret. Ganancias N° 10545 $ 126.656,60". Ahora tiene el **CUIT de MDA: 30709207675**.
- **`09_Retenciones_en_Cobros.xlsx`, hoja "Cobros 2026 Banco vs FC":** el cobro con la retención de Ganancias de $ 126.656,60 según el certificado.
- **PDF del certificado:** `PDF/Retenciones_Cobros_2026/Retencion Ganancias MDA - FC 356 - OP 23665.pdf`.
- **`00_LEEME_y_Control.xlsx`:** la línea de novedades está actualizada.

Qué hacer:
1. Completá el CUIT de MDA CONSULTORA S.A. en el maestro de clientes si falta (30-70920767-5). Unificá el cliente si está duplicado sin CUIT.
2. Registrá el **recibo de la FC 356** con fecha 29/12/2026:
   - medio: **cheque de terceros, Banco Macro N° 261223665, por $ 7.617.343,40**. Cargalo en Tratamiento de cheques como cheque recibido en cartera;
   - retención de Ganancias certificado **N° 10545** por **$ 126.656,60**, cuenta **11408**, con el PDF copiado a `facturas-pdf/` y cargada en Retenciones sufridas;
   - total $ 7.744.000, la factura queda cobrada y la comisión se calcula sola, según la regla vigente.
3. **Asiento:**
   - Debe "valores a depositar / cheques en cartera" $ 7.617.343,40 y 11408 $ 126.656,60;
   - Haber 11301 $ 7.744.000.

   Si en el plan de cuentas no existe una cuenta de valores a depositar, **no la inventes**: usá la que el plan tenga para cheques en cartera, o anotalo en `docs/decisiones-pendientes.md` para la contadora y dejá el asiento en borrador.
4. **Depósito:** todavía **no hay extracto de diciembre**. Cuando se cargue y aparezca el depósito del cheque, ContaFlow tiene que proponer conciliarlo (cartera → banco). Dejá el cheque "en cartera, pendiente de depósito".
5. Controles:
   - las cobranzas pendientes del paquete tienen que bajar en $ 7.744.000;
   - las retenciones 2026 de Ganancias tienen que coincidir con la planilla 09 actualizada.

   Volvé a correr `scripts/etapa10/f-control.mjs` y explicá cualquier diferencia.

## 2. Documentación de la etapa 11
`docs/checklist-20-12.md` todavía dice "Bloques 2 a 10 del prompt: no se hicieron". Actualizalo con una sección **"Etapa 11"** que tenga cada bloque (1, 1.6 con los ajustes de Ro, 2 a 10) y cada punto de la reunión del 29/12 (1 a 20), con:
- estado: ✅ probado en pantalla / ⚠️ parcial / ⬜ pendiente;
- cómo probarlo.

Agregá también la sección de la etapa 11 en `docs/estado-actual.md` y corré los controles de cuadre.

## 3. Bloque 10 — Multiempresa (punto 20 de la reunión)
Es lo único del `docs/prompt_contaflow_etapa11.md` que falta.
1. **Primero el plan:** `docs/multiempresa.md` con la opción elegida (empresa_id en todas las tablas o una base por empresa), por qué es la más segura, cómo se migra y cómo se vuelve atrás.
2. **Backup completo** antes de migrar.
3. **Implementación:**
   - selector de empresa arriba de "Inicio";
   - usuarios con acceso a una o varias empresas;
   - PDF, asientos, Drive y configuración separados por empresa.
4. **IT Click Video S.A. queda como empresa 1 con todos sus datos actuales.** Después de migrar, verificá con `f-control.mjs` que los saldos de control sigan exactamente iguales.
5. **Prueba:**
   - creá una empresa de prueba vacía;
   - verificá que no vea ningún dato de IT Click (facturas, proveedores, bancos, asientos, PDF, Drive);
   - verificá que lo que se cargue en ella no aparezca en IT Click;
   - borrala al terminar.
6. Si algo no queda 100% separado, **no lo mergees**: dejalo en una rama `mejora/multiempresa` con `git push -u origin mejora/multiempresa` y explicá qué falta.

## Al terminar
- Checklist y estado actual completos.
- Controles de cuadre corridos.
- git push.
