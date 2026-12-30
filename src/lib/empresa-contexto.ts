/**
 * Empresa activa de cada solicitud (Etapa 11, bloque 10 · multiempresa). Ver docs/multiempresa.md.
 *
 * Una base de datos por empresa. La empresa 1 es IT Click Video S.A. (contaflow.db) y es la «maestra»: guarda el registro de empresas y los usuarios.
 * La empresa activa sale, en este orden, de:
 *   1. conEmpresa(id, fn): lo usan scripts y tareas programadas;
 *   2. la sesión del usuario (token firmado de next-auth: solo trae las empresas a las que tiene acceso);
 *   3. el encabezado x-empresa-id, SOLO en las llamadas sin sesión que ya se autentican con clave de API (tarea de las 00:00, n8n, ingesta);
 *   4. la variable CONTAFLOW_EMPRESA (scripts) o la empresa 1.
 */
import { AsyncLocalStorage } from "async_hooks";
import path from "path";
import { cookies, headers } from "next/headers";
import { decode } from "next-auth/jwt";

export const EMPRESA_MAESTRA = 1;
const forzada = new AsyncLocalStorage<number>();

/** Ejecuta fn con una empresa fija (scripts, tareas programadas, pruebas). */
export function conEmpresa<T>(id: number, fn: () => Promise<T>): Promise<T> {
  return forzada.run(validarId(id), fn);
}

export function validarId(id: any): number {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1 || n > 100000) throw new Error("Empresa inválida");
  return n;
}

const NOMBRES_COOKIE = ["__Secure-next-auth.session-token", "next-auth.session-token"];
const accesos = new Map<number, { hasta: number; ids: number[] }>();
// Sesión ya leída (el token es el mismo en cientos de consultas de una pantalla): 15 s de memoria; el acceso a la empresa se vuelve a validar igual
const tokens = new Map<string, { hasta: number; userId: number; activa: number }>();

/** Empresas activas a las que entra un usuario HOY (se consulta la base maestra, con 15 s de caché): quitar un acceso rige enseguida, no cuando vence la sesión. Sin filas entra solo a la empresa 1. */
export async function empresasVigentes(userId: number): Promise<number[]> {
  const c = accesos.get(userId);
  if (c && c.hasta > Date.now()) return c.ids;
  const { default: db } = await import("./db");
  const filas = await db.all(
    `SELECT ue.empresa_id AS id FROM usuario_empresas ue JOIN empresas e ON e.id=ue.empresa_id WHERE ue.usuario_id=? AND e.activa=1 ORDER BY ue.empresa_id`, [userId]);
  const ids = filas.map(f => Number(f.id));
  const r = ids.length ? ids : [EMPRESA_MAESTRA];
  if (accesos.size > 500) accesos.clear();
  accesos.set(userId, { hasta: Date.now() + 15000, ids: r });
  return r;
}
export function olvidarAccesos() { accesos.clear(); }

/** Id de la empresa activa para lo que se esté ejecutando ahora. */
export async function empresaActualId(): Promise<number> {
  const f = forzada.getStore();
  if (f) return f;
  const porDefecto = process.env.CONTAFLOW_EMPRESA ? validarId(process.env.CONTAFLOW_EMPRESA) : EMPRESA_MAESTRA;
  let jar: ReturnType<typeof cookies>, cab: ReturnType<typeof headers>;
  try { jar = cookies(); cab = headers(); } catch { return porDefecto; } // fuera de una solicitud web (scripts)
  const token = NOMBRES_COOKIE.map(n => jar.get(n)?.value).find(Boolean);
  if (token) {
    try {
      let m = tokens.get(token);
      if (!m || m.hasta < Date.now()) {
        const t: any = await decode({ token, secret: String(process.env.NEXTAUTH_SECRET) });
        if (!t?.userId) return EMPRESA_MAESTRA;
        if (tokens.size > 200) tokens.clear();
        m = { hasta: Date.now() + 15000, userId: Number(t.userId), activa: Number(t.empresaActiva) || EMPRESA_MAESTRA };
        tokens.set(token, m);
      }
      // La empresa elegida en la sesión solo vale si el usuario todavía tiene acceso a ella
      const vigentes = await empresasVigentes(m.userId);
      return vigentes.includes(m.activa) ? m.activa : vigentes[0];
    } catch { /* token inválido: se trata como sin sesión */ }
    return EMPRESA_MAESTRA; // sesión que no se pudo leer: nunca cae en otra empresa
  }
  const h = Number(cab.get("x-empresa-id"));
  return Number.isInteger(h) && h >= 1 ? h : porDefecto;
}

/** Archivo de la base de datos de una empresa. */
export function archivoDb(id: number): string {
  if (id === EMPRESA_MAESTRA) return process.env.CONTAFLOW_DB ? path.resolve(process.env.CONTAFLOW_DB) : path.resolve(process.cwd(), "contaflow.db");
  return path.resolve(process.cwd(), "datos", "empresas", `e${validarId(id)}`, "contaflow.db");
}

/** Carpeta raíz de archivos de una empresa: ahí viven su facturas-pdf/ y su datos/. La empresa 1 usa la raíz del proyecto, como siempre. */
export function raizDe(id: number): string {
  return id === EMPRESA_MAESTRA ? process.cwd() : path.resolve(process.cwd(), "datos", "empresas", `e${validarId(id)}`);
}

/** Carpeta raíz de archivos de la empresa activa (reemplaza a process.cwd() en todo lo que lee o escribe archivos de la empresa). */
export async function raizEmpresa(): Promise<string> {
  return raizDe(await empresaActualId());
}
