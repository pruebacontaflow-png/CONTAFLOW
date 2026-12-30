import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { empresasDeUsuario, listarEmpresas, crearEmpresa, ErrorEmpresa } from "@/lib/empresas";
import { empresaActualId } from "@/lib/empresa-contexto";

/** GET: las empresas a las que entra el usuario (para el selector) y la activa. Con ?todas=1 (admin) trae todas, con su estado. */
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const u: any = session.user;
  const activa = await empresaActualId();
  if (new URL(req.url).searchParams.get("todas") === "1") {
    if (u.role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    return NextResponse.json({ activa, empresas: await listarEmpresas() });
  }
  // Solo las empresas de su sesión (las que el token firmado dice que puede usar)
  const permitidas: number[] = Array.isArray(u.empresas) ? u.empresas.map(Number) : [1];
  const todas = await empresasDeUsuario(Number(u.id));
  return NextResponse.json({ activa, empresas: todas.filter((e: any) => permitidas.includes(Number(e.id))) });
}

/** POST: crea una empresa (solo administrador). El que la crea queda con acceso. */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const u: any = session?.user;
  if (!u || u.role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const { nombre, cuit } = await req.json();
  try {
    const id = await crearEmpresa({ nombre, cuit, usuario: u.name || "", usuarioId: Number(u.id) });
    return NextResponse.json({ id }, { status: 201 });
  } catch (e) {
    if (e instanceof ErrorEmpresa) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
