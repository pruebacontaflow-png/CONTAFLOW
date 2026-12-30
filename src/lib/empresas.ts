/**
 * Registro de empresas (Etapa 11, bloque 10). Ver docs/multiempresa.md.
 * La empresa 1 (IT Click Video S.A.) es la base original; cada empresa nueva tiene su propia base y su propia carpeta de archivos.
 */
import fs from "fs";
import path from "path";
import db, { cerrarEmpresa } from "@/lib/db";
import { raizDe, conEmpresa, olvidarAccesos, EMPRESA_MAESTRA } from "@/lib/empresa-contexto";
import { cuitValido } from "@/lib/cuit";

const formatearCuit = (c: string) => { const d = String(c || "").replace(/\D/g, ""); return d.length === 11 ? `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}` : String(c || "").trim(); };

export class ErrorEmpresa extends Error {
  status: number;
  constructor(m: string, status = 400) { super(m); this.status = status; }
}

export async function listarEmpresas(soloActivas = false) {
  return db.all(`SELECT id, nombre, cuit, activa, creada_en, creada_por FROM empresas ${soloActivas ? "WHERE activa=1" : ""} ORDER BY id`);
}

export async function empresasDeUsuario(userId: number, esAdminTodas = false) {
  if (esAdminTodas) return listarEmpresas(true);
  return db.all(
    `SELECT e.id, e.nombre, e.cuit FROM empresas e WHERE e.activa=1 AND (e.id IN (SELECT empresa_id FROM usuario_empresas WHERE usuario_id=?)
       OR (e.id=1 AND NOT EXISTS (SELECT 1 FROM usuario_empresas WHERE usuario_id=?))) ORDER BY e.id`, [Number(userId), Number(userId)]);
}

/** Crea la empresa: fila en el registro, base propia con su esquema, carpetas de archivos y los datos de la empresa para PDFs y asientos. */
export async function crearEmpresa(p: { nombre: string; cuit: string; usuario: string; usuarioId?: number }): Promise<number> {
  const nombre = String(p.nombre || "").trim().replace(/\s+/g, " ");
  if (!nombre) throw new ErrorEmpresa("Escribí la razón social de la empresa");
  if (nombre.length > 120) throw new ErrorEmpresa("La razón social es demasiado larga");
  const cuit = formatearCuit(p.cuit);
  if (!cuitValido(cuit)) throw new ErrorEmpresa("El CUIT no es válido");
  if (await db.get(`SELECT id FROM empresas WHERE replace(cuit,'-','')=?`, [cuit.replace(/\D/g, "")])) throw new ErrorEmpresa("Ya hay una empresa con ese CUIT", 409);
  // El número de una empresa eliminada no se reutiliza (su carpeta puede seguir en disco hasta reiniciar la aplicación)
  const mx: any = await db.get(`SELECT MAX(m) AS m FROM (SELECT MAX(id) AS m FROM empresas UNION ALL SELECT MAX(id) FROM empresas_eliminadas)`);
  let id = Number(mx?.m || 1) + 1;
  // Nunca se adopta una carpeta que ya existe (por ejemplo, de una base maestra restaurada de un backup viejo): se pasa al siguiente número libre
  while (fs.existsSync(raizDe(id))) id++;
  await db.run(`INSERT INTO empresas (id, nombre, cuit, creada_por) VALUES (?,?,?,?)`, [id, nombre, cuit, p.usuario]);
  try {
    fs.mkdirSync(path.join(raizDe(id), "facturas-pdf"), { recursive: true });
    fs.mkdirSync(path.join(raizDe(id), "datos"), { recursive: true });
    // Primer uso de la base nueva: crea el esquema. Razón social y CUIT salen de acá en los PDF, los asientos y la lectura de facturas.
    await conEmpresa(id, async () => {
      await db.run(`INSERT OR REPLACE INTO parametros (clave,valor,descripcion) VALUES ('empresa_razon_social',?,'Razón social de la empresa (PDF y asientos)')`, [nombre]);
      await db.run(`INSERT OR REPLACE INTO parametros (clave,valor,descripcion) VALUES ('empresa_cuit',?,'CUIT de la empresa (PDF, asientos y lectura de facturas)')`, [cuit]);
    });
  } catch (e) {
    await db.run(`DELETE FROM empresas WHERE id=?`, [id]);
    throw e;
  }
  if (p.usuarioId) {
    // Sin filas, un usuario entra solo a la empresa 1: antes de darle la nueva se deja escrita la 1 para que no la pierda
    if (!(await db.get(`SELECT 1 AS x FROM usuario_empresas WHERE usuario_id=?`, [Number(p.usuarioId)]))) await db.run(`INSERT OR IGNORE INTO usuario_empresas (usuario_id, empresa_id) VALUES (?,1)`, [Number(p.usuarioId)]);
    await db.run(`INSERT OR IGNORE INTO usuario_empresas (usuario_id, empresa_id) VALUES (?,?)`, [Number(p.usuarioId), id]);
  }
  olvidarAccesos();
  return id;
}

/** ¿La empresa tiene datos cargados? (facturas, asientos, recibos, órdenes de pago, proveedores, clientes, bancos). Solo las vacías se pueden eliminar. */
export async function empresaTieneMovimientos(id: number): Promise<boolean> {
  return conEmpresa(id, async () => {
    for (const t of ["facturas_recibidas", "facturas_emitidas", "asientos", "recibos_cobro", "ordenes_pago", "extractos_bancarios", "proveedores", "clientes", "cuentas_bancarias"]) {
      const f = await db.get(`SELECT COUNT(*) AS n FROM ${t}`);
      if (Number(f?.n) > 0) return true;
    }
    return false;
  });
}

/** Elimina una empresa vacía: su registro, sus accesos, su base y su carpeta. La empresa 1 nunca. */
export async function eliminarEmpresaVacia(id: number, usuario = ""): Promise<{ carpetaBorrada: boolean }> {
  if (id === EMPRESA_MAESTRA) throw new ErrorEmpresa("La empresa 1 (IT Click Video S.A.) no se puede eliminar", 409);
  const e: any = await db.get(`SELECT id, nombre, cuit FROM empresas WHERE id=?`, [id]);
  if (!e) throw new ErrorEmpresa("La empresa no existe", 404);
  if (await empresaTieneMovimientos(id)) throw new ErrorEmpresa("La empresa tiene datos cargados: no se elimina, se desactiva", 409);
  cerrarEmpresa(id);
  await db.run(`INSERT OR REPLACE INTO empresas_eliminadas (id, nombre, cuit, eliminada_por) VALUES (?,?,?,?)`, [id, e.nombre, e.cuit, usuario]);
  await db.run(`DELETE FROM usuario_empresas WHERE empresa_id=?`, [id]);
  await db.run(`DELETE FROM empresas WHERE id=?`, [id]);
  // Ya no se puede abrir ni elegir. El archivo se borra ahora si el sistema lo permite; si no (Windows), al reiniciar la aplicación.
  let carpetaBorrada = false;
  try { fs.rmSync(raizDe(id), { recursive: true, force: true }); carpetaBorrada = true; } catch { /* queda pendiente */ }
  if (carpetaBorrada) await db.run(`UPDATE empresas_eliminadas SET carpeta_borrada=1 WHERE id=?`, [id]);
  olvidarAccesos();
  return { carpetaBorrada };
}
