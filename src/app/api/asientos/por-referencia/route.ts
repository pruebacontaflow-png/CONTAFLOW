/** GET ?tipo=<referencia_tipo>&id=<n> → todos los asientos de un comprobante (vigentes, reversados y reversos) con sus líneas. */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

const TIPOS = ["factura_recibida", "factura_emitida", "orden_pago", "recibo_cobro", "rendicion", "extracto_linea"];

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const sp = new URL(req.url).searchParams;
  const tipo = sp.get("tipo") || "";
  const id = Number(sp.get("id"));
  if (!TIPOS.includes(tipo) || !Number.isInteger(id)) return NextResponse.json({ error: "Parámetros inválidos" }, { status: 400 });

  const soloTipo = sp.get("asiento_tipo") || "";
  const asientos = await db.all(
    `SELECT id, fecha, descripcion, tipo, estado, reversa_de, reversado_por, motivo_reverso, creado_por
     FROM asientos WHERE referencia_tipo IN (?,?) AND referencia_id=? ${soloTipo ? "AND (tipo=? OR reversa_de IS NOT NULL)" : ""} ORDER BY id`,
    // La orden de una rendición muestra también el asiento del gasto
    [tipo, tipo === "orden_pago" ? "rendicion" : tipo, id, ...(soloTipo ? [soloTipo] : [])]);
  if (asientos.length === 0) return NextResponse.json([]);
  const lineas = await db.all(
    `SELECT al.asiento_id, al.debe, al.haber, al.descripcion, pc.codigo, pc.nombre AS cuenta
     FROM asientos_lineas al JOIN plan_cuentas pc ON pc.id=al.cuenta_id
     WHERE al.asiento_id IN (${asientos.map(() => "?").join(",")}) ORDER BY al.id`,
    asientos.map((a: any) => a.id));
  return NextResponse.json(asientos.map((a: any) => ({ ...a, lineas: lineas.filter((l: any) => l.asiento_id === a.id) })));
}
