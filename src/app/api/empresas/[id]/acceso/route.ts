import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { olvidarAccesos } from "@/lib/empresa-contexto";

async function admin() {
  const s = await getServerSession(authOptions);
  return (s?.user as any)?.role === "admin";
}

/** GET: usuarios del sistema y cuáles entran a esta empresa (sin filas en ningún lado = solo la empresa 1). */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  if (!(await admin())) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const id = Number(params.id);
  const usuarios = await db.all(
    `SELECT u.id, u.username, u.rol,
            CASE WHEN EXISTS (SELECT 1 FROM usuario_empresas WHERE usuario_id=u.id AND empresa_id=?) THEN 1
                 WHEN ?=1 AND NOT EXISTS (SELECT 1 FROM usuario_empresas WHERE usuario_id=u.id) THEN 1 ELSE 0 END AS acceso
     FROM usuarios u WHERE u.activo=1 AND u.rol IN ('admin','contador') ORDER BY u.username`, [id, id]);
  return NextResponse.json({ usuarios });
}

/**
 * PUT { usuario_ids }: define quién entra a la empresa. Un usuario sin ninguna fila entra a la empresa 1 (lo de antes de la multiempresa);
 * por eso, al darle otra empresa, primero se le deja escrita la 1, y no se puede dejar a nadie sin ninguna empresa.
 */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  if (!(await admin())) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const id = Number(params.id);
  const { usuario_ids } = await req.json();
  const nuevos = new Set<number>((Array.isArray(usuario_ids) ? usuario_ids : []).map(Number).filter((n: number) => n > 0));
  if (!(await db.get(`SELECT id FROM empresas WHERE id=?`, [id]))) return NextResponse.json({ error: "La empresa no existe" }, { status: 404 });
  const usuarios = await db.all(`SELECT id, username FROM usuarios WHERE activo=1 AND rol IN ('admin','contador')`);
  const filas = await db.all(`SELECT usuario_id, empresa_id FROM usuario_empresas`);
  const empresasDe = (uid: number) => { const e = new Set(filas.filter(f => Number(f.usuario_id) === uid).map(f => Number(f.empresa_id))); return e.size ? e : new Set([1]); };
  // Validación: nadie se queda sin empresa
  for (const u of usuarios) {
    const uid = Number(u.id), actuales = empresasDe(uid), despues = new Set(actuales);
    if (nuevos.has(uid)) despues.add(id); else despues.delete(id);
    if (!despues.size) return NextResponse.json({ error: `${u.username} se quedaría sin ninguna empresa: dale otra antes de sacarle esta` }, { status: 409 });
  }
  for (const u of usuarios) {
    const uid = Number(u.id), actuales = empresasDe(uid);
    for (const e of Array.from(actuales)) await db.run(`INSERT OR IGNORE INTO usuario_empresas (usuario_id, empresa_id) VALUES (?,?)`, [uid, e]); // deja escrito lo implícito
    if (nuevos.has(uid)) await db.run(`INSERT OR IGNORE INTO usuario_empresas (usuario_id, empresa_id) VALUES (?,?)`, [uid, id]);
    else await db.run(`DELETE FROM usuario_empresas WHERE usuario_id=? AND empresa_id=?`, [uid, id]);
  }
  olvidarAccesos();
  return NextResponse.json({ ok: true });
}
