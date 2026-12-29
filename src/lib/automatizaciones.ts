/**
 * Interruptores y registro de las tareas automáticas de ContaFlow (Etapa 11).
 * Cada tarea arranca APAGADA: Ro la prende cuando apaga el flujo equivalente de n8n,
 * así nunca corren los dos a la vez.
 */
import db from "@/lib/db";

export type ClaveAuto =
  | "drive_facturas" | "drive_comprobantes" | "mail_retenciones_sole"
  | "mail_solicitud_factura" | "mail_reclamos" | "colaborador_sofi";

export async function param(clave: string, def = ""): Promise<string> {
  const r = await db.get(`SELECT valor FROM parametros WHERE clave=?`, [clave]);
  const v = r?.valor;
  return v === null || v === undefined || v === "" ? def : String(v);
}

export async function setParam(clave: string, valor: string): Promise<void> {
  const r = await db.get(`SELECT clave FROM parametros WHERE clave=?`, [clave]);
  if (r) await db.run(`UPDATE parametros SET valor=? WHERE clave=?`, [valor, clave]);
  else await db.run(`INSERT INTO parametros (clave,valor) VALUES (?,?)`, [clave, valor]);
}

export async function estaActiva(clave: ClaveAuto): Promise<boolean> {
  const r = await db.get(`SELECT activa FROM automatizaciones WHERE clave=?`, [clave]);
  return Number(r?.activa) === 1;
}

export async function modoDe(clave: ClaveAuto): Promise<"borrador" | "envio"> {
  const r = await db.get(`SELECT modo FROM automatizaciones WHERE clave=?`, [clave]);
  return r?.modo === "envio" ? "envio" : "borrador";
}

export interface CorridaResumen {
  archivos?: number; cargadas?: number; a_bandeja?: number; duplicados?: number; ignorados?: number; errores?: number;
}

export async function abrirCorrida(clave: string, disparo: string, usuario: string): Promise<number> {
  const r = await db.run(`INSERT INTO corridas_automaticas (clave, disparo, iniciado_por) VALUES (?,?,?)`, [clave, disparo, usuario]);
  return Number(r.lastInsertRowid);
}

export async function cerrarCorrida(id: number, estado: "ok" | "parcial" | "error", c: CorridaResumen, resumen: string, detalle: unknown[]): Promise<void> {
  await db.run(
    `UPDATE corridas_automaticas SET fin=datetime('now','localtime'), estado=?, archivos=?, cargadas=?, a_bandeja=?, duplicados=?, ignorados=?, errores=?, resumen=?, detalle=? WHERE id=?`,
    [estado, c.archivos || 0, c.cargadas || 0, c.a_bandeja || 0, c.duplicados || 0, c.ignorados || 0, c.errores || 0, resumen, JSON.stringify(detalle).slice(0, 200000), id]
  );
}

/** Fecha de hoy en Argentina (yyyy-mm-dd) y hora (HH:MM) */
export function ahoraAR(d = new Date()): { fecha: string; hora: string; mes: number; anio: number; dia: number } {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
  const g = (t: string) => p.find(x => x.type === t)!.value;
  const hh = g("hour") === "24" ? "00" : g("hour");
  return { fecha: `${g("year")}-${g("month")}-${g("day")}`, hora: `${hh}:${g("minute")}`, mes: Number(g("month")), anio: Number(g("year")), dia: Number(g("day")) };
}

/**
 * ¿Hay que recuperar una corrida de las 00:00 que no se hizo (PC apagada)?
 * Es así si la última corrida de la clave empezó antes de las 00:00 de hoy (hora Argentina).
 */
export async function corridaPendiente(clave: string): Promise<boolean> {
  const hoy = ahoraAR().fecha;
  const r = await db.get(
    `SELECT MAX(inicio) AS ultimo FROM corridas_automaticas WHERE clave=? AND estado IN ('ok','parcial') AND disparo <> 'prueba'`, [clave]
  );
  const ultimo = r?.ultimo ? String(r.ultimo).slice(0, 10) : "";
  return ultimo < hoy;
}
