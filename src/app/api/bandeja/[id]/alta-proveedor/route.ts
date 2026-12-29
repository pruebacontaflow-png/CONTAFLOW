/**
 * POST /api/bandeja/[id]/alta-proveedor — la factura que vino del Drive trae un emisor que no está en el maestro.
 * Da de alta al proveedor con lo que leyó Claude (CUIT y razón social) y se lo asigna a la factura.
 * Queda activo pero SIN cuenta contable ni CBU: eso se completa en Proveedores antes de aprobar (sin cuenta no hay asiento de compra).
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { audit } from "@/lib/audit";

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const f = await db.get(`SELECT id, proveedor_id, cuit_emisor, lectura_json, estado FROM facturas_recibidas WHERE id=?`, [params.id]);
  if (!f || !["requiere_revision", "pendiente_revision"].includes(String(f.estado))) return NextResponse.json({ error: "La factura no está en la bandeja" }, { status: 409 });
  if (Number(f.proveedor_id) > 0) return NextResponse.json({ error: "La factura ya tiene proveedor" }, { status: 409 });
  let l: any = {};
  try { l = JSON.parse(String(f.lectura_json || "{}")); } catch {}
  const cuit = String(l.cuit_emisor || f.cuit_emisor || "").replace(/\D/g, "");
  const razon = String(l.razon_social_emisor || "").trim().toUpperCase();
  if (cuit.length !== 11 || !razon) return NextResponse.json({ error: "No se leyó el CUIT o la razón social del emisor: dalo de alta a mano en Proveedores" }, { status: 400 });
  const existe = await db.get(`SELECT id FROM proveedores WHERE replace(cuit,'-','')=?`, [cuit]);
  if (existe) {
    await db.run(`UPDATE facturas_recibidas SET proveedor_id=? WHERE id=?`, [existe.id, f.id]);
    return NextResponse.json({ ok: true, proveedor_id: Number(existe.id), ya_existia: true });
  }
  const cuitFmt = `${cuit.slice(0, 2)}-${cuit.slice(2, 10)}-${cuit.slice(10)}`;
  const r = await db.run(`INSERT INTO proveedores (razon_social, cuit, nombre_en_cxp, categoria, condicion_iva, activo) VALUES (?,?,?,?,?,1)`,
    [razon, cuitFmt, razon, "Sin clasificar", /^(20|23|24|27)/.test(cuit) ? "Monotributo" : "Responsable Inscripto"]);
  const pid = Number(r.lastInsertRowid);
  await db.run(`UPDATE facturas_recibidas SET proveedor_id=? WHERE id=?`, [pid, f.id]);
  await audit((session.user as any).name || "", "ALTA_PROVEEDOR_DESDE_BANDEJA", "proveedor", pid, null, { cuit: cuitFmt, razon_social: razon, factura_id: Number(f.id) });
  return NextResponse.json({ ok: true, proveedor_id: pid });
}
