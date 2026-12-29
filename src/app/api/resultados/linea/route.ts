/**
 * GET /api/resultados/linea?anio=2026[&proyecto=<clave>][&centro_costo=...] — budget de la línea Time Out por rubro, con el real de la
 * planilla de gestión y el real de las facturas: emitidas de la línea TIME OUT y recibidas de las áreas Comercial y Editorial (neto).
 *
 * Proyecto (Etapa 11, bloque 8): los rubros comerciales del budget se llaman como el proyecto (VISIT BUE, Aeropuertos, Mendoza…). La clave del
 * proyecto es el nombre sin mayúsculas, tildes ni espacios (AMBROSÍA = Ambrosia); un nombre que es el comienzo de otro (Aeropuertos / AEROPUERTOS ARG) es el mismo proyecto. Con un proyecto elegido el real contable sale de las facturas
 * emitidas y recibidas (de las áreas Comercial y Editorial, igual que el total) cuyo campo "proyecto" coincide con esa clave; si ninguna factura lleva ese nombre, el real contable queda en cero y se avisa.
 * Centro de costo: filtra el real contable de egresos (el budget no se carga por centro).
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { filtroCentro } from "@/lib/centros-costo";
import { claveProyecto, mismoProyecto } from "@/lib/proyectos";

const NETO = `(CASE WHEN tipo_comprobante LIKE 'Nota de Cr%' THEN -1 ELSE 1 END) * ABS(COALESCE(NULLIF(importe_neto,0), importe_total))`;


export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const q = new URL(req.url).searchParams;
  const anio = Number(q.get("anio")) || new Date().getFullYear();
  const proyecto = claveProyecto(q.get("proyecto"));
  const centro = q.get("centro_costo") || "";

  const rubros: any[] = await db.all(
    `SELECT tipo, grupo, rubro, mes, presupuesto, real_planilla FROM presupuesto_linea
     WHERE linea_negocio='TIME OUT' AND anio=? ORDER BY orden, mes`, [anio]);

  // Proyectos disponibles: los rubros comerciales (ingreso y egreso con el mismo nombre se juntan); se muestra la grafía del ingreso si existe
  const proyectos = new Map<string, { clave: string; nombre: string }>();
  for (const r of rubros.filter(x => x.grupo === "Comercial").sort((a, b) => (a.tipo === "ingreso" ? -1 : 1) - (b.tipo === "ingreso" ? -1 : 1))) {
    const k = claveProyecto(r.rubro);
    if (k && !Array.from(proyectos.keys()).some(x => mismoProyecto(x, k))) proyectos.set(k, { clave: k, nombre: r.rubro });
  }

  const porMes = (filas: any[]) => {
    const a = Array(12).fill(0);
    for (const f of filas) a[Number(f.mes) - 1] = Math.round(Number(f.importe) * 100) / 100;
    return a;
  };
  const sumaPorMes = (filas: any[], filtro: (f: any) => boolean) => {
    const m = new Map<number, number>();
    for (const f of filas) if (filtro(f)) m.set(Number(f.mes), (m.get(Number(f.mes)) || 0) + Number(f.importe));
    return porMes(Array.from(m.entries()).map(([mes, importe]) => ({ mes, importe })));
  };

  const emitidas: any[] = await db.all(
    `SELECT CAST(substr(fecha_emision,6,2) AS INTEGER) AS mes, proyecto, SUM(${NETO}) AS importe FROM facturas_emitidas
     WHERE linea_negocio='TIME OUT' AND estado<>'anulada' AND substr(fecha_emision,1,4)=? GROUP BY mes, proyecto`, [String(anio)]);
  const cf = filtroCentro("facturas_recibidas", centro);
  const recibidas: any[] = await db.all(
    `SELECT CAST(substr(fecha_emision,6,2) AS INTEGER) AS mes, proyecto, SUM(${NETO}) AS importe FROM facturas_recibidas
     WHERE area IN ('Comercial','Editorial') AND estado NOT IN ('anulada','anulada_nc','rechazada') AND substr(fecha_emision,1,4)=?${cf.sql} GROUP BY mes, proyecto`,
    [String(anio), ...cf.args]);

  const todas = (_: any) => true;
  const delProyecto = (f: any) => mismoProyecto(f.proyecto, proyecto);
  const real = proyecto
    ? { ingreso: sumaPorMes(emitidas, delProyecto), egreso: sumaPorMes(recibidas, delProyecto) }
    : { ingreso: sumaPorMes(emitidas, todas), egreso: sumaPorMes(recibidas, todas) };
  // ¿Hay facturas con ese nombre de proyecto? (para avisar cuando no hay ninguna)
  const facturasDelProyecto = proyecto
    ? emitidas.filter(delProyecto).length + recibidas.filter(delProyecto).length
    : null;

  return NextResponse.json({
    anio, rubros, real, proyectos: Array.from(proyectos.values()), proyecto: proyecto || null, facturasDelProyecto,
    centro_costo: centro || null,
  });
}
