import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { searchParams } = req.nextUrl;
  const moneda = searchParams.get("moneda") || "";
  const mes = searchParams.get("mes") || "";

  try {
    // Movimientos de cajas físicas
    let sql = `
      SELECT m.id, m.fecha, m.tipo, m.importe, m.descripcion, m.proyecto, m.area,
             m.comprobante_numero, m.saldo_resultante, m.moneda AS moneda_mov,
             c.nombre AS caja_nombre, c.moneda AS caja_moneda, c.id AS caja_id,
             'caja' AS fuente, NULL AS op_numero
      FROM fondo_fijo_movimientos m
      JOIN fondo_fijo_cajas c ON c.id = m.caja_id
      WHERE c.activa = 1
    `;
    const params: (string | number)[] = [];

    if (moneda) { sql += ` AND c.moneda = ?`; params.push(moneda); }
    if (mes)    { sql += ` AND substr(m.fecha, 1, 7) = ?`; params.push(mes); }

    const movCajas = await db.all(sql, params);

    // OPEs de rendiciones en efectivo (sin caja_id asignada → moneda ARS por defecto)
    let sqlOpe = `
      SELECT op.id, op.fecha, 'egreso' AS tipo, op.importe_neto AS importe,
             op.concepto AS descripcion, '' AS proyecto, '' AS area,
             op.numero AS comprobante_numero, 0 AS saldo_resultante,
             'ARS' AS moneda_mov, 'Rendición efectivo' AS caja_nombre,
             NULL AS caja_id, 'rendicion' AS fuente, op.numero AS op_numero
      FROM ordenes_pago op
      WHERE op.origen = 'rendicion' AND op.numero LIKE 'OPE %' AND op.estado = 'pagada'
        AND NOT EXISTS (SELECT 1 FROM fondo_fijo_movimientos fm WHERE fm.op_id = op.id)
    `;
    const paramsOpe: (string | number)[] = [];
    if (moneda && moneda !== "ARS") {
      // OPEs son siempre ARS, si filtramos por USD no hay
      sqlOpe += " AND 1=0";
    }
    if (mes) { sqlOpe += ` AND substr(op.fecha, 1, 7) = ?`; paramsOpe.push(mes); }

    const movOpes = await db.all(sqlOpe, paramsOpe);

    // Combinar y ordenar
    const todos = [...movCajas, ...movOpes].sort((a: any, b: any) => {
      const df = String(b.fecha).localeCompare(String(a.fecha));
      return df !== 0 ? df : Number(b.id) - Number(a.id);
    });

    return NextResponse.json(todos);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
