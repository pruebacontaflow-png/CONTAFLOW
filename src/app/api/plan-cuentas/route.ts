import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const tipo = new URL(req.url).searchParams.get('tipo');
  // tipo=gasto: cuentas imputables de gastos/costos (42x, 5x) más las que algún proveedor ya tiene asignadas; excluye ingresos (41x)
  const rows = tipo === 'gasto'
    ? await db.all(
        `SELECT id, codigo, nombre FROM plan_cuentas
         WHERE activo=1 AND imputable=1
           AND (codigo LIKE '42%' OR codigo LIKE '5%' OR id IN (SELECT cuenta_contable_id FROM proveedores WHERE cuenta_contable_id IS NOT NULL))
         ORDER BY codigo`)
    : await db.all(`SELECT * FROM plan_cuentas ORDER BY codigo`);
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const { codigo, nombre, tipo, subtipo, parent_id, imputable } = await req.json();
  if (!codigo || !nombre || !tipo) {
    return NextResponse.json({ error: "Faltan campos obligatorios" }, { status: 400 });
  }
  const r = await db.run(
    `INSERT INTO plan_cuentas (codigo,nombre,tipo,subtipo,parent_id,imputable) VALUES (?,?,?,?,?,?)`,
    [codigo, nombre, tipo, subtipo || "", parent_id || null, imputable ? 1 : 0]
  );
  return NextResponse.json({ id: String(r.lastInsertRowid) }, { status: 201 });
}
