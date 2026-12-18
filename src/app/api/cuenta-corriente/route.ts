/**
 * GET /api/cuenta-corriente?tipo=proveedor|cliente
 * Cuenta corriente por comprobante: saldo = facturas − notas de crédito − pagos (OP) o cobros (recibos).
 * Las OP y los recibos no son deuda: se muestran como lo que canceló cada comprobante.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { cuentaCorriente } from "@/lib/cuenta-corriente";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const esCliente = new URL(req.url).searchParams.get("tipo") === "cliente";

  return NextResponse.json(await cuentaCorriente(esCliente));
}
