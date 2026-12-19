import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { asientoPago } from "@/lib/asientos-auto";
import { factorRetencion } from "@/lib/retenciones-exclusion";
import { esNC, validarNetosPorProveedor, SQL_MISMO_REGIMEN } from "@/lib/lotes-pagos-util";
import { actualizarEstadoFacturas } from "@/lib/ordenes-pago";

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
    return NextResponse.json({ ...lote, items });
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

      // Generar OPs: una por proveedor
      const items: any[] = await db.all(
        `SELECT lpi.*, fr.proveedor_id AS fr_proveedor_id, fr.importe_neto AS fr_importe_neto, fr.importe_total AS fr_importe_total, fr.tipo_comprobante AS fr_tipo
         FROM lotes_pago_items lpi
         LEFT JOIN facturas_recibidas fr ON fr.id = lpi.factura_id
         WHERE lpi.lote_id = ? AND lpi.op_id IS NULL`,
        [params.id]
      );

      // Un lote viejo puede traer una NC sola o que deja el pago en cero: no se ejecuta sin corregirlo
      const errNetos = await validarNetosPorProveedor(items.map(i => ({ factura_id: i.factura_id, importe: Number(i.importe) })));
      if (errNetos) return NextResponse.json({ error: errNetos }, { status: 400 });

      const fechaPago = lote.fecha_pago || lote.fecha || new Date().toISOString().split("T")[0];
      const year = Number(String(fechaPago).slice(0, 4));
      const avisos: string[] = [];

      // Agrupar por proveedor (proveedor_id o cuit como fallback)
      const grupos = new Map<string, { items: any[]; proveedorId: number | null; cuit: string; nombre: string; cbu: string }>();
      for (const item of items) {
        const provId = item.proveedor_id || item.fr_proveedor_id;
        const key = provId ? String(provId) : (item.cuit || item.proveedor || "sin_proveedor");
        if (!grupos.has(key)) {
          grupos.set(key, { items: [], proveedorId: provId ? Number(provId) : null, cuit: item.cuit || "", nombre: item.proveedor || "", cbu: item.cbu || "" });
        }
        grupos.get(key)!.items.push(item);
      }

      // Cargar config de retenciones activas
      const retConfig: any[] = await db.all(`SELECT * FROM retenciones_config WHERE activo=1`, []);

      for (const grupo of Array.from(grupos.values())) {
        const totalBruto = grupo.items.reduce((s: number, i: any) => s + (Number(i.importe) || 0), 0);
        // Base: neto en proporción a lo que se paga de cada factura (un saldo parcial no vuelve a tributar por el total)
        const totalNetoFacturas = grupo.items.filter((i: any) => !i.sin_retencion).reduce((s: number, i: any) => {
          const total = Number(i.fr_importe_total), neto = Number(i.fr_importe_neto), pago = Number(i.importe) || 0;
          return s + (neto && total ? neto * pago / total : pago);
        }, 0);

        // Calcular próximo número OP
        const prefix = `OP ${year}-`;
        const existing: any[] = await db.all(`SELECT numero FROM ordenes_pago WHERE numero LIKE ?`, [`${prefix}%`]);
        const nums = existing.map((r: any) => parseInt(String(r.numero).replace(prefix, ""), 10)).filter((n: number) => !isNaN(n));
        const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
        const numero = `${prefix}${String(next).padStart(4, "0")}`;

        // Calcular retenciones (régimen 094, acumulado mensual)
        let totalRet = 0;
        const retsAGuardar: { config_id: number; tipo: string; descripcion: string; codigo_regimen: string; base_calculo: number; alicuota: number; importe: number }[] = [];

        for (const cfg of retConfig) {
          if (cfg.tipo !== "ganancias_sicore") continue;
          const base = totalNetoFacturas;
          if (base <= 0) continue;

          let acumuladoMes = 0;
          if (cfg.acumula_mensual && grupo.proveedorId) {
            const mes = fechaPago.slice(0, 7);
            const acRow: any = await db.get(
              `SELECT COALESCE(SUM(ra.base_calculo), 0) AS acum
               FROM retenciones_aplicadas ra
               JOIN ordenes_pago op ON op.id = ra.orden_pago_id AND COALESCE(ra.anulada,0)=0
               WHERE ${SQL_MISMO_REGIMEN} AND op.proveedor_id = ?
                 AND substr(op.fecha, 1, 7) = ?
                 AND op.estado IN ('emitida','pagada')`,
              [cfg.id, cfg.codigo_regimen, grupo.proveedorId, mes]
            );
            acumuladoMes = Number(acRow?.acum) || 0;
          }

          const mni = Number(cfg.minimo_no_imponible) || 0;
          const alic = Number(cfg.alicuota) || 0;
          let importe = 0;
          if (cfg.acumula_mensual) {
            if (acumuladoMes + base > mni) {
              importe = Math.max(0, (acumuladoMes + base - mni) * alic);
              // Restar lo ya retenido este mes
              const yaRetenidoRow: any = await db.get(
                `SELECT COALESCE(SUM(ra.importe), 0) AS ya
                 FROM retenciones_aplicadas ra
                 JOIN ordenes_pago op ON op.id = ra.orden_pago_id AND COALESCE(ra.anulada,0)=0
                 WHERE ${SQL_MISMO_REGIMEN} AND op.proveedor_id = ?
                   AND substr(op.fecha, 1, 7) = ?
                   AND op.estado IN ('emitida','pagada')`,
                [cfg.id, cfg.codigo_regimen, grupo.proveedorId, fechaPago.slice(0, 7)]
              );
              importe = Math.max(0, importe - (Number(yaRetenidoRow?.ya) || 0));
            }
          } else {
            if (base > mni) importe = (base - mni) * alic;
          }
          // Exención / certificado de exclusión vigente del proveedor
          if (importe > 0 && grupo.proveedorId) {
            const provEx: any = await db.get(`SELECT exento_ganancias, exento_iibb, exclusion_ganancias_cert, exclusion_ganancias_pct, exclusion_ganancias_desde, exclusion_ganancias_hasta FROM proveedores WHERE id = ?`, [grupo.proveedorId]);
            const { factor, motivo } = factorRetencion(provEx, cfg.tipo, fechaPago);
            if (factor < 1) { importe = importe * factor; avisos.push(`${numero}: ${motivo}${factor > 0 ? " — retención reducida" : " — no se retiene"}`); }
          }
          importe = Math.round(importe * 100) / 100;
          if (importe > 0) {
            totalRet += importe;
            retsAGuardar.push({ config_id: cfg.id, tipo: cfg.tipo, descripcion: cfg.descripcion, codigo_regimen: cfg.codigo_regimen, base_calculo: base, alicuota: alic, importe });
          }
        }

        const neto = totalBruto - totalRet;

        // Crear la OP
        const opRes: any = await db.run(
          `INSERT INTO ordenes_pago
             (numero, fecha, nombre_en_banco, cuit_proveedor, proveedor_id, importe_bruto,
              total_retenciones, importe_neto, estado, concepto, origen)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          [
            numero,
            fechaPago,
            grupo.nombre,
            grupo.cuit,
            grupo.proveedorId,
            totalBruto,
            totalRet,
            neto,
            "pagada",
            `Lote ${lote.nombre}`,
            "lote_pago",
          ]
        );
        const opId = Number(opRes.lastInsertRowid);

        // Guardar retenciones
        for (const r of retsAGuardar) {
          await db.run(
            `INSERT INTO retenciones_aplicadas (orden_pago_id, config_id, tipo, descripcion, codigo_regimen, base_calculo, alicuota, importe)
             VALUES (?,?,?,?,?,?,?,?)`,
            [opId, r.config_id, r.tipo, r.descripcion, r.codigo_regimen, r.base_calculo, r.alicuota, r.importe]
          );
        }

        // Vincular items a la OP y guardar ordenes_pago_items
        for (const item of grupo.items) {
          await db.run(`UPDATE lotes_pago_items SET op_id = ? WHERE id = ?`, [opId, item.id]);

          if (item.factura_id) {
            await db.run(
              `INSERT OR IGNORE INTO ordenes_pago_items (orden_pago_id, factura_id, importe, descripcion)
               VALUES (?,?,?,?)`,
              [opId, item.factura_id, Number(item.importe), item.descripcion || ""]
            );
            if (esNC(item.fr_tipo)) {
              // La NC no se paga: se aplicó contra las facturas de esta OP
              await db.run(
                `UPDATE facturas_recibidas SET estado = 'nc_aplicada', fecha_pago = ?, numero_op = ? WHERE id = ?`,
                [fechaPago, numero, item.factura_id]
              );
            } else {
              // Marcar factura como pagada + pendiente de conciliar
              await db.run(
                `UPDATE facturas_recibidas
                 SET estado = 'pagada', estado_pago = 'pagado', fecha_pago = ?, numero_op = ?,
                     pendiente_conciliar = 1
                 WHERE id = ?`,
                [fechaPago, numero, item.factura_id]
              );
            }
          }
        }

        // Si algún ítem no alcanza a cubrir la factura, vuelve a quedar pendiente
        await actualizarEstadoFacturas(grupo.items.filter((i: any) => i.factura_id && !esNC(i.fr_tipo)).map((i: any) => Number(i.factura_id)));

        // Asiento de pago, igual que las OP históricas: Debe proveedores / Haber banco (y retenciones a pagar). Queda en borrador.
        const asiento = await asientoPago(opId, "borrador");
        if (!asiento.id) avisos.push(`${numero}: no se generó el asiento de pago (${asiento.motivo})`);
      }

      await db.run(`UPDATE lotes_pago SET estado='ejecutado' WHERE id=?`, [params.id]);
      return NextResponse.json({ ok: true, avisos });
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
    await db.run(`DELETE FROM lotes_pago_items WHERE lote_id = ?`, [params.id]);
    await db.run(`DELETE FROM lotes_pago WHERE id = ?`, [params.id]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
