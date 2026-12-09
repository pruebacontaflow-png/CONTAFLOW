import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const tarjetaId = searchParams.get("tarjeta_id");
  const mes = searchParams.get("mes") || new Date().toISOString().slice(0, 7);

  const gastos = await db.all(
    `SELECT tg.*,
            tc.titular,
            tc.numero_ultimos4,
            fr.numero AS factura_numero,
            fr.tipo_comprobante AS factura_tipo,
            COALESCE(p.razon_social, '') AS proveedor_nombre
     FROM tarjetas_gastos tg
     JOIN tarjetas_corporativas tc ON tc.id = tg.tarjeta_id
     LEFT JOIN facturas_recibidas fr ON fr.id = tg.factura_id
     LEFT JOIN proveedores p ON p.id = COALESCE(tg.proveedor_id, fr.proveedor_id)
     WHERE tg.mes = ?
       ${tarjetaId ? "AND tg.tarjeta_id = ?" : ""}
     ORDER BY tg.fecha DESC, tg.id DESC`,
    tarjetaId ? [mes, tarjetaId] : [mes]
  );
  return NextResponse.json(gastos);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const body = await req.json();
  const { tarjeta_id, fecha, descripcion, importe, categoria, comprobante_path, sin_comprobante, factura_id, proveedor_id } = body;

  if (!tarjeta_id || !fecha || !descripcion || !importe) {
    return NextResponse.json({ error: "tarjeta_id, fecha, descripcion e importe son obligatorios" }, { status: 400 });
  }

  const mes = String(fecha).slice(0, 7);
  const r = await db.run(
    `INSERT INTO tarjetas_gastos (tarjeta_id, fecha, descripcion, importe, categoria, comprobante_path, sin_comprobante, factura_id, proveedor_id, mes, creado_por)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [
      tarjeta_id, fecha, descripcion, Number(importe),
      categoria || "", comprobante_path || "",
      sin_comprobante ? 1 : 0,
      factura_id || null, proveedor_id || null,
      mes, (session.user as any).email || "",
    ]
  );
  return NextResponse.json({ id: String(r.lastInsertRowid) }, { status: 201 });
}
