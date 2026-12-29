/**
 * Configuración de las tareas automáticas (solo admin).
 * PUT { clave, activa?, modo? }          → interruptor y modo (borrador / envío) de una tarea
 * PUT { parametro, valor }               → modelo de Claude, confianza mínima, prefijo de cargada (lista cerrada)
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { setParam } from "@/lib/automatizaciones";
import { audit } from "@/lib/audit";

const PARAMETROS_EDITABLES = ["claude_modelo_extraccion", "claude_confianza_minima", "drive_prefijo_cargado"];

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const body = await req.json();
  const quien = (session.user as any).name || (session.user as any).email || "";
  if (body.parametro) {
    if (!PARAMETROS_EDITABLES.includes(body.parametro)) return NextResponse.json({ error: "Parámetro no editable" }, { status: 400 });
    const v = String(body.valor ?? "");
    if (body.parametro === "claude_confianza_minima" && !(Number(v) > 0 && Number(v) <= 1)) return NextResponse.json({ error: "La confianza mínima va entre 0 y 1" }, { status: 400 });
    if (body.parametro === "claude_modelo_extraccion" && !/^[\w.\-]+$/.test(v)) return NextResponse.json({ error: "Modelo inválido" }, { status: 400 });
    if (body.parametro === "drive_prefijo_cargado" && !/^\s*CXP\s*-/i.test(v)) return NextResponse.json({ error: "El prefijo tiene que empezar con CXP- o CXP -" }, { status: 400 });
    await setParam(body.parametro, v);
    return NextResponse.json({ ok: true });
  }
  const a = await db.get(`SELECT clave, activa, modo FROM automatizaciones WHERE clave=?`, [body.clave]);
  if (!a) return NextResponse.json({ error: "Tarea inexistente" }, { status: 404 });
  const activa = body.activa === undefined ? Number(a.activa) : body.activa ? 1 : 0;
  const modo = body.modo === undefined ? String(a.modo) : body.modo === "envio" ? "envio" : "borrador";
  await db.run(`UPDATE automatizaciones SET activa=?, modo=?, actualizada_por=?, actualizada_en=datetime('now','localtime') WHERE clave=?`, [activa, modo, quien, body.clave]);
  await audit(quien, activa ? "ACTIVAR_AUTOMATIZACION" : "APAGAR_AUTOMATIZACION", `automatizacion:${body.clave}`, null, { activa: Number(a.activa), modo: a.modo }, { activa, modo });
  return NextResponse.json({ ok: true, activa, modo });
}
