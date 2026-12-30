import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import db from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { raizEmpresa } from "@/lib/empresa-contexto";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const formData = await req.formData();
    const file = formData.get("pdf") as File | null;

    if (!file || file.type !== "application/pdf") {
      return NextResponse.json(
        { error: "Se requiere un archivo PDF válido" },
        { status: 400 }
      );
    }

    const factura = await db.get(
      `SELECT fe.tipo_comprobante, fe.numero, c.cuit
       FROM facturas_emitidas fe
       JOIN clientes c ON c.id = fe.cliente_id
       WHERE fe.id = ?`,
      [params.id]
    );

    if (!factura) {
      return NextResponse.json({ error: "Factura no encontrada" }, { status: 404 });
    }

    const cuitNorm = String(factura.cuit).replace(/-/g, "");
    const numeroNorm = String(factura.numero).replace(/\//g, "-");
    const filename = `${factura.tipo_comprobante}-${numeroNorm}-${cuitNorm}.pdf`;

    const dirPath = path.join((await raizEmpresa()), "facturas-pdf");
    fs.mkdirSync(dirPath, { recursive: true });
    const filePath = path.join(dirPath, filename);
    const bytes = await file.arrayBuffer();
    fs.writeFileSync(filePath, Buffer.from(bytes));

    await db.run(
      `UPDATE facturas_emitidas SET pdf_path = ? WHERE id = ?`,
      [filename, params.id]
    );

    return NextResponse.json({ ok: true, filename });
  } catch (error) {
    console.error("Error subiendo PDF:", error);
    return NextResponse.json({ error: "Error al subir el archivo" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const factura = await db.get(
      `SELECT pdf_path FROM facturas_emitidas WHERE id = ?`,
      [params.id]
    );
    if (factura?.pdf_path) {
      const filePath = path.join((await raizEmpresa()), "facturas-pdf", String(factura.pdf_path));
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
    await db.run(`UPDATE facturas_emitidas SET pdf_path = '' WHERE id = ?`, [params.id]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: "Error al eliminar" }, { status: 500 });
  }
}
