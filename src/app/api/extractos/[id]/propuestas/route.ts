import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { propuestasDeExtracto } from "@/lib/propuestas-conciliacion";
import { registrarRecibo, ErrorCobro } from "@/lib/cobros";
import { ejecutarLote, ErrorLote } from "@/lib/lotes-ejecucion";
import { depositarCheque, ErrorCheque } from "@/lib/cheques-recibidos";

const dias = (a: string, b: string) => Math.abs(Math.round((new Date(a).getTime() - new Date(b).getTime()) / 86400000));

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  return NextResponse.json(await propuestasDeExtracto(Number(params.id)));
}

/** Confirmar una propuesta: la ejecuta el usuario, nunca el sistema por su cuenta. Solo admin. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const usuario = (session.user as any).username || session.user?.name || "";
  const { tipo, linea_id, factura_id, lote_id, cheque_id } = await req.json();
  const linea: any = await db.get(
    `SELECT el.*, eb.cuenta_bancaria_id FROM extractos_lineas el JOIN extractos_bancarios eb ON eb.id=el.extracto_id WHERE el.id=? AND el.extracto_id=?`,
    [Number(linea_id), Number(params.id)]);
  if (!linea) return NextResponse.json({ error: "Línea no encontrada" }, { status: 404 });
  // Solo se acepta lo que el sistema propone hoy para esa línea
  const vigente = (await propuestasDeExtracto(Number(params.id))).find(p => p.linea_id === Number(linea_id) && p.tipo === tipo &&
    (tipo === "recibo" ? (p as any).factura_id === Number(factura_id) : tipo === "deposito_cheque" ? (p as any).cheque_id === Number(cheque_id) : (p as any).lote_id === Number(lote_id)));
  if (!vigente) return NextResponse.json({ error: "Esa propuesta ya no está vigente" }, { status: 409 });
  try {
    if (tipo === "recibo") {
      const fe: any = await db.get(`SELECT cliente_id, importe_total FROM facturas_emitidas WHERE id=?`, [Number(factura_id)]);
      const id = await registrarRecibo({
        clienteId: Number(fe.cliente_id), fecha: String(linea.fecha), importe: Number(fe.importe_total), concepto: "Generado desde la conciliación del extracto",
        medioCobro: "transferencia", cuentaBancariaId: linea.cuenta_bancaria_id, usuario, lineaExtractoId: Number(linea.id),
        facturas: [{ factura_id: Number(factura_id), importe: Number(fe.importe_total) }],
      });
      return NextResponse.json({ ok: true, recibo_id: id });
    }
    if (tipo === "deposito_cheque") {
      const r = await depositarCheque(Number(cheque_id), Number(linea.id), usuario);
      return NextResponse.json({ ok: true, asiento_id: r.asiento_id });
    }
    if (tipo === "lote") {
      const r = await ejecutarLote(Number(lote_id));
      // Las OP nuevas se concilian solas con los débitos del extracto que coinciden en importe y fecha
      let conciliadas = 0;
      const lineas: any[] = await db.all(`SELECT id, fecha, debito FROM extractos_lineas WHERE extracto_id=? AND conciliado=0 AND debito>0`, [Number(params.id)]);
      for (const opId of r.ops) {
        const op: any = await db.get(`SELECT id, fecha, importe_neto FROM ordenes_pago WHERE id=?`, [opId]);
        const l = lineas.find(x => Math.abs(Number(x.debito) - Number(op.importe_neto)) < 1 && dias(String(x.fecha), String(op.fecha)) <= 10);
        if (l) {
          await db.run(`UPDATE extractos_lineas SET conciliado=1, referencia_tipo='orden_pago', referencia_id=? WHERE id=?`, [opId, l.id]);
          await db.run(`UPDATE ordenes_pago SET linea_extracto_id=? WHERE id=?`, [l.id, opId]);
          await db.run(`UPDATE facturas_recibidas SET pendiente_conciliar=0 WHERE id IN (SELECT factura_id FROM ordenes_pago_items WHERE orden_pago_id=?)`, [opId]);
          lineas.splice(lineas.indexOf(l), 1);
          conciliadas++;
        }
      }
      return NextResponse.json({ ok: true, ops: r.ops.length, conciliadas, avisos: r.avisos });
    }
    return NextResponse.json({ error: "Tipo de propuesta inválido" }, { status: 400 });
  } catch (e) {
    if (e instanceof ErrorCobro) return NextResponse.json({ error: e.message }, { status: e.status });
    if (e instanceof ErrorCheque) return NextResponse.json({ error: e.message }, { status: e.status });
    if (e instanceof ErrorLote) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
