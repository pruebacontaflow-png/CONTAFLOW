import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { esNC, validarNetosPorProveedor } from "@/lib/lotes-pagos-util";
import { ejecutarLote, ErrorLote, previsualizarLote } from "@/lib/lotes-ejecucion";
import { estadoComprobantesLote } from "@/lib/comprobantes-pago";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  try {
    const lote = await db.get(`SELECT * FROM lotes_pago WHERE id = ?`, [params.id]);
    if (!lote) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    const items = await db.all(
      `SELECT lpi.*,
              COALESCE(fr.numero, '') AS numero,
              COALESCE(fr.tipo_comprobante, lpi.comprobante) AS tipo_comprobante,
              COALESCE(p.razon_social, lpi.proveedor) AS proveedor_nombre,
              COALESCE(lpi.proveedor_id, fr.proveedor_id) AS prov_id,
              op.numero AS op_numero,
              op.id AS op_id_real,
              op.importe_neto AS op_neto,
              op.total_retenciones AS op_retenciones
       FROM lotes_pago_items lpi
       LEFT JOIN facturas_recibidas fr ON fr.id = lpi.factura_id
       LEFT JOIN proveedores p ON p.id = COALESCE(lpi.proveedor_id, fr.proveedor_id)
       LEFT JOIN ordenes_pago op ON op.id = lpi.op_id
       WHERE lpi.lote_id = ?`,
      [params.id]
    );
    // Lote aprobado: retención calculada antes del pago y monto neto a pagar por proveedor (lo que sale por banco)
    const previa = ["pendiente", "aprobado"].includes((lote as any).estado) ? await previsualizarLote(Number(params.id)) : null;
    // Lote ejecutado: cuántos comprobantes de pago tiene y cuántos faltan
    const comprobantes = (lote as any).estado === "ejecutado" ? await estadoComprobantesLote(Number(params.id)) : null;
    return NextResponse.json({ ...lote, items, previa, comprobantes });
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  const userRole = (session.user as any).role;
  const isAdmin = userRole === "admin";
  const userEmail = (session.user as any).email || "";
  const userId = (session.user as any).id;

  // Permisos del usuario (el contador sin permisos queda en solo lectura)
  const userRow: any = userId ? await db.get("SELECT permisos FROM usuarios WHERE id=?", [userId]) : null;
  let permisos: string[] = [];
  try { permisos = JSON.parse(userRow?.permisos || "[]"); } catch { permisos = []; }
  const puedeArmar    = isAdmin || permisos.includes("armar_lotes");
  const puedeAprobar  = isAdmin || permisos.includes("aprobar_lotes");

  try {
    const body = await req.json();
    const { estado } = body;
    const lote: any = await db.get(`SELECT * FROM lotes_pago WHERE id = ?`, [params.id]);
    if (!lote) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

    // Sacar una factura de un lote pendiente de aprobación (antes de aprobarlo)
    if (body.accion === "quitar_item") {
      if (!puedeAprobar) return NextResponse.json({ error: "Sin permisos para modificar lotes pendientes" }, { status: 403 });
      if (lote.estado !== "pendiente") {
        return NextResponse.json({ error: "Solo se puede sacar una factura de un lote pendiente de aprobación" }, { status: 400 });
      }
      const itemsLote: any[] = await db.all(
        `SELECT lpi.id, lpi.factura_id, lpi.importe, fr.proveedor_id, fr.tipo_comprobante
         FROM lotes_pago_items lpi LEFT JOIN facturas_recibidas fr ON fr.id = lpi.factura_id
         WHERE lpi.lote_id = ?`,
        [params.id]
      );
      const item = itemsLote.find(i => Number(i.id) === Number(body.item_id));
      if (!item) return NextResponse.json({ error: "El ítem no está en este lote" }, { status: 404 });
      // Si se saca la última factura de un proveedor, sus NC no pueden quedar solas en el lote: salen con ella
      const aBorrar = new Set<number>([Number(item.id)]);
      if (item.proveedor_id && !esNC(item.tipo_comprobante)) {
        const delProveedor = itemsLote.filter(i => i.proveedor_id === item.proveedor_id && Number(i.id) !== Number(item.id));
        if (delProveedor.length > 0 && delProveedor.every(i => esNC(i.tipo_comprobante))) delProveedor.forEach(i => aBorrar.add(Number(i.id)));
      }
      const quedan = itemsLote.filter(i => !aBorrar.has(Number(i.id)));
      if (quedan.length === 0) {
        return NextResponse.json({ error: "El lote quedaría vacío: rechazalo en lugar de sacar la última factura" }, { status: 400 });
      }
      const errNetos = await validarNetosPorProveedor(quedan.map(i => ({ factura_id: i.factura_id, importe: Number(i.importe) })));
      if (errNetos) return NextResponse.json({ error: errNetos }, { status: 400 });
      for (const id of Array.from(aBorrar)) {
        await db.run(`DELETE FROM lotes_pago_items WHERE id = ? AND lote_id = ?`, [id, params.id]);
      }
      await db.run(
        `UPDATE lotes_pago SET total = (SELECT COALESCE(SUM(importe),0) FROM lotes_pago_items WHERE lote_id = ?) WHERE id = ?`,
        [params.id, params.id]
      );
      return NextResponse.json({ ok: true });
    }

    // Un lote solo avanza en orden: borrador → pendiente → aprobado → ejecutado (rechazar: borrador o pendiente).
    // Así no hay forma de marcarlo ejecutado sin pasar por ejecutarLote, que genera sus OPs, ni de reabrir uno ya ejecutado.
    const previos: Record<string, string[]> = { pendiente: ["borrador"], aprobado: ["pendiente"], ejecutado: ["aprobado"], cancelado: ["borrador", "pendiente"] };
    if (!previos[estado]) return NextResponse.json({ error: "Estado inválido" }, { status: 400 });
    if (!previos[estado].includes(String(lote.estado))) {
      return NextResponse.json({ error: `Un lote ${lote.estado} no puede pasar a ${estado}` }, { status: 409 });
    }

    // Transiciones permitidas según permisos
    const ahora = new Date().toISOString();
    if (estado === "pendiente") {
      if (!puedeArmar) return NextResponse.json({ error: "Sin permiso para armar lotes" }, { status: 403 });
      await db.run(
        `UPDATE lotes_pago SET estado='pendiente', enviado_a_aprobar_por=?, enviado_a_aprobar_en=? WHERE id=?`,
        [userEmail, ahora, params.id]
      );
    } else if (estado === "aprobado") {
      if (!puedeAprobar) return NextResponse.json({ error: "Sin permisos para aprobar" }, { status: 403 });
      await db.run(
        `UPDATE lotes_pago SET estado='aprobado', aprobado_por=?, aprobado_en=? WHERE id=?`,
        [userEmail, ahora, params.id]
      );
    } else if (estado === "cancelado") {
      if (!puedeAprobar) return NextResponse.json({ error: "Sin permisos para cancelar" }, { status: 403 });
      await db.run(`UPDATE lotes_pago SET estado='cancelado' WHERE id=?`, [params.id]);
    } else if (estado === "ejecutado") {
      if (!puedeAprobar) return NextResponse.json({ error: "Sin permisos para ejecutar lotes" }, { status: 403 });

      try {
        const r = await ejecutarLote(Number(params.id));
        return NextResponse.json({ ok: true, avisos: r.avisos, ops: r.ops.length });
      } catch (e) {
        if (e instanceof ErrorLote) return NextResponse.json({ error: e.message }, { status: 400 });
        throw e;
      }
    } else {
      return NextResponse.json({ error: "Estado inválido" }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  try {
    const lote: any = await db.get(`SELECT estado FROM lotes_pago WHERE id = ?`, [params.id]);
    if (!lote) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    const conOps: any = await db.get(`SELECT COUNT(*) AS n FROM lotes_pago_items WHERE lote_id = ? AND op_id IS NOT NULL`, [params.id]);
    if (lote.estado === "ejecutado" || Number(conOps?.n) > 0) {
      return NextResponse.json({ error: "El lote ya generó órdenes de pago: no se puede borrar. Anulá sus OP si hay que deshacerlo." }, { status: 409 });
    }
    await db.run(`DELETE FROM lotes_pago_items WHERE lote_id = ?`, [params.id]);
    await db.run(`DELETE FROM lotes_pago WHERE id = ?`, [params.id]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
