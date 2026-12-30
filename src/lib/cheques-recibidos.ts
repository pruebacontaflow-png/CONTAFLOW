/**
 * Cheques de terceros recibidos en un cobro (Etapa 11, cierre).
 * El cobro con cheque deja el importe en "Valores a depositar" (cartera). Cuando el extracto muestra el depósito, el sistema propone
 * conciliarlo (cartera → banco) y, con la confirmación del usuario, el cheque queda depositado y el asiento pasa el importe al banco.
 */
import db from "@/lib/db";
import { insertarAsiento } from "@/lib/asientos-auto";
import { reversarAsiento } from "@/lib/asientos-reverso";

export class ErrorCheque extends Error {
  status: number;
  constructor(mensaje: string, status = 400) { super(mensaje); this.status = status; }
}

const dias = (a: string, b: string) => Math.round((new Date(a).getTime() - new Date(b).getTime()) / 86400000);
/** Ventana en la que un crédito del extracto puede ser el depósito de un cheque recibido (días desde que se recibió). */
export const VENTANA_DEPOSITO_DIAS = 90;

/** Cheques recibidos en cartera que coinciden (importe exacto, fecha posterior a la recepción) con un crédito del extracto. */
export async function chequesParaLinea(linea: { fecha: string; credito: number }): Promise<any[]> {
  if (!(Number(linea.credito) > 0)) return [];
  const cheques: any[] = await db.all(
    `SELECT ch.*, c.razon_social AS cliente, rc.numero AS recibo FROM cheques ch
     LEFT JOIN clientes c ON c.id=ch.cliente_id LEFT JOIN recibos_cobro rc ON rc.id=ch.recibo_id
     WHERE ch.tipo='recibido' AND ch.estado='en_cartera'`);
  return cheques.filter(ch => Math.abs(Number(ch.importe) - Number(linea.credito)) < 0.01 &&
    String(ch.fecha_recepcion || "") <= String(linea.fecha) && dias(String(linea.fecha), String(ch.fecha_recepcion || linea.fecha)) <= VENTANA_DEPOSITO_DIAS);
}

/** Registra el depósito del cheque: línea del extracto conciliada, cheque depositado y asiento Banco / Valores a depositar. */
export async function depositarCheque(chequeId: number, lineaId: number, usuario: string): Promise<{ asiento_id: number | null }> {
  const ch: any = await db.get(`SELECT * FROM cheques WHERE id=? AND tipo='recibido'`, [chequeId]);
  if (!ch) throw new ErrorCheque("El cheque no existe", 404);
  if (ch.estado !== "en_cartera") throw new ErrorCheque(`El cheque figura "${ch.estado}", no está en cartera`, 409);
  const linea: any = await db.get(
    `SELECT el.*, eb.cuenta_bancaria_id FROM extractos_lineas el JOIN extractos_bancarios eb ON eb.id=el.extracto_id WHERE el.id=?`, [lineaId]);
  if (!linea) throw new ErrorCheque("La línea del extracto no existe", 404);
  if (linea.conciliado) throw new ErrorCheque("Esa línea del extracto ya está conciliada", 409);
  if (!(await chequesParaLinea(linea)).some(x => Number(x.id) === chequeId)) throw new ErrorCheque("La línea no coincide con el cheque (importe o fecha)", 409);

  const banco: any = await db.get(`SELECT cuenta_contable_id FROM cuentas_bancarias WHERE id=?`, [Number(linea.cuenta_bancaria_id)]);
  const param: any = await db.get(`SELECT valor FROM parametros WHERE clave='cuenta_valores_a_depositar'`);
  const valores: any = param ? await db.get(`SELECT id FROM plan_cuentas WHERE codigo=? AND activo=1`, [param.valor]) : null;
  if (!banco?.cuenta_contable_id || !valores) throw new ErrorCheque("Falta la cuenta contable del banco o la de Valores a depositar", 409);

  // El asiento del depósito sigue el estado del asiento del cobro (borrador hasta que la contadora lo confirme)
  const asCobro: any = ch.recibo_id ? await db.get(`SELECT estado FROM asientos WHERE referencia_tipo='recibo_cobro' AND referencia_id=? AND reversa_de IS NULL AND reversado_por IS NULL`, [ch.recibo_id]) : null;
  const asientoId = await insertarAsiento(
    String(linea.fecha), `Depósito de cheque ${ch.banco} N° ${ch.numero} – ${ch.beneficiario}`, "deposito_cheque", chequeId, "cheque",
    [{ cuenta_id: Number(banco.cuenta_contable_id), descripcion: "Ingreso banco (depósito de cheque)", debe: Number(ch.importe), haber: 0 },
     { cuenta_id: Number(valores.id), descripcion: "Salida de cartera (valores a depositar)", debe: 0, haber: Number(ch.importe) }],
    asCobro?.estado === "borrador" ? "borrador" : "confirmado");
  if (!asientoId) throw new ErrorCheque("No se pudo generar el asiento (período cerrado)", 409);
  await db.run(`UPDATE cheques SET estado='depositado', fecha_deposito=?, linea_extracto_id=?, asiento_deposito_id=? WHERE id=?`, [String(linea.fecha), lineaId, asientoId, chequeId]);
  await db.run(`UPDATE extractos_lineas SET conciliado=1, referencia_tipo='cheque', referencia_id=?, asiento_id=? WHERE id=?`, [chequeId, asientoId, lineaId]);
  return { asiento_id: asientoId };
}

/** Deshace el depósito: el asiento se reversa (no se borra), la línea queda sin conciliar y el cheque vuelve a cartera. */
export async function revertirDeposito(chequeId: number, usuario: string): Promise<void> {
  const ch: any = await db.get(`SELECT * FROM cheques WHERE id=? AND tipo='recibido'`, [chequeId]);
  if (!ch) throw new ErrorCheque("El cheque no existe", 404);
  if (ch.estado !== "depositado") throw new ErrorCheque("El cheque no figura depositado", 409);
  if (ch.asiento_deposito_id) {
    const r = await reversarAsiento(Number(ch.asiento_deposito_id), { motivo: "Depósito de cheque revertido", usuario });
    if (!r.id) throw new ErrorCheque(r.motivo || "No se pudo reversar el asiento del depósito", 409);
  }
  if (ch.linea_extracto_id) await db.run(`UPDATE extractos_lineas SET conciliado=0, referencia_tipo='', referencia_id=NULL, asiento_id=NULL WHERE id=?`, [Number(ch.linea_extracto_id)]);
  await db.run(`UPDATE cheques SET estado='en_cartera', fecha_deposito='', linea_extracto_id=NULL, asiento_deposito_id=NULL WHERE id=?`, [chequeId]);
}
