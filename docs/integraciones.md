# Integraciones — opciones, costos, requisitos, riesgos y plan para enero

Bloque 9 de la Etapa 8 (puntos 3, 24 y 26). **Nada de esto está implementado**, salvo lo que se indica como «ya está».

Precios consultados el 18/12/2026, casi todos en fuentes de terceros que no coinciden entre sí. Confirmarlos en la
página oficial antes de presupuestar.

---

## 0. Antes de empezar: qué bloquea hoy

| Bloqueo | Afecta a | Quién |
|---|---|---|
| La clave `ANTHROPIC_API_KEY` no es válida | Asistente, lectura de PDF con IA, resumen de reuniones | Ro |
| ContaFlow corre en una PC, sin dirección pública | WhatsApp (necesita un webhook HTTPS) | Definir túnel o servidor |
| Falta el certificado de ARCA | Padrón, emisión con CAE | Quien tenga la clave fiscal |
| Falta el diseño de archivo de Credicoop | Pagos masivos | Ejecutivo de cuenta |

---

## 1. WhatsApp: del comprobante de pago a la OP

**Circuito propuesto:** llega el PDF o la foto → se leen CUIT/CBU, importe y fecha → se busca en los lotes
aprobados y en las facturas abiertas → **se arma la OP en borrador** → alguien la confirma en ContaFlow.

No conviene que la OP salga sola: una captura de transferencia se puede editar y un importe puede coincidir con
dos facturas. La prueba del pago sigue siendo el extracto del banco.

| Opción | Costo | Requisitos | A favor | En contra |
|---|---|---|---|---|
| **API oficial de Meta (Cloud API)** | Recibir no se cobra. Las respuestas dentro de las 24 h: según terceros, desde el 01/10/2026 hay 1.000 sin cargo por mes y por número; después ~US$ 0,026 cada una en Argentina | Cuenta de Meta Business verificada, número dedicado, webhook HTTPS público | Sin intermediario | Alta y verificación más trabajosas |
| **Twilio** | Lo de Meta más US$ 0,005 por mensaje, entrante o saliente | Cuenta Twilio, más lo anterior | Alta más guiada, entorno de pruebas | Un proveedor y un cargo más |
| **n8n** (ya se usa en la PC) | Community propio: sin licencia. Cloud Starter: ~US$ 20–24 por mes (2.500 ejecuciones) | Las mismas credenciales de Meta, más el webhook público | Se arma sin programar el canal; ContaFlow ya tiene `/api/ingesta/comprobantes` con clave propia | La PC tiene que estar encendida |

**Recomendación:** n8n con la API oficial de Meta. n8n recibe el mensaje y llama a ContaFlow.

**Qué falta programar:** un endpoint de ingesta para comprobantes **de pago** (el actual es para facturas), la
regla de coincidencia y la bandeja de OP propuestas.

**Riesgos**
- No usar bibliotecas no oficiales que simulan WhatsApp Web: incumplen las condiciones y pueden bloquear el número.
- Exponer ContaFlow a internet es un riesgo nuevo: publicar solo n8n, con túnel, y validar la firma de Meta.
- Aceptar mensajes solo de números autorizados.

---

## 2. Google Meet → Minutas

La pantalla y la tabla de minutas ya existen (fecha, tipo, participantes, resoluciones, próximas acciones).

| Opción | Cómo | Requisitos | Observaciones |
|---|---|---|---|
| **A. Pegar la transcripción** | Botón «Resumir» en Minutas; la IA propone la minuta y se revisa antes de guardar | Clave de la API válida | La más simple; no depende del plan de Google |
| **B. Leer de Drive** | Meet deja la transcripción en el Drive de quien organiza; ContaFlow ya lee Drive | Plan de Workspace con transcripción (Business Standard o superior) y carpeta compartida | Reusa la conexión actual |
| **C. API de Meet** | Trae transcripción y notas automáticas al terminar la reunión | Lo de B, más permisos nuevos de Google | Las transcripciones por API se borran a los 30 días |

**Costo de IA:** una hora de reunión son unos 15.000 tokens; con Claude Haiku 4.5 (US$ 1 / US$ 5 por millón)
queda en centavos de dólar. El plan de Workspace es el costo principal si hoy no incluye transcripción.

**Riesgos:** avisar y tener el consentimiento de quienes participan; la transcripción se envía a la API de Claude;
los nombres y montos mal transcriptos hay que revisarlos.

**Recomendación:** A primero, B cuando se confirme el plan de Google.

---

## 3. ARCA

Todo usa el mismo certificado digital. Pasos para generarlo: [padron-arca.md](padron-arca.md). Los web
services de ARCA no tienen cargo.

