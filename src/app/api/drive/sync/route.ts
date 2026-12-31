/**
 * POST /api/drive/sync — botón "Sincronizar ahora".
 * Body: { tarea?: "facturas" | "comprobantes" | "documentos" | "todo", forzar?: boolean }
 * "forzar" corre aunque el interruptor de la tarea esté apagado (la pantalla pide confirmación antes).
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { correrFacturasDrive } from "@/lib/drive-sync";
import { correrComprobantesDrive } from "@/lib/comprobantes-pago";
import { correrDocumentosDrive } from "@/lib/drive-documentos";

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const tarea = body.tarea || "todo";
  const usuario = (session.user as any).name || (session.user as any).email || "manual";
  const out: any = {};
  if (tarea === "facturas" || tarea === "todo") out.facturas = await correrFacturasDrive({ disparo: "manual", usuario, forzar: !!body.forzar });
  if (tarea === "comprobantes" || tarea === "todo") out.comprobantes = await correrComprobantesDrive({ disparo: "manual", usuario, forzar: !!body.forzar });
  if (tarea === "documentos" || tarea === "todo") out.documentos = await correrDocumentosDrive({ disparo: "manual", usuario, forzar: !!body.forzar });
  return NextResponse.json(out);
}
