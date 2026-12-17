/**
 * Generación automática de asientos contables.
 * Las cuentas se resuelven desde `plan_cuentas` usando los códigos en `parametros`.
 * Nunca hardcodea IDs ni valores impositivos.
 */
import db from "@/lib/db";

async function getCuentaId(clave: string): Promise<number | null> {
  const param = await db.get(`SELECT valor FROM parametros WHERE clave=?`, [clave]);
  if (!param) return null;
  const cuenta = await db.get(`SELECT id FROM plan_cuentas WHERE codigo=? AND activo=1`, [param.valor]);
  return cuenta ? Number(cuenta.id) : null;
}

// Se lee del texto AAAA-MM-DD: new Date() lo interpreta en UTC y en Argentina el día 1 caía en el mes anterior
function periodoDeDate(fecha: string) {
  return { anio: Number(fecha.slice(0, 4)), mes: Number(fecha.slice(5, 7)) };
}

async function insertarAsiento(
  fecha: string,
  descripcion: string,
  tipo: string,
  referenciaId: number,
  referenciaTipo: string,
  lineas: { cuenta_id: number; descripcion: string; debe: number; haber: number }[],
  estado: "confirmado" | "borrador" = "confirmado"
): Promise<number | null> {
  // Verificar que el período no esté cerrado
  const { anio, mes } = periodoDeDate(fecha);
  const periodo = await db.get(
    `SELECT cerrado FROM periodos_contables WHERE anio=? AND mes=?`,
    [anio, mes]
  );
  if (periodo?.cerrado) {
    console.warn(`Asiento no generado: período ${anio}/${mes} cerrado.`);
    return null;
  }

  // Verificar partida doble (tolerancia centavos)
  const sumDebe  = lineas.reduce((s, l) => s + l.debe, 0);
  const sumHaber = lineas.reduce((s, l) => s + l.haber, 0);
  if (Math.abs(sumDebe - sumHaber) > 0.01) {
    console.warn(`Asiento no balanceado: debe=${sumDebe} haber=${sumHaber}`);
    return null;
  }

  const r = await db.run(
    `INSERT INTO asientos (fecha,descripcion,tipo,referencia_id,referencia_tipo,anio,mes,estado)
     VALUES (?,?,?,?,?,?,?,?)`,
    [fecha, descripcion, tipo, referenciaId, referenciaTipo, anio, mes, estado]
  );
  const asientoId = Number(r.lastInsertRowid);

  for (const l of lineas) {
    await db.run(
      `INSERT INTO asientos_lineas (asiento_id,cuenta_id,descripcion,debe,haber) VALUES (?,?,?,?,?)`,
      [asientoId, l.cuenta_id, l.descripcion, l.debe, l.haber]
    );
  }
  return asientoId;
}

/** Asiento cuando una factura de compra pasa a pendiente_pago.
 *  Usa la cuenta contable del proveedor; si no tiene, no genera asiento. */
export async function asientoCompra(facturaId: number): Promise<void> {
  const existente = await db.get(
    `SELECT id FROM asientos WHERE referencia_id=? AND referencia_tipo='factura_recibida'`,
    [facturaId]
  );
  if (existente) return;

  const factura = await db.get(
    `SELECT fr.fecha_emision, fr.importe_neto, fr.importe_iva, fr.importe_total,
            fr.concepto, fr.tipo_comprobante, fr.numero, p.cuenta_contable_id
     FROM facturas_recibidas fr
     JOIN proveedores p ON p.id = fr.proveedor_id
     WHERE fr.id=?`,
    [facturaId]
  );
  if (!factura) return;

  // Sin cuenta del proveedor: no generar asiento (quedará en pendientes)
  if (!factura.cuenta_contable_id) return;

  const [cIvaCredito, cProveedores] = await Promise.all([
    getCuentaId("cuenta_iva_credito"),
    getCuentaId("cuenta_proveedores"),
  ]);
  if (!cIvaCredito || !cProveedores) return;

  const cGastos = Number(factura.cuenta_contable_id);
  const neto  = Number(factura.importe_neto)  || 0;
  let iva     = Number(factura.importe_iva)   || 0;
  const total = Number(factura.importe_total) || 0;
  // Redondeos de centavos en neto + IVA ≠ total: la diferencia va a la línea de IVA para que el asiento cierre
  const dif = total - neto - iva;
  if (Math.abs(iva) > 0.01 && Math.abs(dif) <= 0.05) iva = +(iva + dif).toFixed(2);
  const ref   = `${factura.tipo_comprobante}-${factura.numero}`;

  const lineas: { cuenta_id: number; descripcion: string; debe: number; haber: number }[] = [];
  if (Math.abs(iva) > 0.01) { // las NC llevan IVA negativo: también revierte el crédito fiscal
    lineas.push({ cuenta_id: cGastos,     descripcion: "Gasto",    debe: neto,  haber: 0 });
    lineas.push({ cuenta_id: cIvaCredito, descripcion: "IVA CF",   debe: iva,   haber: 0 });
  } else {
    lineas.push({ cuenta_id: cGastos,     descripcion: "Gasto",    debe: total, haber: 0 });
  }
  lineas.push({ cuenta_id: cProveedores, descripcion: "Proveedor", debe: 0, haber: total });

  await insertarAsiento(
    String(factura.fecha_emision),
    `Compra ${ref}`,
    "compra",
    facturaId,
    "factura_recibida",
    lineas
  );
}

