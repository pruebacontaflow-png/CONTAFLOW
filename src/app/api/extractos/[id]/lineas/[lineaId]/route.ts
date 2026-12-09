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

  // Actualizar campos de la línea
  await db.run(
    `UPDATE extractos_lineas SET
       categoria=COALESCE(?,categoria),
       cuenta_contable_id=COALESCE(?,cuenta_contable_id),
       conciliado=COALESCE(?,conciliado),
       referencia_tipo=COALESCE(?,referencia_tipo),
       referencia_id=COALESCE(?,referencia_id),
       observaciones=COALESCE(?,observaciones)
     WHERE id=?`,
    [
      categoria !== undefined ? categoria : null,
      cuenta_contable_id !== undefined ? cuenta_contable_id : null,
      conciliado !== undefined ? (conciliado ? 1 : 0) : null,
      referencia_tipo !== undefined ? referencia_tipo : null,
      referencia_id !== undefined ? referencia_id : null,
      observaciones !== undefined ? observaciones : null,
      params.lineaId,
    ]
  );

  // Si se está marcando como conciliada (y aún no tiene asiento), generar asiento borrador
  if (conciliado && !linea.asiento_id) {
    const lineaActual: any = await db.get(`SELECT * FROM extractos_lineas WHERE id=?`, [params.lineaId]);
    const cuentaContrapartidaId = cuenta_contable_id ?? lineaActual?.cuenta_contable_id;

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
    }
  }

  return NextResponse.json({ ok: true });
}
