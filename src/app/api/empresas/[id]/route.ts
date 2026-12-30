import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { olvidarAccesos } from "@/lib/empresa-contexto";
import { eliminarEmpresaVacia, ErrorEmpresa } from "@/lib/empresas";

async function admin() {
  const s = await getServerSession(authOptions);
  return (s?.user as any)?.role === "admin";
}

/** PUT: cambia el nombre o activa / desactiva una empresa (la 1 no se desactiva). */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  if (!(await admin())) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const id = Number(params.id);
  const { activa } = await req.json();
  if (activa !== undefined) {
    if (id === 1 && !activa) return NextResponse.json({ error: "La empresa 1 no se puede desactivar" }, { status: 409 });
    await db.run(`UPDATE empresas SET activa=? WHERE id=?`, [activa ? 1 : 0, id]);
    olvidarAccesos();
  }
  return NextResponse.json({ ok: true });
}

/** DELETE: elimina una empresa SIN movimientos (con datos solo se desactiva). */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  if (!(await admin())) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  try {
    const s = await getServerSession(authOptions);
    const r = await eliminarEmpresaVacia(Number(params.id), String((s?.user as any)?.name || ""));
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof ErrorEmpresa) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
