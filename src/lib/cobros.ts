import db from "@/lib/db";
import { asientoCobro } from "@/lib/asientos-auto";
import { puedeReversar, reversarAsientosDe } from "@/lib/asientos-reverso";

export class ErrorCobro extends Error {
  status: number;
  constructor(mensaje: string, status = 400) { super(mensaje); this.status = status; }
}

export type FacturaCobrada = { factura_id: number; importe: number };
/** Retención que el cliente practicó al pagar (con su certificado): Ganancias va a 11408 e IIBB a 11409. */
export type RetencionCobro = { tipo: "ganancias" | "iibb"; certificado_numero: string; importe: number; fecha?: string; certificado_path?: string; fuente?: string; observaciones?: string };
/** Cheque de terceros con el que se cobra: queda en cartera hasta que el extracto muestre el depósito. */
export type ChequeCobro = { banco: string; numero: string; fecha_emision?: string; fecha_cobro?: string; notas?: string };

/** Próximo número de recibo del año, con el mismo formato que usa la pantalla (RC-2026-000001; los anteriores de 3 dígitos siguen siendo válidos). */
export async function siguienteNumeroRecibo(fecha: string): Promise<string> {
  const anio = String(fecha).slice(0, 4);
  const prefijo = `RC-${anio}-`;
  const filas = await db.all(`SELECT numero FROM recibos_cobro WHERE numero LIKE ?`, [`${prefijo}%`]);
  const nums = filas.map((r: any) => parseInt(String(r.numero).slice(prefijo.length), 10)).filter((n: number) => !isNaN(n));
  return `${prefijo}${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(6, "0")}`;
}

/**
 * Registra un cobro una sola vez y lo deja impactado en todo el sistema:
 * recibo, facturas cobradas (estado + fecha de cobro, que es lo que toma la comisión del comercial),
 * asiento de cobro y, si viene de una línea del extracto, la línea queda conciliada con la factura.
 */
export async function registrarRecibo(p: {
  clienteId: number; numero?: string; fecha: string; importe: number; concepto?: string;
  medioCobro?: string; cuentaBancariaId?: number | null; facturas: FacturaCobrada[];
  usuario: string; lineaExtractoId?: number | null;
  /** Cobro con cheque de terceros (medio "cheque"): el importe del recibo es lo que entra en cartera. */
  cheque?: ChequeCobro; retenciones?: RetencionCobro[]; estadoAsiento?: "confirmado" | "borrador";
}): Promise<number> {
  const numero = (p.numero || "").trim() || await siguienteNumeroRecibo(p.fecha);
  if (await db.get(`SELECT id FROM recibos_cobro WHERE numero=?`, [numero])) throw new ErrorCobro(`Ya existe un recibo con el número ${numero}`, 409);
  if (!p.facturas.length) throw new ErrorCobro("Seleccioná al menos una factura a cobrar");
  let suma = 0;
  for (const f of p.facturas) {
    const fe: any = await db.get(`SELECT cliente_id, estado FROM facturas_emitidas WHERE id=?`, [Number(f.factura_id)]);
    if (!fe) throw new ErrorCobro(`La factura ${f.factura_id} no existe`);
    if (Number(fe.cliente_id) !== Number(p.clienteId)) throw new ErrorCobro(`La factura ${f.factura_id} es de otro cliente`);
    if (!["cobro_pendiente", "vencida"].includes(String(fe.estado))) {
      throw new ErrorCobro(`La factura ${f.factura_id} no está pendiente de cobro (estado: ${fe.estado})`);
    }
    suma += Number(f.importe) || 0;
  }
  const rets = (p.retenciones ?? []).filter(r => Number(r.importe) > 0);
  const totalRet = rets.reduce((a, r) => a + Number(r.importe), 0);
  if (p.medioCobro === "cheque") {
    if (!p.cheque?.banco?.trim() || !p.cheque?.numero?.trim()) throw new ErrorCobro("Para cobrar con cheque indicá el banco y el número del cheque");
    if (await db.get(`SELECT id FROM cheques WHERE tipo='recibido' AND banco=? COLLATE NOCASE AND numero=? AND estado<>'anulado'`, [p.cheque.banco.trim(), p.cheque.numero.trim()])) {
      throw new ErrorCobro(`El cheque ${p.cheque.banco} N° ${p.cheque.numero} ya está cargado`, 409);
    }
  }
  // Lo que entra (banco o cheque) más lo retenido por el cliente cancela las facturas
  if (Math.abs(suma - (Number(p.importe) + totalRet)) > 0.01) {
    throw new ErrorCobro(totalRet ? "El importe del recibo más las retenciones no coincide con la suma de las facturas imputadas" : "El importe del recibo no coincide con la suma de las facturas imputadas");
  }

  const r = await db.run(
    `INSERT INTO recibos_cobro (numero, fecha, cliente_id, importe, concepto, medio_cobro, cuenta_bancaria_id, creado_por)
     VALUES (?,?,?,?,?,?,?,?)`,
    [numero, p.fecha, Number(p.clienteId), Number(p.importe), p.concepto || "", p.medioCobro || "transferencia",
     p.cuentaBancariaId ? Number(p.cuentaBancariaId) : null, p.usuario]
  );
  const reciboId = Number(r.lastInsertRowid);
  for (const f of p.facturas) {
    await db.run(`INSERT INTO recibos_cobro_items (recibo_id, factura_id, importe) VALUES (?,?,?)`, [reciboId, Number(f.factura_id), Number(f.importe)]);
    // estado_cobro y fecha_cobro alimentan la comisión por cobrado, el aging y el Cash Flow
    await db.run(
      `UPDATE facturas_emitidas SET estado='cobrada', estado_cobro='Cobrado', fecha_cobro=? WHERE id=? AND estado IN ('cobro_pendiente','vencida')`,
      [p.fecha, Number(f.factura_id)]
    );
    if (p.lineaExtractoId) {
      await db.run(`UPDATE extractos_lineas SET conciliado=1, referencia_tipo='factura_emitida', referencia_id=? WHERE id=?`, [Number(f.factura_id), Number(p.lineaExtractoId)]);
    }
  }
  const cliente: any = await db.get(`SELECT razon_social FROM clientes WHERE id=?`, [Number(p.clienteId)]);
  for (const r of rets) {
    await db.run(
      `INSERT INTO retenciones_sufridas (recibo_id,tipo,certificado_numero,fecha,importe,certificado_path,fuente,observaciones,cuenta_codigo) VALUES (?,?,?,?,?,?,?,?,?)`,
      [reciboId, r.tipo, String(r.certificado_numero || ""), r.fecha || p.fecha, Number(r.importe), r.certificado_path || "", r.fuente || "Certificado", r.observaciones || "", r.tipo === "iibb" ? "11409" : "11408"]);
  }
  if (p.medioCobro === "cheque" && p.cheque) {
    await db.run(
      `INSERT INTO cheques (banco, numero, fecha_emision, fecha_cobro, beneficiario, importe, estado, moneda, notas, tipo, recibo_id, cliente_id, fecha_recepcion)
       VALUES (?,?,?,?,?,?, 'en_cartera','ARS',?, 'recibido', ?,?,?)`,
      [p.cheque.banco.trim(), p.cheque.numero.trim(), p.cheque.fecha_emision || "", p.cheque.fecha_cobro || "", String(cliente?.razon_social || ""), Number(p.importe),
       p.cheque.notas || "", reciboId, Number(p.clienteId), p.fecha]);
  }
  await asientoCobro(reciboId, p.estadoAsiento ?? "confirmado");
  const asiento: any = await db.get(
    `SELECT id FROM asientos WHERE referencia_id=? AND referencia_tipo='recibo_cobro' AND reversa_de IS NULL AND reversado_por IS NULL`, [reciboId]);
  if (asiento) await db.run(`UPDATE recibos_cobro SET asiento_id=? WHERE id=?`, [Number(asiento.id), reciboId]);
  return reciboId;
}

