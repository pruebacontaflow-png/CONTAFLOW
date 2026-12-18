import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { errorProveedor, guardarDatosProveedor } from "@/lib/proveedor-datos";
import { regenerarAsientosProveedor } from "@/lib/asientos-auto";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role === "proveedor") return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const proveedor = await db.get(`SELECT * FROM proveedores WHERE id = ?`, [params.id]);
    if (!proveedor) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
    const facturas = await db.all(`SELECT * FROM facturas_recibidas WHERE proveedor_id = ? ORDER BY fecha_emision DESC`, [params.id]);
    return NextResponse.json({ proveedor, facturas });
  } catch (error) {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });

    const body = await req.json();
    const anterior: any = await db.get(`SELECT cbu FROM proveedores WHERE id=?`, [params.id]);
    const malo = errorProveedor(body, anterior?.cbu);
    if (malo) return NextResponse.json({ error: malo }, { status: 400 });
    const { razon_social, cuit, categoria, email, telefono, condicion_iva, cuenta_contable_id } = body;

    // Ver cuenta anterior para detectar si cambió
    const prev = await db.get(`SELECT cuenta_contable_id FROM proveedores WHERE id=?`, [params.id]);
    const cuentaCambio = cuenta_contable_id !== undefined && Number(cuenta_contable_id || 0) !== Number(prev?.cuenta_contable_id || 0);

    const setCuenta = cuenta_contable_id !== undefined ? ', cuenta_contable_id=?' : '';
    const args: (string | number | null)[] = [
      razon_social, cuit, categoria||'', email||'', telefono||'',
      condicion_iva||'Responsable Inscripto',
    ];
    if (cuenta_contable_id !== undefined) args.push(cuenta_contable_id || null);
    args.push(params.id);

    await db.run(
      `UPDATE proveedores SET razon_social=?, cuit=?, categoria=?, email=?, telefono=?, condicion_iva=?${setCuenta} WHERE id=?`,
      args
    );

    await guardarDatosProveedor(Number(params.id), body);

    // Regenerar asientos si cambió la cuenta contable
    let asientosRegen = null;
    if (cuentaCambio) {
      asientosRegen = await regenerarAsientosProveedor(Number(params.id));
    }

    return NextResponse.json({ ok: true, asientosRegen });
  } catch (error: any) {
    if (error.message?.includes('UNIQUE')) return NextResponse.json({ error: 'El CUIT ya existe' }, { status: 409 });
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });

    await db.run(`UPDATE proveedores SET activo = 0 WHERE id = ?`, [params.id]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
