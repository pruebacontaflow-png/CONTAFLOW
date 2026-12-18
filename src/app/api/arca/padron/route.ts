import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { cuitValido } from "@/lib/cuit";

const CONSTANCIA_URL = "https://seti.afip.gob.ar/padron-puc-constancia-internet/ConsultaConstanciaAction.do";

/** Consulta al padrón de ARCA por CUIT. Falta el certificado: ver docs/padron-arca.md. */
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const cuit = new URL(req.url).searchParams.get("cuit") || "";
  if (!cuitValido(cuit)) return NextResponse.json({ error: "El CUIT no es válido (revisá el dígito verificador)" }, { status: 400 });
  return NextResponse.json(
    { error: "La consulta automática al padrón todavía no está conectada: falta el certificado de ARCA (ver docs/padron-arca.md). Podés ver la constancia en la web de ARCA y cargar los datos a mano.", constancia: CONSTANCIA_URL },
    { status: 501 },
  );
}
