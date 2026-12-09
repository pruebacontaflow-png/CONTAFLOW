import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { asientoCobro } from "@/lib/asientos-auto";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const search    = searchParams.get("search") || "";
  const clienteId = searchParams.get("cliente_id") || "";

  let sql = `
    SELECT rc.*, c.razon_social as cliente_nombre, c.cuit as cliente_cuit,
           COUNT(ri.id) as cant_facturas
    FROM recibos_cobro rc
    JOIN clientes c ON c.id = rc.cliente_id
    LEFT JOIN recibos_cobro_items ri ON ri.recibo_id = rc.id
    WHERE (c.razon_social LIKE ? OR rc.numero LIKE ? OR rc.concepto LIKE ?)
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

  const r = await db.run(
    `INSERT INTO recibos_cobro (numero, fecha, cliente_id, importe, concepto, medio_cobro, cuenta_bancaria_id, creado_por)
     VALUES (?,?,?,?,?,?,?,?)`,
    [numero, fecha, Number(cliente_id), Number(importe), concepto || "", medio_cobro || "transferencia",
     cuenta_bancaria_id ? Number(cuenta_bancaria_id) : null, username]
  );
  const reciboId = Number(r.lastInsertRowid);

  // Vincular facturas
  if (Array.isArray(facturas)) {
    for (const f of facturas) {
      await db.run(
        `INSERT INTO recibos_cobro_items (recibo_id, factura_id, importe) VALUES (?,?,?)`,
        [reciboId, Number(f.factura_id), Number(f.importe)]
      );
      // Marcar factura como cobrada
      await db.run(
        `UPDATE facturas_emitidas SET estado='cobrada' WHERE id=? AND estado IN ('cobro_pendiente','vencida')`,
        [Number(f.factura_id)]
      );
    }
  }

  // Generar asiento
  await asientoCobro(reciboId);

  // Actualizar asiento_id en el recibo
  const asiento = await db.get(
    `SELECT id FROM asientos WHERE referencia_id=? AND referencia_tipo='recibo_cobro'`,
    [reciboId]
  );
  if (asiento) {
    await db.run(`UPDATE recibos_cobro SET asiento_id=? WHERE id=?`, [Number(asiento.id), reciboId]);
  }

  return NextResponse.json({ id: reciboId }, { status: 201 });
}
