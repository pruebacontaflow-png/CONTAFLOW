# Multiempresa en ContaFlow (Etapa 11, bloque 10 · punto 20 de la reunión del 29/12/2026)

Estado: plan escrito el 30/12/2026, **antes** de tocar nada. Backup completo previo: `backups/contaflow-etapa11-bloque10-multiempresa-2026-12-30-00-36.db`.
El trabajo está en la rama `mejora/multiempresa`; solo se pasa a `master` si queda 100 % separado (ver «Qué quedó probado»).

## 1. Opción elegida: **una base de datos por empresa**

Las dos opciones eran (a) agregar `empresa_id` a todas las tablas o (b) una base por empresa. Se elige **(b)**.

| | (a) `empresa_id` en todas las tablas | (b) una base por empresa (elegida) |
|---|---|---|
| Datos de IT Click | hay que migrar unas 70 tablas y revisar unas 850 consultas | **no se toca ni un dato**: `contaflow.db` sigue siendo la empresa 1 |
| Riesgo de mezclar datos | una consulta sin `WHERE empresa_id` muestra datos de otra empresa | **imposible**: cada empresa abre su propio archivo |
| Restricciones únicas (`cuit` del proveedor, número de factura, código de cuenta) | chocan entre empresas (el mismo proveedor en dos empresas) | cada empresa tiene las suyas |
| Backup / restauración / baja de una empresa | hay que filtrar por empresa | se copia o se borra un archivo |
| Volver atrás | revertir una migración de todas las tablas | borrar la rama o dos tablas auxiliares |
| Costo | muy alto y arriesgado antes del cierre contable | bajo: el acceso a la base ya pasa por un único módulo (`src/lib/db.ts`) |

Se pierde: reportes que sumen varias empresas a la vez (no se pidieron).

## 2. Cómo funciona

- **Empresa 1 = IT Click Video S.A.** (CUIT 30-71475972-4): `contaflow.db` (o `CONTAFLOW_DB`), con todos sus datos, sin cambios.
- **Empresas nuevas:** `datos/empresas/e<N>/contaflow.db` (base propia, con el mismo esquema, que se crea sola la primera vez que se usa) y carpeta propia `datos/empresas/e<N>/` con **sus** `facturas-pdf/` y `datos/` (legajos, token de Drive, firmas). Las rutas guardadas en la base (`facturas-pdf/...`) se resuelven contra la carpeta de la empresa elegida, así que el PDF de una empresa no se puede abrir desde otra.
- **Registro** (en la base de la empresa 1, que hace de «maestra»): tabla `empresas` (id, nombre, cuit, archivo, activa) y tabla `usuario_empresas` (a qué empresas entra cada usuario). Los **usuarios son uno solo para todo el sistema** (tabla `usuarios` de la maestra): un usuario con acceso a varias empresas entra una vez y cambia de empresa con el selector. Un usuario sin filas en `usuario_empresas` entra solo a la empresa 1 (nada cambia para los usuarios de hoy).
- **Empresa activa:** va dentro de la sesión (el token firmado de next-auth): `empresas` (las que puede usar) y `empresaActiva`. El selector (arriba de «Inicio» en el menú lateral) pide el cambio con `update()` y el servidor **solo lo acepta si la empresa está en la lista del usuario**. No hay forma de elegir una empresa ajena con una cookie o un parámetro.
- **Acceso a datos:** `db.get / all / run` (el único camino a la base) abre el archivo de la empresa activa de la solicitud. Las tablas `usuarios`, `usuario_empresas` y `empresas` van **siempre** a la maestra. Los scripts y tareas programadas usan `CONTAFLOW_EMPRESA` (por defecto 1) o `conEmpresa(id, fn)`.
- **Datos de la empresa en PDFs y asientos:** razón social y CUIT salen de `parametros` (`empresa_razon_social`, `empresa_cuit`) de **la base de cada empresa**, que se cargan al crearla; el plan de cuentas, los asientos, las cuentas bancarias, los parámetros de Drive y el resto de la configuración también son de cada base.
- **Tareas automáticas** (Drive a las 00:00, mails): recorren todas las empresas activas, cada una con su base, su carpeta y su configuración (interruptores propios, todos apagados al crear la empresa).

## 3. Migración

No hay migración de datos. Al arrancar la app: se crean (si no existen) las tablas `empresas` y `usuario_empresas` en la maestra y se agrega la fila de la empresa 1. Es incremental, repetible y no modifica ninguna tabla existente. Para crear una empresa: pantalla **Configuración → Empresas** (solo administrador): nombre y CUIT; crea la base y la carpeta, siembra la razón social y el CUIT y da acceso al usuario que la creó.

## 4. Cómo se vuelve atrás

1. **Antes de cualquier cosa:** el backup completo de arriba.
2. Si algo sale mal con el código: `git checkout master` (la rama `mejora/multiempresa` no toca `master` hasta que se apruebe).
3. Si ya se mergeó: revertir el commit; las dos tablas nuevas de la maestra son inofensivas (`DROP TABLE empresas; DROP TABLE usuario_empresas;`). Los datos de IT Click nunca se movieron, así que no hay nada que restaurar.
4. Una empresa de prueba se elimina borrando su fila de `empresas` y su carpeta `datos/empresas/e<N>/`.

## 5. Qué se verifica (prueba pedida por Ro)

1. Después de migrar, `node scripts/etapa10/f-control.mjs` y `node scripts/run-controles.mjs` dan exactamente lo mismo que antes (10 ✅ / 11 🔴; los mismos saldos).
2. Se crea una empresa de prueba vacía y se comprueba que **no ve nada de IT Click**: facturas, proveedores, clientes, bancos, asientos, plan de cuentas, PDF y archivos de Drive.
3. Lo que se carga en la empresa de prueba (un proveedor, una factura con su PDF, un asiento) **no aparece en IT Click**.
4. Un usuario sin acceso a la empresa de prueba no puede elegirla.
5. Se borra la empresa de prueba y su carpeta.

## 6. Qué quedó probado y qué no

(Se completa al terminar; ver abajo.)