/** Regenera asientos de todas las facturas de un proveedor al asignarle cuenta contable */
export async function regenerarAsientosProveedor(proveedorId: number): Promise<{ generados: number; errores: number }> {
  // Borrar asientos existentes de FR de este proveedor
  const frs = await db.all(
    `SELECT fr.id FROM facturas_recibidas fr WHERE fr.proveedor_id = ? AND fr.estado NOT IN ('anulada','anulada_nc','rechazada')`,
    [proveedorId]
  );
  let generados = 0, errores = 0;
  for (const fr of frs) {
    // Borrar asiento previo si existe
    const a = await db.get(`SELECT id FROM asientos WHERE referencia_id=? AND referencia_tipo='factura_recibida'`, [fr.id]);
    if (a) {
      await db.run(`DELETE FROM asientos_lineas WHERE asiento_id=?`, [a.id]);
      await db.run(`DELETE FROM asientos WHERE id=?`, [a.id]);
    }
    try {
      await asientoCompra(Number(fr.id));
      const creado = await db.get(`SELECT id FROM asientos WHERE referencia_id=? AND referencia_tipo='factura_recibida' AND tipo='compra'`, [fr.id]);
      if (creado) {
        // Mismo estado que el resto de los asientos de compra generados en lote: se revisan antes de confirmar
        await db.run(`UPDATE asientos SET estado='borrador' WHERE id=?`, [creado.id]);
        generados++;
      }
    } catch {
      errores++;
    }
  }
  return { generados, errores };
}

/** Asiento cuando se emite una factura de venta */
export async function asientoVenta(facturaId: number): Promise<void> {
  const existente = await db.get(
    `SELECT id FROM asientos WHERE referencia_id=? AND referencia_tipo='factura_emitida'`,
    [facturaId]
  );
  if (existente) return;

  const factura = await db.get(
    `SELECT fecha_emision, importe_neto, importe_iva, importe_total, concepto, tipo_comprobante, numero
     FROM facturas_emitidas WHERE id=?`,
    [facturaId]
  );
  if (!factura) return;

  const [cClientes, cVentas, cIvaDebito] = await Promise.all([
    getCuentaId("cuenta_creditos_clientes"),
    getCuentaId("cuenta_ventas_default"),
    getCuentaId("cuenta_iva_debito"),
  ]);
  if (!cClientes || !cVentas || !cIvaDebito) return;

  const neto  = Number(factura.importe_neto)  || 0;
  const iva   = Number(factura.importe_iva)   || 0;
  const total = Number(factura.importe_total) || 0;
  const ref   = `${factura.tipo_comprobante}-${factura.numero}`;

  await insertarAsiento(
    String(factura.fecha_emision),
    `Venta ${ref} – ${factura.concepto || ""}`.trim(),
    "automatico_venta",
    facturaId,
    "factura_emitida",
    [
      { cuenta_id: cClientes,  descripcion: "Crédito cliente", debe: total, haber: 0    },
      { cuenta_id: cVentas,    descripcion: "Venta",           debe: 0,     haber: neto },
      { cuenta_id: cIvaDebito, descripcion: "IVA DF",          debe: 0,     haber: iva  },
    ]
  );
}

