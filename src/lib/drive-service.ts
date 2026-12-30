/**
 * Acceso al Drive. Hay dos "backends" con la misma interfaz:
 *  - Google Drive (cuenta info@itclickmedia.com), el de producción.
 *  - Carpeta local de prueba (parámetro drive_modo_prueba_ruta), para probar el flujo completo sin tocar el Drive real.
 * Credenciales: GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET en .env.local. El token queda en datos/drive-token.json (no va a git).
 * Para renombrar y crear carpetas hace falta permiso de escritura (scope "drive"); con "drive.readonly" solo se puede leer.
 */
import { google } from "googleapis";
import fs from "fs";
import path from "path";
import db from "@/lib/db";
import { raizEmpresa, empresaActualId, conEmpresa } from "@/lib/empresa-contexto";

/** Cada empresa tiene su propio token de Drive (datos/drive-token.json dentro de su carpeta). */
async function tokenPath(): Promise<string> { return path.join(await raizEmpresa(), "datos", "drive-token.json"); }
export const SCOPE_ESCRITURA = "https://www.googleapis.com/auth/drive";
export const SCOPE_LECTURA = "https://www.googleapis.com/auth/drive.readonly";
const SCOPES = [SCOPE_ESCRITURA];
export const MIME_CARPETA = "application/vnd.google-apps.folder";

export function getOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI || "http://localhost:3000/api/drive/callback"
  );
}

export async function getAuthUrl(): Promise<string> {
  // La cuenta sugerida (GOOGLE_ACCOUNT_HINT) es la de IT Click: las otras empresas eligen su propia cuenta de Google
  const sugerida = (await empresaActualId()) === 1 ? (process.env.GOOGLE_ACCOUNT_HINT || "") : "";
  return getOAuthClient().generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    prompt: "consent",
    login_hint: sugerida,
  });
}

export async function tokenExists(): Promise<boolean> { return fs.existsSync(await tokenPath()); }

export async function loadToken(): Promise<any | null> {
  try { const p = await tokenPath(); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf-8")) : null; } catch { return null; }
}

export async function saveToken(token: any): Promise<void> {
  const p = await tokenPath();
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(p, JSON.stringify(token, null, 2));
}

export async function deleteToken(): Promise<void> { const p = await tokenPath(); if (fs.existsSync(p)) fs.unlinkSync(p); }

/** ¿El token guardado permite escribir (renombrar, crear carpetas)? */
export async function tokenPermiteEscribir(): Promise<boolean> {
  const t = await loadToken();
  const sc = String(t?.scope || "");
  return sc.split(/\s+/).includes(SCOPE_ESCRITURA);
}

export async function getAuthenticatedClient() {
  const token = await loadToken();
  if (!token) throw new Error("No hay token de Google Drive. Conectá la cuenta primero.");
  const oauth2 = getOAuthClient();
  oauth2.setCredentials(token);
  // El cliente se creó dentro de la empresa activa: se fija su carpeta para que el token renovado se guarde en la misma empresa
  const empresa = await empresaActualId();
  oauth2.on("tokens", (nuevo) => { void conEmpresa(empresa, async () => saveToken({ ...(await loadToken()), ...nuevo })); });
  return oauth2;
}

// ───────────────────────────── Interfaz común ─────────────────────────────

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  createdTime?: string;
  parentId?: string;
  webViewLink?: string;
  size?: number;
}

export interface DriveBackend {
  tipo: "google" | "local";
  listarCarpetas(parentId: string): Promise<DriveItem[]>;
  listarArchivos(carpetaId: string): Promise<DriveItem[]>;
  descargar(id: string): Promise<Buffer>;
  /** Devuelve el id del archivo después de renombrarlo (en Drive no cambia; en la carpeta de prueba el id es la ruta y sí cambia) */
  renombrar(id: string, nuevoNombre: string): Promise<string>;
  crearCarpeta(parentId: string, nombre: string): Promise<DriveItem>;
  mover(id: string, origenId: string, destinoId: string): Promise<void>;
  info(id: string): Promise<DriveItem>;
}

// ───────────────────────────── Google Drive ─────────────────────────────

const CAMPOS = "id,name,mimeType,modifiedTime,createdTime,parents,webViewLink,size";
const aItem = (f: any): DriveItem => ({
  id: String(f.id), name: String(f.name), mimeType: String(f.mimeType || ""),
  modifiedTime: f.modifiedTime, createdTime: f.createdTime, parentId: (f.parents || [])[0],
  webViewLink: f.webViewLink, size: f.size ? Number(f.size) : undefined,
});

