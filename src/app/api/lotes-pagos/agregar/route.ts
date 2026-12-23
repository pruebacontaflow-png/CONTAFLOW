/**
 * Agrega una factura pendiente al lote vigente (el último en borrador) o crea uno nuevo.
 * GET → { lote } vigente. POST { factura_id, fecha_pago? } → fecha_pago solo hace falta si hay que crear el lote.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

export const dynamic = "force-dynamic";

async function puedeArmar(session: any): Promise<boolean> {
  if (!session?.user) return false;
  if (session.user.role === "admin") return true;
  const u: any = session.user.id ? await db.get("SELECT permisos FROM usuarios WHERE id=?", [session.user.id]) : null;
  try { return JSON.parse(u?.permisos || "[]").includes("armar_lotes"); } catch { return false; }
}

const vigente = () => db.get(`SELECT id, nombre, fecha_pago FROM lotes_pago WHERE estado='borrador' ORDER BY id DESC LIMIT 1`);

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!(await puedeArmar(session))) return NextResponse.json({ error: "Sin permiso para armar lotes" }, { status: 403 });
  return NextResponse.json({ lote: (await vigente()) ?? null });
}

export async function POST(req: NextRequest) {
  const session: any = await getServerSession(authOptions);
  if (!(await puedeArmar(session))) return NextResponse.json({ error: "Sin permiso para armar lotes" }, { status: 403 });
  const { factura_id, fecha_pago } = await req.json();

  const f: any = await db.get(
    `SELECT f.*, p.razon_social, p.cuit, p.cbu,
            (SELECT COALESCE(SUM(CASE WHEN i.importe=0 THEN f.importe_total ELSE i.importe END),0)
               FROM ordenes_pago_items i JOIN ordenes_pago o ON o.id=i.orden_pago_id AND o.estado IN ('emitida','pagada')
              WHERE i.factura_id=f.id) AS pagado
     FROM facturas_recibidas f JOIN proveedores p ON p.id=f.proveedor_id WHERE f.id=?`, [factura_id]);
  if (!f) return NextResponse.json({ error: "La factura no existe" }, { status: 404 });
  if (f.estado !== "pendiente_pago") return NextResponse.json({ error: "Solo se pueden agregar facturas aprobadas y pendientes de pago" }, { status: 400 });
  if (f.estado_pago === "NO PAGAR") return NextResponse.json({ error: "La factura está marcada como NO PAGAR" }, { status: 400 });
  if (String(f.estado_pago || "").startsWith("Diferencia a definir")) return NextResponse.json({ error: "El saldo de esta factura es una diferencia a definir: no se incluye en lotes hasta resolverla" }, { status: 400 });
  if (String(f.tipo_comprobante).startsWith("Nota de Cr")) return NextResponse.json({ error: "Las notas de crédito se aplican al armar el lote" }, { status: 400 });
  if ((f.moneda || "ARS") !== "ARS") return NextResponse.json({ error: "Los lotes son en pesos: esta factura está en otra moneda" }, { status: 400 });
  const saldo = Math.round((Number(f.importe_total) - Number(f.credito_interno || 0) - Number(f.pagado)) * 100) / 100;
  if (saldo <= 0) return NextResponse.json({ error: "La factura no tiene saldo pendiente" }, { status: 400 });
  const ya: any = await db.get(
    `SELECT l.nombre FROM lotes_pago_items li JOIN lotes_pago l ON l.id=li.lote_id
     WHERE li.factura_id=? AND l.estado IN ('borrador','pendiente','aprobado')`, [factura_id]);
  if (ya) return NextResponse.json({ error: `La factura ya está en el lote "${ya.nombre}"` }, { status: 409 });

  let lote: any = await vigente();
  const creado = !lote;
  if (!lote) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha_pago || "")) return NextResponse.json({ error: "Indicá la fecha de pago del lote nuevo" }, { status: 400 });
    const [y, m, d] = fecha_pago.split("-");
    const nombre = `Lote ${d}.${m}.${y}`;
    const r = await db.run(
      `INSERT INTO lotes_pago (nombre, fecha, fecha_pago, estado, creado_por, total) VALUES (?,?,?,'borrador',?,0)`,
      [nombre, new Date().toISOString().slice(0, 10), fecha_pago, session.user.email || session.user.name || ""]);
    lote = { id: Number(r.lastInsertRowid), nombre };
  }
  const comprobante = `${f.tipo_comprobante} ${f.punto_venta ? String(f.punto_venta).padStart(4, "0") + "-" : ""}${String(f.numero || "").padStart(8, "0")}`;
  await db.run(
    `INSERT INTO lotes_pago_items (lote_id, factura_id, importe, descripcion, proveedor, comprobante, cbu, cuit, fecha_factura) VALUES (?,?,?,?,?,?,?,?,?)`,
    [lote.id, f.id, saldo, f.concepto || "", f.razon_social, comprobante, f.cbu || "", f.cuit || "", f.fecha_emision || ""]);
  await db.run(`UPDATE lotes_pago SET total=(SELECT COALESCE(SUM(importe),0) FROM lotes_pago_items WHERE lote_id=?) WHERE id=?`, [lote.id, lote.id]);
  return NextResponse.json({ ok: true, lote: { id: Number(lote.id), nombre: lote.nombre }, creado });
}
