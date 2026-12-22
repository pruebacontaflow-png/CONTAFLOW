import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { registrarRecibo, ErrorCobro } from "@/lib/cobros";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const search    = searchParams.get("search") || "";
  const clienteId = searchParams.get("cliente_id") || "";

  let sql = `
    SELECT rc.*, c.razon_social as cliente_nombre, c.cuit as cliente_cuit,
           COUNT(ri.id) as cant_facturas,
           (SELECT GROUP_CONCAT(fe.numero, ', ') FROM recibos_cobro_items x JOIN facturas_emitidas fe ON fe.id = x.factura_id WHERE x.recibo_id = rc.id) as facturas_canceladas
    FROM recibos_cobro rc
    JOIN clientes c ON c.id = rc.cliente_id
    LEFT JOIN recibos_cobro_items ri ON ri.recibo_id = rc.id
    WHERE COALESCE(rc.anulado,0)=0 AND (c.razon_social LIKE ? OR rc.numero LIKE ? OR rc.concepto LIKE ?)
  `;
  const args: any[] = [`%${search}%`, `%${search}%`, `%${search}%`];
  if (clienteId) { sql += ` AND rc.cliente_id = ?`; args.push(Number(clienteId)); }
  sql += ` GROUP BY rc.id ORDER BY rc.fecha DESC`;

  return NextResponse.json(await db.all(sql, args));
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await req.json();
  const { cliente_id, numero, fecha, importe, concepto, medio_cobro, cuenta_bancaria_id, facturas } = body;

  if (!cliente_id || !numero || !fecha || !importe) {
    return NextResponse.json({ error: "Faltan campos requeridos" }, { status: 400 });
  }

  const username = (session.user as any).username || (session.user as any).name || "";
  try {
    const reciboId = await registrarRecibo({
      clienteId: Number(cliente_id), numero: String(numero), fecha, importe: Number(importe), concepto,
      medioCobro: medio_cobro, cuentaBancariaId: cuenta_bancaria_id, usuario: username,
      facturas: Array.isArray(facturas) ? facturas.map((f: any) => ({ factura_id: Number(f.factura_id), importe: Number(f.importe) })) : [],
    });
    return NextResponse.json({ id: reciboId }, { status: 201 });
  } catch (e) {
    if (e instanceof ErrorCobro) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
