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

  // Validaciones: número único, facturas del cliente y todavía pendientes, importe = suma de lo imputado
  const dup = await db.get(`SELECT id FROM recibos_cobro WHERE numero=?`, [String(numero).trim()]);
  if (dup) return NextResponse.json({ error: `Ya existe un recibo con el número ${numero}` }, { status: 409 });
  if (!Array.isArray(facturas) || facturas.length === 0) {
    return NextResponse.json({ error: "Seleccioná al menos una factura a cobrar" }, { status: 400 });
  }
  let sumaFacturas = 0;
  for (const f of facturas) {
    const fe = await db.get(`SELECT cliente_id, estado FROM facturas_emitidas WHERE id=?`, [Number(f.factura_id)]);
    if (!fe) return NextResponse.json({ error: `La factura ${f.factura_id} no existe` }, { status: 400 });
    if (Number(fe.cliente_id) !== Number(cliente_id)) {
      return NextResponse.json({ error: `La factura ${f.factura_id} es de otro cliente` }, { status: 400 });
    }
    if (!["cobro_pendiente", "vencida"].includes(String(fe.estado))) {
      return NextResponse.json({ error: `La factura ${f.factura_id} no está pendiente de cobro (estado: ${fe.estado})` }, { status: 400 });
    }
    sumaFacturas += Number(f.importe) || 0;
  }
  if (Math.abs(sumaFacturas - Number(importe)) > 0.01) {
    return NextResponse.json({ error: "El importe del recibo no coincide con la suma de las facturas imputadas" }, { status: 400 });
  }

  const username = (session.user as any).username || (session.user as any).name || "";

  const r = await db.run(
    `INSERT INTO recibos_cobro (numero, fecha, cliente_id, importe, concepto, medio_cobro, cuenta_bancaria_id, creado_por)
     VALUES (?,?,?,?,?,?,?,?)`,
    [String(numero).trim(), fecha, Number(cliente_id), Number(importe), concepto || "", medio_cobro || "transferencia",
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
    `SELECT id FROM asientos WHERE referencia_id=? AND referencia_tipo='recibo_cobro' AND reversa_de IS NULL AND reversado_por IS NULL`,
    [reciboId]
  );
  if (asiento) {
    await db.run(`UPDATE recibos_cobro SET asiento_id=? WHERE id=?`, [Number(asiento.id), reciboId]);
  }

  return NextResponse.json({ id: reciboId }, { status: 201 });
}