/** Anula un recibo y deshace todo lo que hizo: facturas a pendiente de cobro, cobro y fecha, línea de extracto liberada y asiento reversado. */
export async function anularRecibo(id: number, usuario: string): Promise<void> {
  const bloqueo = await puedeReversar("recibo_cobro", id);
  if (bloqueo) throw new ErrorCobro(bloqueo, 409);
  const recibo: any = await db.get(`SELECT anulado FROM recibos_cobro WHERE id=?`, [id]);
  if (!recibo || recibo.anulado) throw new ErrorCobro("El recibo no existe o ya está anulado", 404);
  const items = await db.all(`SELECT factura_id FROM recibos_cobro_items WHERE recibo_id=?`, [id]);
  for (const it of items) {
    await db.run(
      `UPDATE facturas_emitidas SET estado='cobro_pendiente', estado_cobro='No cobrado', fecha_cobro=NULL WHERE id=? AND estado='cobrada'`,
      [Number(it.factura_id)]
    );
    await db.run(
      `UPDATE extractos_lineas SET conciliado=0, referencia_tipo='', referencia_id=NULL WHERE referencia_tipo='factura_emitida' AND referencia_id=? AND asiento_id IS NULL`,
      [Number(it.factura_id)]
    );
  }
  // Un cheque que ya se depositó no se puede soltar: primero hay que revertir el depósito
  const ch: any = await db.get(`SELECT id, estado FROM cheques WHERE recibo_id=? AND tipo='recibido' AND estado<>'anulado'`, [id]);
  if (ch && ch.estado !== "en_cartera") throw new ErrorCobro(`El cheque de este recibo figura "${ch.estado}": revertí primero su depósito`, 409);
  if (ch) await db.run(`UPDATE cheques SET estado='anulado', notas=COALESCE(notas,'') || ' | Recibo anulado' WHERE id=?`, [ch.id]);
  await reversarAsientosDe("recibo_cobro", id, { motivo: "Recibo anulado", usuario });
  await db.run(`UPDATE recibos_cobro SET anulado=1 WHERE id=?`, [id]);
}
