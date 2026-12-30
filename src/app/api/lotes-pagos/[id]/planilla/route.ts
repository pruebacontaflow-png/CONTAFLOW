/**
 * GET /api/lotes-pagos/[id]/planilla — la planilla del lote (reemplaza la solapa "Lote de Pagos" que armaba n8n en el Google Sheet).
 * Ordenada por empresa/proyecto y, dentro de cada una, por mes de la factura del más viejo al más nuevo.
 * Una línea por proveedor y proyecto, con el total por banco al final. Las facturas de Libero Contenidos llevan la nota
 * "SE PAGA DESDE EL BCO LBO". CSV con ; y números con coma decimal y punto de miles, para pegar o importar en Google Sheets.
 */
import { bancoPorCbu } from "@/lib/bancos-bcra";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";

const num = (n: number) => n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const csv = (v: unknown) => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const MESES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const lote: any = await db.get(`SELECT id, nombre, fecha, fecha_pago FROM lotes_pago WHERE id=?`, [params.id]);
  if (!lote) return NextResponse.json({ error: "El lote no existe" }, { status: 404 });

  const items: any[] = await db.all(
    `SELECT i.importe, COALESCE(fr.proyecto, i.proyecto, '') AS proyecto, COALESCE(fr.fecha_emision, i.fecha_factura, '') AS fecha,
            COALESCE(p.razon_social, i.proveedor, '') AS proveedor, COALESCE(NULLIF(p.cuit,''), i.cuit, '') AS cuit,
            COALESCE(NULLIF(p.cbu,''), i.cbu, '') AS cbu, COALESCE(p.banco,'') AS banco, COALESCE(fr.numero, i.comprobante, '') AS numero,
            COALESCE(fr.tipo_comprobante,'') AS tipo, COALESCE(i.proveedor_id, fr.proveedor_id) AS proveedor_id,
            COALESCE(fr.estado_pago,'') AS estado_pago
     FROM lotes_pago_items i
     LEFT JOIN facturas_recibidas fr ON fr.id = i.factura_id
     LEFT JOIN proveedores p ON p.id = COALESCE(i.proveedor_id, fr.proveedor_id)
     WHERE i.lote_id = ?`, [params.id]);

  type Grupo = { proyecto: string; proveedor: string; cuit: string; cbu: string; banco: string; monto: number; fechas: string[]; numeros: string[]; nota: string };
  const grupos = new Map<string, Grupo>();
  for (const it of items) {
    if (/CROSSLATAM/i.test(it.proveedor)) continue;                 // nunca entra en un lote
    const k = `${(it.proyecto || "").toUpperCase()}|${it.proveedor_id ?? it.proveedor}`;
    const g: Grupo = grupos.get(k) || { proyecto: String(it.proyecto || "SIN PROYECTO").toUpperCase(), proveedor: it.proveedor, cuit: it.cuit, cbu: it.cbu, banco: it.banco, monto: 0, fechas: [], numeros: [], nota: "" };
    g.monto += Number(it.importe) || 0;
    if (it.fecha) g.fechas.push(it.fecha);
    if (it.numero) g.numeros.push(String(Number(String(it.numero).replace(/\D/g, "").slice(-8)) || it.numero));
    if (/LIBERO CONTENIDOS/i.test(it.proveedor)) g.nota = "SE PAGA DESDE EL BCO LBO";
    if (!g.cbu && it.cbu) g.cbu = it.cbu;
    grupos.set(k, g);
  }
  const filas = Array.from(grupos.values()).map(g => ({ ...g, banco: g.banco || bancoPorCbu(g.cbu), fechas: g.fechas.sort() }));
  filas.sort((a, b) => a.proyecto.localeCompare(b.proyecto) || (a.fechas[0] || "9999").localeCompare(b.fechas[0] || "9999") || a.proveedor.localeCompare(b.proveedor));

  const lineas: string[] = [["Empresa/Proyecto", "Mes", "Proveedor", "CUIT", "CBU", "Banco", "Facturas", "Monto neto", "Nota"].join(";")];
  const porBanco = new Map<string, number>();
  let total = 0;
  for (const f of filas) {
    const mes = f.fechas[0] ? MESES[Number(f.fechas[0].slice(5, 7)) - 1] || "" : "";
    const sinCbu = f.cbu ? "" : "SIN CBU EN EL MAESTRO";
    lineas.push([f.proyecto, mes, f.proveedor, f.cuit, f.cbu, f.banco, f.numeros.join(", "), num(f.monto), [f.nota, sinCbu].filter(Boolean).join(" - ")].map(csv).join(";"));
    total += f.monto; porBanco.set(f.banco || "SIN BANCO", (porBanco.get(f.banco || "SIN BANCO") || 0) + f.monto);
  }
  lineas.push("", ["", "", "", "", "", "", "TOTAL PAGOS", num(total), ""].join(";"));
  for (const [b, m] of Array.from(porBanco.entries()).sort()) lineas.push(["", "", "", "", "", "", `Total ${b}`, num(m), ""].join(";"));

  const cuerpo = "\uFEFF" + lineas.join("\r\n");
  return new NextResponse(cuerpo, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="planilla-lote-${params.id}.csv"` } });
}
