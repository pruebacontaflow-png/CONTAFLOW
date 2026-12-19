import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { asientoRendicion } from "@/lib/asientos-auto";
import { registrarPago, validarMedioPago } from "@/lib/ordenes-pago";
import { checkPeriodoCerrado } from "@/lib/periodos";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const { clave, medio_pago, caja_id } = await req.json();
  if (!clave) return NextResponse.json({ error: "Falta clave de rendición" }, { status: 400 });

  // Traer todos los items de esta rendición
  const items: any[] = await db.all(
    `SELECT * FROM viaticos WHERE archivo_adjunto = ?`,
    [clave]
  );
  if (!items.length) return NextResponse.json({ error: "Rendición no encontrada" }, { status: 404 });

  // Si ya tiene OP, devolver la existente
  const yaOp = items.find((i: any) => i.op_rendicion_id);
  if (yaOp) {
    const op: any = await db.get(`SELECT numero FROM ordenes_pago WHERE id = ?`, [yaOp.op_rendicion_id]);
    return NextResponse.json({ op_id: yaOp.op_rendicion_id, numero: op?.numero });
  }

  const empleado = items[0].empleado;
  const fecha = items[0].fecha_rendicion || new Date().toISOString().split("T")[0];
  const total = items.reduce((s: number, i: any) => s + (Number(i.importe) || 0), 0);
  const year = Number(String(fecha).slice(0, 4)) || new Date().getFullYear();
  const esEfectivo = (medio_pago || items[0].medio_pago) === "efectivo";

  const medio = esEfectivo ? "efectivo" : "transferencia";
  const errMedio = await validarMedioPago(medio, caja_id);
  if (errMedio) return NextResponse.json({ error: errMedio }, { status: 400 });
  const cerrado = await checkPeriodoCerrado(fecha);
  if (cerrado) return NextResponse.json({ error: cerrado }, { status: 422 });

  // Calcular próximo número: OPE YYYY-NNNN o OP YYYY-NNNN
  const prefix = esEfectivo ? `OPE ${year}-` : `OP ${year}-`;
  const existing: any[] = await db.all(
    `SELECT numero FROM ordenes_pago WHERE numero LIKE ?`,
    [`${prefix}%`]
  );
  const nums = existing
    .map((r: any) => parseInt(String(r.numero).replace(prefix, ""), 10))
    .filter((n: number) => !isNaN(n));
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
  const numero = `${prefix}${String(next).padStart(4, "0")}`;

  const result: any = await db.run(
    // Rendición de un empleado: no hay proveedor. ordenes_pago.proveedor_id es NOT NULL (sin FK), así que
    // se guarda 0 = "sin proveedor"; el nombre del empleado queda en nombre_en_banco.
    `INSERT INTO ordenes_pago
       (proveedor_id, numero, fecha, nombre_en_banco, importe_bruto, total_retenciones, importe_neto,
        estado, concepto, origen, medio_pago, caja_id)
     VALUES (0, ?, ?, ?, ?, 0, ?, 'pagada', ?, 'rendicion', ?, ?)`,
    [
      numero,
      fecha,
      empleado,
      total,
      total,
      `Rendición de gastos — ${empleado}`,
      medio,
      esEfectivo ? Number(caja_id) : null,
    ]
  );
  const opId = Number(result.lastInsertRowid);

  // Vincular todos los items de esta rendición
  await db.run(
    `UPDATE viaticos SET op_rendicion_id = ? WHERE archivo_adjunto = ?`,
    [opId, clave]
  );

  // Asiento del gasto y del pago (con salida de caja si fue en efectivo)
  const gasto = await asientoRendicion(opId);
  const pago = await registrarPago(opId);

  return NextResponse.json({ op_id: opId, numero, asiento_aviso: gasto.motivo || pago.aviso }, { status: 201 });
}