function googleBackend(): DriveBackend {
  const clienteDrive = async () => google.drive({ version: "v3", auth: await getAuthenticatedClient() });
  const listar = async (q: string): Promise<DriveItem[]> => {
    const drive = await clienteDrive();
    const out: DriveItem[] = [];
    let pageToken: string | undefined;
    do {
      const r: any = await drive.files.list({
        q, fields: `nextPageToken, files(${CAMPOS})`, pageSize: 200, pageToken,
        orderBy: "name", supportsAllDrives: true, includeItemsFromAllDrives: true,
      });
      for (const f of r.data.files || []) out.push(aItem(f));
      pageToken = r.data.nextPageToken || undefined;
    } while (pageToken);
    return out;
  };
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  return {
    tipo: "google",
    listarCarpetas: (p) => listar(`'${esc(p)}' in parents and mimeType='${MIME_CARPETA}' and trashed=false`),
    listarArchivos: (p) => listar(`'${esc(p)}' in parents and mimeType!='${MIME_CARPETA}' and trashed=false`),
    async descargar(id) {
      const drive = await clienteDrive();
      const r = await drive.files.get({ fileId: id, alt: "media", supportsAllDrives: true }, { responseType: "arraybuffer" });
      return Buffer.from(r.data as ArrayBuffer);
    },
    async renombrar(id, nombre) {
      const drive = await clienteDrive();
      await drive.files.update({ fileId: id, requestBody: { name: nombre }, supportsAllDrives: true, fields: "id" });
      return id;
    },
    async crearCarpeta(parentId, nombre) {
      const drive = await clienteDrive();
      const r = await drive.files.create({ requestBody: { name: nombre, mimeType: MIME_CARPETA, parents: [parentId] }, supportsAllDrives: true, fields: CAMPOS });
      return aItem(r.data);
    },
    async mover(id, origenId, destinoId) {
      const drive = await clienteDrive();
      await drive.files.update({ fileId: id, addParents: destinoId, removeParents: origenId, supportsAllDrives: true, fields: "id" });
    },
    async info(id) {
      const drive = await clienteDrive();
      const r = await drive.files.get({ fileId: id, fields: CAMPOS, supportsAllDrives: true });
      return aItem(r.data);
    },
  };
}

// ───────────────────────────── Carpeta local (pruebas) ─────────────────────────────

function localBackend(): DriveBackend {
  const mimeDe = (n: string) => {
    const e = path.extname(n).toLowerCase();
    return e === ".pdf" ? "application/pdf" : e === ".png" ? "image/png" : (e === ".jpg" || e === ".jpeg") ? "image/jpeg" : "application/octet-stream";
  };
  const item = (p: string): DriveItem => {
    const st = fs.statSync(p);
    return { id: p, name: path.basename(p), mimeType: st.isDirectory() ? MIME_CARPETA : mimeDe(p), modifiedTime: st.mtime.toISOString(), createdTime: st.birthtime.toISOString(), parentId: path.dirname(p), size: st.size };
  };
  const hijos = (dir: string) => fs.readdirSync(dir).map(n => path.join(dir, n));
  return {
    tipo: "local",
    async listarCarpetas(p) { return hijos(p).filter(x => fs.statSync(x).isDirectory()).map(item); },
    async listarArchivos(p) { return hijos(p).filter(x => fs.statSync(x).isFile() && !x.endsWith(".extraccion.json")).map(item); },
    async descargar(id) { return fs.readFileSync(id); },
    async renombrar(id, nombre) {
      const nuevo = path.join(path.dirname(id), nombre);
      fs.renameSync(id, nuevo);
      if (fs.existsSync(id + ".extraccion.json")) fs.renameSync(id + ".extraccion.json", nuevo + ".extraccion.json");
      return nuevo;
    },
    async crearCarpeta(p, nombre) { const d = path.join(p, nombre); fs.mkdirSync(d, { recursive: true }); return item(d); },
    async mover(id, _o, destino) { const nuevo = path.join(destino, path.basename(id)); fs.renameSync(id, nuevo); },
    async info(id) { return item(id); },
  };
}

/** Backend a usar: la carpeta local de prueba si está configurada, si no el Drive real. */
export async function getBackend(): Promise<DriveBackend> {
  const r = await db.get(`SELECT valor FROM parametros WHERE clave='drive_modo_prueba_ruta'`);
  if (r?.valor && String(r.valor).trim()) return localBackend();
  if (!(await tokenExists())) throw new Error("Google Drive no está conectado. Conectá la cuenta de Google de esta empresa en Configuración → Google Drive.");
  return googleBackend();
}

export async function listFolders(parentId?: string): Promise<{ id: string; name: string }[]> {
  const b = await getBackend();
  return (await b.listarCarpetas(parentId || (b.tipo === "local" ? String((await db.get(`SELECT valor FROM parametros WHERE clave='drive_modo_prueba_ruta'`))?.valor) : "root"))).map(f => ({ id: f.id, name: f.name }));
}

/** Prueba real de conexión (una llamada liviana). Devuelve el mail de la cuenta conectada. */
export async function probarConexionDrive(): Promise<{ ok: boolean; cuenta?: string; error?: string }> {
  try {
    const drive = google.drive({ version: "v3", auth: await getAuthenticatedClient() });
    const r = await drive.about.get({ fields: "user(emailAddress)" });
    return { ok: true, cuenta: r.data.user?.emailAddress || "" };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e).slice(0, 200) };
  }
}

/** Id de carpeta a partir de un link de Drive (https://drive.google.com/drive/folders/<id>?...) o del id suelto */
export function idDeCarpeta(textoOLink: string): string {
  const m = String(textoOLink || "").match(/folders\/([\w-]+)/);
  return m ? m[1] : String(textoOLink || "").trim();
}
