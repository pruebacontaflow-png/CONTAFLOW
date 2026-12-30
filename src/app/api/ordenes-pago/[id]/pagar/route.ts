/**
 * POST /api/ordenes-pago/[id]/pagar
 * Marca la orden como pagada, actualiza facturas, genera asiento automático.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import fs from "fs";
import path from "path";
import { registrarPago } from "@/lib/ordenes-pago";
import { checkPeriodoCerrado } from "@/lib/periodos";
import { raizEmpresa } from "@/lib/empresa-contexto";


export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const orden = await db.get(
    `SELECT op.*, p.razon_social FROM ordenes_pago op LEFT JOIN proveedores p ON p.id=op.proveedor_id WHERE op.id=?`,
    [params.id]
  );
  if (!orden) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  if (orden.estado === "pagada") return NextResponse.json({ error: "Ya estaba pagada" }, { status: 400 });
  if (orden.estado === "anulada") return NextResponse.json({ error: "La orden está anulada" }, { status: 400 });

  // Verificar período
  const err = await checkPeriodoCerrado(String(orden.fecha));
  if (err) return NextResponse.json({ error: err }, { status: 422 });

  let comprobantePath = String(orden.comprobante_path || "");

  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const pdfFile = formData.get("comprobante") as File | null;
    if (pdfFile && pdfFile.type === "application/pdf") {
      const PDF_DIR = path.join(await raizEmpresa(), "facturas-pdf");
      fs.mkdirSync(PDF_DIR, { recursive: true });
      const filename = `OP-${orden.numero.replace(/\//g, "-")}-comprobante.pdf`;
      const buf = Buffer.from(await pdfFile.arrayBuffer());
      fs.writeFileSync(path.join(PDF_DIR, filename), buf);
      comprobantePath = filename;
    }
  }

  await db.run(
    `UPDATE ordenes_pago SET estado='pagada', comprobante_path=? WHERE id=?`,
    [comprobantePath, params.id]
  );

  if (comprobantePath) {
    await db.run(
      `UPDATE facturas_recibidas SET comprobante_pago_path=? WHERE id IN (SELECT factura_id FROM ordenes_pago_items WHERE orden_pago_id=?)`,
      [comprobantePath, params.id]);
  }
  // Facturas, caja (si es efectivo), certificados y asiento en borrador
  const pago = await registrarPago(Number(params.id));
  const items: any = await db.get(`SELECT COUNT(*) AS n FROM ordenes_pago_items WHERE orden_pago_id=?`, [params.id]);

  return NextResponse.json({
    ok: true,
    facturasActualizadas: Number(items?.n || 0),
    asiento_id: pago.asiento_id,
    asiento_estado: pago.asiento_id ? "borrador" : null,
    asiento_aviso: pago.aviso,
  });
}
