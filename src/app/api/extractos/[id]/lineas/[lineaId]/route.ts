import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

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

  // Desconciliar: el asiento generado al conciliar solo se retira si sigue en borrador
  if (conciliado === false && linea.asiento_id) {
    const as: any = await db.get(`SELECT id, estado FROM asientos WHERE id=?`, [linea.asiento_id]);
    if (as && as.estado !== "borrador") {
      return NextResponse.json(
        { error: `El asiento #${as.id} de esta línea está ${as.estado}. Anulalo desde Asientos antes de desconciliar.` },
        { status: 409 }
      );
    }
  }

  // Cambio de cuenta contable en una línea que ya tiene asiento: solo si sigue en borrador, y no se puede dejar sin cuenta
  const cuentaCambia = cuenta_contable_id !== undefined &&
    (cuenta_contable_id === null ? null : Number(cuenta_contable_id)) !== (linea.cuenta_contable_id ?? null);
  if (cuentaCambia && linea.asiento_id) {
    const as: any = await db.get(`SELECT id, estado FROM asientos WHERE id=?`, [linea.asiento_id]);
    if (as && as.estado !== "borrador") {
      return NextResponse.json({ error: `El asiento #${as.id} de esta línea está ${as.estado}: no se puede cambiar la cuenta.` }, { status: 409 });
    }
    if (cuenta_contable_id === null || cuenta_contable_id === "") {
      return NextResponse.json({ error: "La línea ya tiene asiento. Desconciliala antes de quitarle la cuenta." }, { status: 409 });
    }
  }

  // La cuenta se escribe aparte: con COALESCE, elegir "— Sin cuenta —" (null) no la borraba
  if (cuenta_contable_id !== undefined) {
    await db.run(`UPDATE extractos_lineas SET cuenta_contable_id=? WHERE id=?`,
      [cuenta_contable_id === null || cuenta_contable_id === "" ? null : Number(cuenta_contable_id), params.lineaId]);
    // Mantener el asiento borrador alineado: la contrapartida (la que no es la cuenta del banco) pasa a la cuenta nueva
    if (cuentaCambia && linea.asiento_id && cuenta_contable_id) {
      const ctaBanco: any = await db.get(`SELECT cuenta_contable_id FROM cuentas_bancarias WHERE id=?`, [linea.cuenta_bancaria_id]);
      await db.run(`UPDATE asientos_lineas SET cuenta_id=? WHERE asiento_id=? AND cuenta_id <> ?`,
        [Number(cuenta_contable_id), linea.asiento_id, ctaBanco?.cuenta_contable_id ?? -1]);
    }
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

  let asientoGeneradoId: number | null = null;
  let aviso = "";

  // Desconciliar: borrar el asiento borrador que había generado la conciliación
  if (conciliado === false && linea.asiento_id) {
    await db.run(`DELETE FROM asientos_lineas WHERE asiento_id=?`, [linea.asiento_id]);
    await db.run(`DELETE FROM asientos WHERE id=? AND estado='borrador'`, [linea.asiento_id]);
    await db.run(`UPDATE extractos_lineas SET asiento_id=NULL WHERE id=?`, [params.lineaId]);
  }

  // Si se está marcando como conciliada (y aún no tiene asiento), generar asiento borrador
  // También cuenta una línea que ya estaba conciliada sin asiento y a la que ahora se le asigna la cuenta
  const estaConciliada = conciliado === true || (conciliado === undefined && !!linea.conciliado);
  const lineaConRef: any = estaConciliada ? await db.get(`SELECT * FROM extractos_lineas WHERE id=?`, [params.lineaId]) : null;
  if (estaConciliada && !linea.asiento_id && ["orden_pago", "factura_emitida"].includes(lineaConRef?.referencia_tipo)) {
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
