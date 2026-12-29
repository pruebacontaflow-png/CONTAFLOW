import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { armarPeriodo, resumenClientes, detalleCliente, detalleProyecto } from "@/lib/comercial-clientes";

export const dynamic = "force-dynamic";

/** Clientes comerciales: proyectado (acuerdos y planilla) vs real (facturado y cobrado), gastos comerciales y saldo, por período.
 *  ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD  ·  &detalle=c12 (cliente) | &proyecto=Mendoza (planilla) para el detalle al hacer clic. */
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role === "proveedor") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  try {
    const q = req.nextUrl.searchParams;
    const p = armarPeriodo(q.get("desde"), q.get("hasta"));
    const detalle = q.get("detalle"), proyecto = q.get("proyecto");
    if (detalle) return NextResponse.json({ periodo: p, ...(await detalleCliente(detalle, p)) });
    if (proyecto) return NextResponse.json({ periodo: p, ...(await detalleProyecto(proyecto, p)) });
    return NextResponse.json(await resumenClientes(p));
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
