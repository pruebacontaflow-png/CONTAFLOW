import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { regenerarAsientosProveedor } from "@/lib/asientos-auto";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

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
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const body = await req.json();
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

    // Datos impositivos (solo si vienen en el pedido): condición de Ganancias, exenciones y certificado de exclusión
    if (body.condicion_ganancias !== undefined || body.exclusion_ganancias_cert !== undefined || body.exento_ganancias !== undefined || body.exento_iibb !== undefined) {
      const pct = Number(body.exclusion_ganancias_pct) || 0;
      if (pct < 0 || pct > 100) return NextResponse.json({ error: 'El porcentaje de exclusión tiene que estar entre 0 y 100' }, { status: 400 });
      const cert = String(body.exclusion_ganancias_cert || '').trim();
      const desde = String(body.exclusion_ganancias_desde || ''), hasta = String(body.exclusion_ganancias_hasta || '');
      if (cert && (!desde || !hasta)) return NextResponse.json({ error: 'El certificado de exclusión necesita fecha de vigencia desde y hasta' }, { status: 400 });
      if (desde && hasta && desde > hasta) return NextResponse.json({ error: 'La vigencia del certificado: la fecha desde es posterior a la fecha hasta' }, { status: 400 });
      await db.run(
        `UPDATE proveedores SET condicion_ganancias=?, exento_ganancias=?, exento_iibb=?, exclusion_ganancias_cert=?,
           exclusion_ganancias_pct=?, exclusion_ganancias_desde=?, exclusion_ganancias_hasta=? WHERE id=?`,
        [String(body.condicion_ganancias || ''), body.exento_ganancias ? 1 : 0, body.exento_iibb ? 1 : 0, cert, cert ? pct : 0, cert ? desde : '', cert ? hasta : '', params.id]
      );
    }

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
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    await db.run(`UPDATE proveedores SET activo = 0 WHERE id = ?`, [params.id]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
