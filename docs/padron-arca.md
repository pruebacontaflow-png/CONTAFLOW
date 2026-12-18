# Consulta al padrón de ARCA por CUIT

## Estado

El alta de proveedor tiene el botón **Consultar ARCA**. Hoy valida el dígito verificador del CUIT, avisa que
falta el certificado y ofrece el enlace a la constancia de inscripción web, para cargar los datos a mano.
No completa nada solo: sin certificado no hay forma de probar la consulta.

El punto de enganche es `src/app/api/arca/padron/route.ts`.

## Qué hace falta (lo tiene que hacer quien tenga la clave fiscal de la empresa)

1. **Generar la clave privada y el pedido de certificado (CSR)** en la PC donde corre ContaFlow.
   El `serialNumber` es `CUIT` seguido del CUIT de la empresa, sin guiones.

   ```powershell
   openssl genrsa -out arca.key 2048
   ```

   ```powershell
   openssl req -new -key arca.key -subj "/C=AR/O=RAZON SOCIAL/CN=contaflow/serialNumber=CUIT XXXXXXXXXXX" -out arca.csr
   ```

2. Con clave fiscal, en **Administración de Certificados Digitales**, crear el alias y subir `arca.csr`.
   Descargar el certificado (`arca.crt`).
3. En **Administrador de Relaciones de Clave Fiscal**, asociar ese certificado al servicio
   **Consulta de constancia de inscripción** (`ws_sr_constancia_inscripcion`).
4. Guardar `arca.key` y `arca.crt` fuera del repositorio (`.gitignore` ya excluye `*.key`, `*.crt`, `*.pem`)
   e indicar las rutas en `.env.local`: `ARCA_CERT_PATH`, `ARCA_KEY_PATH`, `ARCA_CUIT`.

La clave privada no se comparte ni se manda por mail o chat.

## Qué falta programar cuando esté el certificado

1. **WSAA** (autenticación): armar el pedido de ticket, firmarlo con el certificado (CMS) y enviarlo a
   `https://wsaa.afip.gov.ar/ws/services/LoginCms`. El ticket dura 12 horas y hay que guardarlo.
2. **Padrón**: llamar `getPersona` en `https://aws.afip.gov.ar/sr-padron/webservices/personaServiceA5`.
3. Completar en el formulario: razón social, domicilio fiscal, condición frente a IVA y Ganancias.

Antes de producción conviene probar en homologación. Confirmar direcciones y nombres de servicio en la
documentación vigente de ARCA.

El mismo certificado sirve después para la emisión de CAE (WSFEv1); ver `docs/integraciones.md`.
