import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { generarPdfAcuerdo } from "@/lib/pdf/acuerdo";
import type { EmpresaInfo } from "@/lib/pdf/base";

export const dynamic = "force-dynamic";

async function param(clave: string, def: string): Promise<string> {
  const r: any = await db.get(`SELECT valor FROM parametros WHERE clave = ?`, [clave]);
  return r?.valor || def;
}

async function getEmpresa(): Promise<EmpresaInfo> {
  return {
    razonSocial: await param("empresa_razon_social", "IT CLICK VIDEO SA"),
    cuit:        await param("empresa_cuit",         "30-71475972-4"),
    domicilio:   await param("empresa_domicilio",    "Avda. del Libertador 6810-P.18"),
    localidad:   await param("empresa_localidad",    "C.A.B.A."),
    firmante:    await param("empresa_firmante",     "Lucas Jinkis"),
    cargo:       await param("empresa_firmante_cargo","Presidente"),
  };
}

/** Acuerdo comercial en PDF con el diseño de ContaFlow. Es la única descarga del acuerdo (no hay descarga en Word). */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return new NextResponse("No autorizado", { status: 401 });
  if ((session.user as any).role === "proveedor") return new NextResponse("No autorizado", { status: 403 });

  const a: any = await db.get(
    `SELECT a.*, c.razon_social AS cliente_nombre, c.cuit AS cliente_cuit, cm.nombre AS comercial_nombre
     FROM acuerdos_comerciales a
     LEFT JOIN clientes c ON c.id = a.cliente_id
     LEFT JOIN comerciales cm ON cm.id = a.comercial_id
     WHERE a.id = ?`, [params.id]);
  if (!a) return new NextResponse("Acuerdo no encontrado", { status: 404 });

  const bytes = await generarPdfAcuerdo({
    ...a,
    cliente: a.cliente_nombre || a.cliente_original || "",
    comercial: a.comercial_nombre || a.responsable || "",
  }, await getEmpresa());

  const nombre = `Acuerdo ${a.id} - ${String(a.campania || a.descripcion || "").replace(/[\\/:*?"<>|\r\n]/g, "").slice(0, 60)}.pdf`.trim();
  const disp = req.nextUrl.searchParams.get("descargar") ? "attachment" : "inline";
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disp}; filename="${nombre.replace(/[^\x20-\x7E]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(nombre)}`,
    },
  });
}
