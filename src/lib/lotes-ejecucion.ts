import db from "@/lib/db";
import { asientoPago } from "@/lib/asientos-auto";
import { factorRetencion } from "@/lib/retenciones-exclusion";
import { esNC, validarNetosPorProveedor, SQL_MISMO_REGIMEN } from "@/lib/lotes-pagos-util";
import { actualizarEstadoFacturas, generarCertificados } from "@/lib/ordenes-pago";

export class ErrorLote extends Error {}

type RetGuardar = { config_id: number; tipo: string; descripcion: string; codigo_regimen: string; base_calculo: number; alicuota: number; importe: number };

/** Retención de un proveedor para un pago (régimen 094, acumulado mensual, exenciones). La usa la ejecución del lote y la vista previa del lote aprobado. */
async function calcularRetencionesGrupo(
  grupo: { proveedorId: number | null }, totalNetoFacturas: number, fechaPago: string, retConfig: any[], numero: string, avisos: string[]
): Promise<{ totalRet: number; retsAGuardar: RetGuardar[] }> {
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

  return { totalRet, retsAGuardar };
}

/**
 * Vista previa de un lote (antes de ejecutarlo): por proveedor, el bruto, la retención calculada y el monto neto a pagar,
 * que es lo que sale por banco. Usa exactamente el mismo cálculo que la ejecución.
 */
export async function previsualizarLote(loteId: number): Promise<{ proveedor_id: number | null; nombre: string; bruto: number; retencion: number; neto: number; avisos: string[] }[]> {
  const lote: any = await db.get(`SELECT * FROM lotes_pago WHERE id = ?`, [loteId]);
  if (!lote) throw new ErrorLote("El lote no existe");
  const items: any[] = await db.all(
    `SELECT lpi.*, fr.proveedor_id AS fr_proveedor_id, fr.importe_neto AS fr_importe_neto, fr.importe_total AS fr_importe_total, fr.tipo_comprobante AS fr_tipo
     FROM lotes_pago_items lpi LEFT JOIN facturas_recibidas fr ON fr.id = lpi.factura_id WHERE lpi.lote_id = ?`, [loteId]);
  const fechaPago = lote.fecha_pago || lote.fecha || new Date().toISOString().split("T")[0];
  const retConfig: any[] = await db.all(`SELECT * FROM retenciones_config WHERE activo=1`, []);
  const grupos = new Map<string, { items: any[]; proveedorId: number | null; nombre: string }>();
  for (const item of items) {
    const provId = item.proveedor_id || item.fr_proveedor_id;
    const key = provId ? String(provId) : (item.cuit || item.proveedor || "sin_proveedor");
    if (!grupos.has(key)) grupos.set(key, { items: [], proveedorId: provId ? Number(provId) : null, nombre: item.proveedor || "" });
    grupos.get(key)!.items.push(item);
  }
  const out = [];
  for (const g of Array.from(grupos.values())) {
    const bruto = g.items.reduce((s: number, i: any) => s + (Number(i.importe) || 0), 0);
    const base = g.items.filter((i: any) => !i.sin_retencion).reduce((s: number, i: any) => {
      const total = Number(i.fr_importe_total), neto = Number(i.fr_importe_neto), pago = Number(i.importe) || 0;
      return s + (neto && total ? neto * pago / total : pago);
    }, 0);
    const avisos: string[] = [];
    const { totalRet } = await calcularRetencionesGrupo(g, base, fechaPago, retConfig, "", avisos);
    out.push({ proveedor_id: g.proveedorId, nombre: g.nombre, bruto, retencion: totalRet, neto: bruto - totalRet, avisos });
  }
  return out;
}


/**
 * Ejecuta un lote aprobado: genera sola una OP por proveedor (con sus facturas, retenciones,
 * certificado y asiento de pago), marca las facturas pagadas y deja todo pendiente de conciliar.
 * Es la ÚNICA forma de pasar un lote a "ejecutado": no hay camino que lo marque sin generar sus OPs.
 */
export async function ejecutarLote(loteId: number): Promise<{ avisos: string[]; ops: number[] }> {
  const lote: any = await db.get(`SELECT * FROM lotes_pago WHERE id = ?`, [loteId]);
  if (!lote) throw new ErrorLote("El lote no existe");
  if (lote.estado === "ejecutado") throw new ErrorLote("El lote ya está ejecutado");
  const opsCreadas: number[] = [];

  // Generar OPs: una por proveedor
  const items: any[] = await db.all(
    `SELECT lpi.*, fr.proveedor_id AS fr_proveedor_id, fr.importe_neto AS fr_importe_neto, fr.importe_total AS fr_importe_total, fr.tipo_comprobante AS fr_tipo
     FROM lotes_pago_items lpi
     LEFT JOIN facturas_recibidas fr ON fr.id = lpi.factura_id
     WHERE lpi.lote_id = ? AND lpi.op_id IS NULL`,
    [loteId]
  );

  // Un lote viejo puede traer una NC sola o que deja el pago en cero: no se ejecuta sin corregirlo
  const errNetos = await validarNetosPorProveedor(items.map(i => ({ factura_id: i.factura_id, importe: Number(i.importe) })));
  if (errNetos) throw new ErrorLote(errNetos);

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
    const { totalRet, retsAGuardar } = await calcularRetencionesGrupo(grupo, totalNetoFacturas, fechaPago, retConfig, numero, avisos);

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
    opsCreadas.push(opId);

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
    await generarCertificados(opId).catch(e => avisos.push(`${numero}: no se pudieron numerar los certificados de retención (${e?.message || e})`));
    const asiento = await asientoPago(opId, "borrador");
    if (!asiento.id) avisos.push(`${numero}: no se generó el asiento de pago (${asiento.motivo})`);
  }

  await db.run(`UPDATE lotes_pago SET estado='ejecutado', ejecutado_en=datetime('now','localtime'), comprobantes_completos_en=NULL WHERE id=?`, [loteId]);
  return { avisos, ops: opsCreadas };
}
