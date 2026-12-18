import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { checkPeriodoCerrado } from "@/lib/periodos";
import { registrarPago, validarMedioPago, puedeEditarOP } from "@/lib/ordenes-pago";

export async function GET() {
  const session = await getServerSession(authOptions);
  const puedeEditar = await puedeEditarOP(session);
  if (!session || (!["admin", "contador"].includes((session.user as any).role) && !puedeEditar)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const rows = await db.all(
    `SELECT op.*, COALESCE(p.razon_social, op.nombre_en_banco) AS razon_social, p.cuit, p.cbu,
            (SELECT GROUP_CONCAT(COALESCE(f.punto_venta || '-', '') || f.numero, ' | ')
               FROM ordenes_pago_items i JOIN facturas_recibidas f ON f.id = i.factura_id
              WHERE i.orden_pago_id = op.id) AS facturas
     FROM ordenes_pago op
     LEFT JOIN proveedores p ON p.id = op.proveedor_id
     ORDER BY op.fecha DESC, op.id DESC`
  );
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const body = await req.json();
  const {
    proveedor_id,
    fecha,
    numero,
    factura_ids,        // number[] (puede ser vacío para anticipos)
    factura_importes,   // { [id]: number } — importe parcial por factura
    retenciones,        // { config_id?, tipo, descripcion, codigo_regimen, base_calculo, alicuota, importe }[]
    cuenta_bancaria_id,
    observaciones = "",
    concepto = "",       // descripción para anticipos
    es_anticipo = false,
    estado = "borrador",
    medio_pago = "transferencia",
    caja_id,
  } = body;

  if (!proveedor_id || !fecha || !numero) {
    return NextResponse.json({ error: "Faltan campos obligatorios (proveedor_id, fecha, numero)" }, { status: 400 });
  }
  if (!es_anticipo && (!Array.isArray(factura_ids) || factura_ids.length === 0)) {
    return NextResponse.json({ error: "Seleccioná al menos una factura o marcá como anticipo" }, { status: 400 });
  }
  if (!["borrador", "emitida", "pagada"].includes(estado) || !["transferencia", "efectivo"].includes(medio_pago)) {
    return NextResponse.json({ error: "Estado o medio de pago inválido" }, { status: 400 });
  }
  const errMedio = await validarMedioPago(medio_pago, caja_id);
  if (errMedio) return NextResponse.json({ error: errMedio }, { status: 400 });
  if (await db.get(`SELECT 1 AS x FROM ordenes_pago WHERE numero=?`, [numero])) {
    return NextResponse.json({ error: `Ya existe una orden con el número ${numero}` }, { status: 409 });
  }

  // Verificar período
  const err = await checkPeriodoCerrado(fecha);
  if (err) return NextResponse.json({ error: err }, { status: 422 });

  // Calcular importe bruto desde las facturas o el campo explícito para anticipos
  let importe_bruto = 0;
  const itemsData: Array<{ factura_id: number; importe: number }> = [];

  if (!es_anticipo && factura_ids?.length > 0) {
    const facturas = await db.all(
      `SELECT id, importe_total - COALESCE(credito_interno,0) AS importe_total FROM facturas_recibidas WHERE id IN (${factura_ids.map(() => "?").join(",")})`,
      factura_ids
    );
    for (const fac of facturas) {
      const parcial = factura_importes?.[String(fac.id)] ?? factura_importes?.[Number(fac.id)];
      const monto = parcial !== undefined && parcial !== null
        ? Math.min(Number(parcial), Number(fac.importe_total))
        : Number(fac.importe_total);
      importe_bruto += monto;
      itemsData.push({ factura_id: Number(fac.id), importe: +monto.toFixed(2) });
    }
  } else {
    // Anticipo: importe bruto viene del total de retenciones (no aplica) o puede venir del body
    importe_bruto = Number(body.importe_bruto) || 0;
  }

  const totalRet = (retenciones ?? []).reduce((s: number, r: any) => s + Number(r.importe), 0);
  const importe_neto = +(importe_bruto - totalRet).toFixed(2);

  const r = await db.run(
    `INSERT INTO ordenes_pago (proveedor_id,fecha,numero,importe_bruto,total_retenciones,importe_neto,cuenta_bancaria_id,estado,observaciones,concepto,es_anticipo,medio_pago,caja_id)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [proveedor_id, fecha, numero, +importe_bruto.toFixed(2), totalRet, importe_neto,
     medio_pago === "efectivo" ? null : cuenta_bancaria_id || null, estado, observaciones, concepto, es_anticipo ? 1 : 0,
     medio_pago, medio_pago === "efectivo" ? Number(caja_id) : null]
  );
  const ordenId = Number(r.lastInsertRowid);

  // Insertar items
  for (const item of itemsData) {
    await db.run(
      `INSERT INTO ordenes_pago_items (orden_pago_id,factura_id,importe) VALUES (?,?,?)`,
      [ordenId, item.factura_id, item.importe]
    );
  }

  // Insertar retenciones
  for (const ret of (retenciones ?? [])) {
    await db.run(
      `INSERT INTO retenciones_aplicadas (orden_pago_id,config_id,tipo,descripcion,codigo_regimen,base_calculo,alicuota,importe)
       VALUES (?,?,?,?,?,?,?,?)`,
      [ordenId, ret.config_id || null, ret.tipo, ret.descripcion, ret.codigo_regimen ?? "",
       Number(ret.base_calculo), Number(ret.alicuota), Number(ret.importe)]
    );
  }

  const pago = estado === "pagada" ? await registrarPago(ordenId) : null;

  return NextResponse.json({ id: ordenId, asiento_id: pago?.asiento_id ?? null, asiento_aviso: pago?.aviso }, { status: 201 });
}