/** Asiento cuando se registra un recibo de cobro */
export async function asientoCobro(reciboId: number): Promise<void> {
  const existente = await db.get(
    `SELECT id FROM asientos WHERE referencia_id=? AND referencia_tipo='recibo_cobro'`,
    [reciboId]
  );
  if (existente) return;

  const recibo = await db.get(
    `SELECT rc.fecha, rc.numero, rc.importe, rc.concepto, rc.cuenta_bancaria_id,
            c.razon_social as cliente_nombre
     FROM recibos_cobro rc JOIN clientes c ON c.id = rc.cliente_id
     WHERE rc.id=?`,
    [reciboId]
  );
  if (!recibo) return;

  const [cClientes, cBanco] = await Promise.all([
    getCuentaId("cuenta_creditos_clientes"),
    getCuentaId("cuenta_banco_default"),
  ]);
  // Si el recibo indica la cuenta bancaria donde se cobró, el ingreso va a su cuenta contable
  let cBancoCobro = cBanco;
  if (recibo.cuenta_bancaria_id) {
    const cb = await db.get(`SELECT cuenta_contable_id FROM cuentas_bancarias WHERE id=?`, [Number(recibo.cuenta_bancaria_id)]);
    if (cb?.cuenta_contable_id) cBancoCobro = Number(cb.cuenta_contable_id);
  }
  if (!cClientes || !cBancoCobro) return;

  const importe = Number(recibo.importe);

  await insertarAsiento(
    String(recibo.fecha),
    `Cobro recibo ${recibo.numero} – ${recibo.cliente_nombre}`,
    "automatico_cobro",
    reciboId,
    "recibo_cobro",
    [
      { cuenta_id: cBancoCobro, descripcion: "Ingreso banco", debe: importe, haber: 0     },
      { cuenta_id: cClientes,  descripcion: "Cancelación cliente", debe: 0, haber: importe },
    ]
  );
}

/** Asiento cuando una orden de pago se registra como pagada.
 *  Devuelve el id del asiento o el motivo por el que no se generó (nunca lanza por eso). */
export async function asientoPago(
  ordenId: number,
  estado: "confirmado" | "borrador" = "confirmado"
): Promise<{ id: number | null; motivo?: string }> {
  const existente = await db.get(
    `SELECT id FROM asientos WHERE referencia_id=? AND referencia_tipo='orden_pago'`,
    [ordenId]
  );
  if (existente) return { id: Number(existente.id) };

  const orden = await db.get(
    `SELECT fecha, numero, importe_bruto, total_retenciones, importe_neto FROM ordenes_pago WHERE id=?`,
    [ordenId]
  );
  if (!orden) return { id: null, motivo: "La orden de pago no existe" };

  const [cProveedores, cBanco, cRetenciones] = await Promise.all([
    getCuentaId("cuenta_proveedores"),
    getCuentaId("cuenta_banco_default"),
    getCuentaId("cuenta_retenciones_pagar"),
  ]);
  if (!cProveedores || !cBanco || !cRetenciones) {
    return { id: null, motivo: "Faltan cuentas en parámetros (proveedores, banco o retenciones a pagar)" };
  }

  const bruto = Number(orden.importe_bruto);
  const ret   = Number(orden.total_retenciones);
  const neto  = Number(orden.importe_neto);

  const lineas: { cuenta_id: number; descripcion: string; debe: number; haber: number }[] = [
    { cuenta_id: cProveedores, descripcion: "Cancelación proveedor", debe: bruto, haber: 0 },
    { cuenta_id: cBanco,       descripcion: "Egreso banco",          debe: 0, haber: neto },
  ];
  if (ret > 0) {
    lineas.push({ cuenta_id: cRetenciones, descripcion: "Retenciones practicadas", debe: 0, haber: ret });
  }

  const id = await insertarAsiento(
    String(orden.fecha),
    `Pago ${orden.numero}`,
    "automatico_pago",
    ordenId,
    "orden_pago",
    lineas,
    estado
  );
  return id
    ? { id }
    : { id: null, motivo: "No se generó: período cerrado o asiento no balanceado (bruto ≠ neto + retenciones)" };
}