| Servicio | Para qué | Requisitos propios | Riesgos |
|---|---|---|---|
| **Padrón** (`ws_sr_constancia_inscripcion`) | Completar el alta de proveedor y cliente por CUIT | Asociar el certificado al servicio | Bajo: solo consulta |
| **WSFEv1** | Emitir con CAE desde ContaFlow | Punto de venta nuevo del tipo «web services»; probar en homologación | Alto: un comprobante emitido no se borra, solo se anula con nota de crédito |
| **Mis Comprobantes** | Controlar lo que ARCA tiene contra lo cargado | No se encontró un web service oficial para bajar los recibidos: se exporta desde la web (CSV/Excel) y se importa | Depende de que alguien lo baje cada mes. Confirmar en el catálogo vigente de ARCA |
| **Constatación de comprobantes** | Verificar que el CAE de una factura recibida sea auténtico | Asociar el servicio | Bajo |

**Novedad a tener en cuenta:** desde el 01/12/2026 el manual de WSFEv1 exige informar la **condición frente al IVA
del receptor**. Antes de emitir hay que tenerla cargada en todos los clientes.

Hoy la pantalla «ARCA — Emisión CAE» solo registra lotes de CAE obtenidos por fuera.

---

## 4. Banco Credicoop

Detalle en [conexion-banco.md](conexion-banco.md) (sus precios y plazos no se volvieron a verificar).

| Opción | Estado | Costo | Riesgo |
|---|---|---|---|
| Importar el extracto a mano | **Ya está** | — | Depende de que se suba |
| Archivo de pagos masivos desde el lote | Genera un CSV genérico | — | Falta el diseño que exige el banco |
| Agregador (Belvo, Prometeo y otros) | No implementado | Desde US$ 50–99 por mes | Algunos entran con las claves del homebanking: no usarlos |
| API Open Banking del banco | No disponible para cuentas como esta, según lo relevado | A confirmar | — |
| Robot que descarga del homebanking | Descartado | — | Frágil y compromete las claves |

**Recomendación:** pedir el diseño de Pagos Masivos (es lo que más tiempo ahorra) y seguir importando el extracto.

---

## 5. Google

| Servicio | Estado | Para qué | Requisitos y costo | Riesgo |
|---|---|---|---|---|
| **Drive** | **Ya está** (solo lectura): [conexion-google-drive.md](conexion-google-drive.md) | Importar facturas en PDF | OAuth ya configurado | El acceso vence o se revoca: hay que reconectar |
| **Calendar** | No implementado | Publicar vencimientos y fechas de cobro en un calendario | Permiso de escritura de calendario; el uso normal no tiene cargo | Los montos quedan a la vista de quien vea el calendario: usar uno aparte |
| **Gmail** | No implementado | Enviar OP y certificados de retención a proveedores; recordatorios de cobranza | Permiso solo de envío (`gmail.send`), que es «sensible» y no «restringido» | Un envío mal dirigido expone datos: mostrar destinatario y texto antes de enviar |

Si `itclickmedia.com` es Google Workspace, la app se puede marcar como **interna** y no necesita la verificación de
Google. Leer correo (permisos «restringidos») en cuentas externas exige verificación y evaluación de seguridad: no
se propone.

---

## Plan sugerido para enero

El orden va por lo que destraba más con menos dependencias. Los plazos dependen de cuándo lleguen los datos.

| Semana | Qué | Depende de |
|---|---|---|
| 1 (04–08/01) | Clave de la API válida y prueba real del asistente. Pedir el certificado de ARCA y el diseño de archivo a Credicoop. Confirmar el plan de Google | Ro, contadora, banco |
| 2 (11–15/01) | Padrón de ARCA. Envío de OP y retenciones por Gmail | Certificado |
| 3 (18–22/01) | Minutas desde transcripción (opción A). Archivo de pagos masivos | Clave de la API, diseño del banco |
| 4 (25–29/01) | WhatsApp: alta en Meta, flujo en n8n y OP propuesta en borrador | Verificación de Meta, número dedicado, túnel |
| Febrero | WSFEv1 en homologación y después producción. Calendar | Certificado, punto de venta web |

## Decisiones que hacen falta

1. ¿Qué número de teléfono se dedica a WhatsApp?
2. ¿Dónde va a correr ContaFlow: en la PC con un túnel o en un servidor?
3. ¿Qué plan de Google tiene la empresa?
4. ¿Se quiere emitir desde ContaFlow o seguir con el sistema actual?

---

## Fuentes (18/12/2026)

- WhatsApp: [Meta, precios](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) (página oficial a revisar), [KemenyStudio](https://kemenystudio.com/whatsapp-service-message-pricing), [Formbeep](https://formbeep.com/whatsapp-api-pricing/), [Twilio](https://www.twilio.com/en-us/whatsapp/pricing)
- n8n: [n8n, planes](https://n8n.io/plans), [Zapier](https://zapier.com/blog/n8n-pricing/)
- Meet: [API, artefactos](https://developers.google.com/workspace/meet/api/guides/artifacts), [ayuda de transcripciones](https://support.google.com/meet/answer/12849897)
- ARCA: [manual WSFEv1](https://www.arca.gob.ar/fe/ayuda/documentos/wsfev1-RG-4291.pdf), [catálogo de web services](https://www.afip.gob.ar/ws/documentacion/catalogo.asp)
- Google: [permisos de Gmail](https://developers.google.com/workspace/gmail/api/auth/scopes)
