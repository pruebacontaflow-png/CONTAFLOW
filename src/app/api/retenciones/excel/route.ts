/**
 * GET /api/retenciones/excel
 * Excel quincenal de retenciones para la contadora.
 * Columnas: Fecha factura · Neto · Bruto · Régimen · Alícuota · Retención · Fecha pago ·
 *           Proveedor · CUIT · N° Certificado · N° OP
 *
 * Query params:
 *   anio:     number (required)
 *   mes:      number (optional, 1-12)
 *   quincena: 1 | 2 (optional — 1=días 1-15, 2=días 16-31)
 *   desde:    YYYY-MM-DD (opcional, fecha de pago desde)
 *   hasta:    YYYY-MM-DD (opcional, fecha de pago hasta)
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { excelRetenciones } from "@/lib/retenciones-excel";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("quincena") ? Number(searchParams.get("quincena")) : null;
  const { buffer, sufijo } = await excelRetenciones({
    anio: Number(searchParams.get("anio") || new Date().getFullYear()),
    mes: searchParams.get("mes") ? Number(searchParams.get("mes")) : null,
    quincena: q === 1 || q === 2 ? q : null,
    desde: searchParams.get("desde") || null,
    hasta: searchParams.get("hasta") || null,
  });
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="retenciones-${sufijo}.xlsx"`,
    },
  });
}
