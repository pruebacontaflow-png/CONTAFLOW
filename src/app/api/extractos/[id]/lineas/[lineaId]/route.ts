import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { reversarAsiento } from "@/lib/asientos-reverso";

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string; lineaId: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin","contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await req.json();
  const { categoria, cuenta_contable_id, conciliado, referencia_tipo, referencia_id, observaciones } = body;

  const linea: any = await db.get(
    `SELECT el.*, eb.cuenta_bancaria_id FROM extractos_lineas el
     JOIN extractos_bancarios eb ON eb.id = el.extracto_id
     WHERE el.id=? AND el.extracto_id=?`,
    [params.lineaId, params.id]
  );
  if (!linea) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  // Desconciliar o cambiar la cuenta: el asiento de la conciliación se reversa (nunca se borra ni se pisa)
  const cuentaCambia = cuenta_contable_id !== undefined &&
    (cuenta_contable_id === null || cuenta_contable_id === "" ? null : Number(cuenta_contable_id)) !== (linea.cuenta_contable_id ?? null);
  if (cuentaCambia && linea.asiento_id && (cuenta_contable_id === null || cuenta_contable_id === "")) {
    if (conciliado !== false) {
      return NextResponse.json({ error: "La línea ya tiene asiento. Desconciliala antes de quitarle la cuenta." }, { status: 409 });
    }
  }
  if (linea.asiento_id && (conciliado === false || cuentaCambia)) {
    const r = await reversarAsiento(Number(linea.asiento_id), {
      motivo: conciliado === false ? "Línea de extracto desconciliada" : "Cambio de cuenta contable de la línea conciliada",
      usuario: (session.user as any).username || session.user?.name || "",
    });
    if (!r.id) return NextResponse.json({ error: r.motivo }, { status: 409 });
    await db.run(`UPDATE extractos_lineas SET asiento_id=NULL WHERE id=?`, [params.lineaId]);
    linea.asiento_id = null;
  }

  // Si la línea era el depósito de un cheque recibido y se desconcilia, el cheque vuelve a cartera
  if (conciliado === false && linea.referencia_tipo === "cheque" && linea.referencia_id) {
    await db.run(`UPDATE cheques SET estado='en_cartera', fecha_deposito='', linea_extracto_id=NULL, asiento_deposito_id=NULL WHERE id=? AND estado='depositado'`, [Number(linea.referencia_id)]);
    await db.run(`UPDATE extractos_lineas SET referencia_tipo='', referencia_id=NULL WHERE id=?`, [params.lineaId]);
  }

  // La cuenta se escribe aparte: con COALESCE, elegir "— Sin cuenta —" (null) no la borraba
  if (cuenta_contable_id !== undefined) {
    await db.run(`UPDATE extractos_lineas SET cuenta_contable_id=? WHERE id=?`,
      [cuenta_contable_id === null || cuenta_contable_id === "" ? null : Number(cuenta_contable_id), params.lineaId]);
  }

  // Actualizar campos de la línea
  await db.run(
    `UPDATE extractos_lineas SET
       categoria=COALESCE(?,categoria),
       conciliado=COALESCE(?,conciliado),
       referencia_tipo=COALESCE(?,referencia_tipo),
       referencia_id=COALESCE(?,referencia_id),
       observaciones=COALESCE(?,observaciones)
     WHERE id=?`,
    [
      categoria !== undefined ? categoria : null,
      conciliado !== undefined ? (conciliado ? 1 : 0) : null,
      referencia_tipo !== undefined ? referencia_tipo : null,
      referencia_id !== undefined ? referencia_id : null,
      observaciones !== undefined ? observaciones : null,
      params.lineaId,
    ]
  );

  // La OP conciliada con el banco deja de estar pendiente de conciliar (y vuelve a estarlo si se desconcilia)
  if (conciliado !== undefined && (referencia_tipo === "orden_pago" || linea.referencia_tipo === "orden_pago")) {
    const opId = Number(referencia_tipo === "orden_pago" ? referencia_id : linea.referencia_id);
    if (opId) await db.run(`UPDATE facturas_recibidas SET pendiente_conciliar=? WHERE estado='pagada' AND id IN (SELECT factura_id FROM ordenes_pago_items WHERE orden_pago_id=?)`, [conciliado ? 0 : 1, opId]);
  }

  let asientoGeneradoId: number | null = null;
  let aviso = "";

  // Si se está marcando como conciliada (y aún no tiene asiento), generar asiento borrador
  // También cuenta una línea que ya estaba conciliada sin asiento y a la que ahora se le asigna la cuenta
  const estaConciliada = conciliado === true || (conciliado === undefined && !!linea.conciliado);
  const lineaConRef: any = estaConciliada ? await db.get(`SELECT * FROM extractos_lineas WHERE id=?`, [params.lineaId]) : null;
  if (estaConciliada && !linea.asiento_id && ["orden_pago", "factura_emitida", "transferencia_devuelta"].includes(lineaConRef?.referencia_tipo)) {
    // La OP y el cobro ya tienen su propio asiento: otro de conciliación duplicaría el movimiento del banco
    aviso = "La línea está vinculada a una orden de pago o a una factura emitida, que ya tienen su asiento: no se generó otro.";
  } else if (estaConciliada && !linea.asiento_id) {
    const lineaActual: any = lineaConRef;
    const cuentaContrapartidaId = lineaActual?.cuenta_contable_id;
    // Si la edición era solo de categoría u observaciones, no hay nada que avisar
    if (!cuentaContrapartidaId && conciliado === true) aviso = "Línea conciliada sin asiento: no tiene cuenta contable asignada. Asignale la cuenta con Editar y el asiento se genera al guardar.";

    // Buscar la cuenta contable asignada a la cuenta bancaria
    const ctaBancaria: any = await db.get(
      `SELECT cuenta_contable_id FROM cuentas_bancarias WHERE id=?`,
      [linea.cuenta_bancaria_id]
    );
    const cuentaBancoId: number | null = ctaBancaria?.cuenta_contable_id ?? null;

    if (cuentaContrapartidaId && cuentaBancoId) {
      // Determinar si es débito (egreso del banco) o crédito (ingreso al banco)
      const debito  = Number(linea.debito)  || 0;
      const credito = Number(linea.credito) || 0;
      const importe = debito > 0 ? debito : credito;
      const fecha = linea.fecha || new Date().toISOString().split("T")[0];
      const [a, m] = fecha.split("-");

      const asientoRes: any = await db.run(
        `INSERT INTO asientos (fecha, descripcion, tipo, referencia_id, referencia_tipo, anio, mes, estado)
         VALUES (?,?,?,?,?,?,?,?)`,
        [
          fecha,
          `Conciliación bancaria: ${linea.descripcion || ""}`.trim(),
          "conciliacion_bancaria",
          Number(params.lineaId),
          "extracto_linea",
          Number(a),
          Number(m),
          "borrador",
        ]
      );
      const asientoId = Number(asientoRes.lastInsertRowid);

      if (debito > 0) {
        // Egreso del banco: Debe → cuenta de gasto/contraparte; Haber → cuenta bancaria
        await db.run(`INSERT INTO asientos_lineas (asiento_id,cuenta_id,descripcion,debe,haber) VALUES (?,?,?,?,?)`,
          [asientoId, cuentaContrapartidaId, linea.descripcion || "", importe, 0]);
        await db.run(`INSERT INTO asientos_lineas (asiento_id,cuenta_id,descripcion,debe,haber) VALUES (?,?,?,?,?)`,
          [asientoId, cuentaBancoId, linea.descripcion || "", 0, importe]);
      } else {
        // Ingreso al banco: Debe → cuenta bancaria; Haber → cuenta de ingreso/contraparte
        await db.run(`INSERT INTO asientos_lineas (asiento_id,cuenta_id,descripcion,debe,haber) VALUES (?,?,?,?,?)`,
          [asientoId, cuentaBancoId, linea.descripcion || "", importe, 0]);
        await db.run(`INSERT INTO asientos_lineas (asiento_id,cuenta_id,descripcion,debe,haber) VALUES (?,?,?,?,?)`,
          [asientoId, cuentaContrapartidaId, linea.descripcion || "", 0, importe]);
      }

      await db.run(`UPDATE extractos_lineas SET asiento_id=? WHERE id=?`, [asientoId, params.lineaId]);
      asientoGeneradoId = asientoId;
    } else if (cuentaContrapartidaId && !cuentaBancoId) {
      aviso = "Línea conciliada sin asiento: la cuenta bancaria no tiene cuenta contable asignada.";
    }
  }

  return NextResponse.json({ ok: true, asiento_id: asientoGeneradoId, aviso });
}
