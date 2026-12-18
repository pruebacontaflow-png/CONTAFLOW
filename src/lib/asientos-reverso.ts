/**
 * Regla de la reunión 18/12: un asiento nunca se borra ni se pisa. Para corregirlo o anularlo se genera un
 * asiento de REVERSO (mismas cuentas, Debe y Haber invertidos) y el original queda marcado como reversado.
 * "Vigente" = no es un reverso y no fue reversado.
 */
import db from "@/lib/db";

/** Condición SQL de asiento vigente para el alias indicado. */
export const sqlVigente = (a = "a") => `${a}.reversa_de IS NULL AND ${a}.reversado_por IS NULL`;

async function periodoCerrado(fecha: string): Promise<boolean> {
  const p: any = await db.get(`SELECT cerrado FROM periodos_contables WHERE anio=? AND mes=?`,
    [Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7))]);
  return !!p?.cerrado;
}

const hoyISO = () => new Date().toLocaleDateString("en-CA"); // AAAA-MM-DD en hora local

/** Fecha del reverso: la del asiento original si su período está abierto; si no, hoy. null si tampoco se puede. */
export async function fechaDeReverso(fechaOriginal: string): Promise<string | null> {
  if (!(await periodoCerrado(fechaOriginal))) return fechaOriginal;
  const hoy = hoyISO();
  return (await periodoCerrado(hoy)) ? null : hoy;
}

export type DatosReverso = { motivo: string; usuario?: string };

export async function reversarAsiento(asientoId: number, { motivo, usuario = "" }: DatosReverso): Promise<{ id: number | null; motivo?: string }> {
  const a: any = await db.get(`SELECT * FROM asientos WHERE id=?`, [asientoId]);
  if (!a) return { id: null, motivo: "El asiento no existe" };
  if (a.reversado_por) return { id: Number(a.reversado_por) };
  if (a.reversa_de) return { id: null, motivo: "Un asiento de reverso no se puede reversar" };
  const fecha = await fechaDeReverso(String(a.fecha));
  if (!fecha) return { id: null, motivo: `No se puede reversar el asiento #${a.id}: el período original y el actual están cerrados` };

  const r = await db.run(
    `INSERT INTO asientos (fecha,descripcion,tipo,referencia_id,referencia_tipo,anio,mes,estado,reversa_de,motivo_reverso,creado_por)
     VALUES (?,?,'reverso',?,?,?,?,?,?,?,?)`,
    [fecha, `Reverso del asiento #${a.id} (${a.descripcion}) — ${motivo}`, a.referencia_id, a.referencia_tipo,
     Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7)), a.estado, a.id, motivo, usuario]
  );
  const id = Number(r.lastInsertRowid);
  await db.run(
    `INSERT INTO asientos_lineas (asiento_id,cuenta_id,descripcion,debe,haber)
     SELECT ?, cuenta_id, descripcion, haber, debe FROM asientos_lineas WHERE asiento_id=? ORDER BY id`,
    [id, a.id]
  );
  await db.run(`UPDATE asientos SET reversado_por=?, motivo_reverso=? WHERE id=?`, [id, motivo, a.id]);
  return { id };
}

/** Reversa todos los asientos vigentes de un comprobante. Devuelve los ids de reverso y los problemas. */
async function vigentesDe(referenciaTipo: string, referenciaId: number) {
  // En las ventas, el asiento de cobro histórico comparte la referencia: no es el asiento del comprobante
  const sinCobro = referenciaTipo === "factura_emitida" ? " AND a.tipo <> 'cobro'" : "";
  return db.all(
    `SELECT a.id, a.fecha, a.estado FROM asientos a WHERE a.referencia_tipo=? AND a.referencia_id=?${sinCobro} AND ${sqlVigente("a")}`,
    [referenciaTipo, referenciaId]
  );
}

export async function reversarAsientosDe(referenciaTipo: string, referenciaId: number, datos: DatosReverso) {
  const vigentes = await vigentesDe(referenciaTipo, referenciaId);
  const reversos: number[] = [];
  const errores: string[] = [];
  for (const v of vigentes) {
    const r = await reversarAsiento(Number(v.id), datos);
    if (r.id) reversos.push(r.id); else errores.push(r.motivo || "No se pudo reversar");
  }
  return { reversos, errores };
}

/** Mensaje si algún asiento vigente del comprobante no se podría reversar (para validar antes de modificar). */
export async function puedeReversar(referenciaTipo: string, referenciaId: number): Promise<string | null> {
  const vigentes = await vigentesDe(referenciaTipo, referenciaId);
  for (const v of vigentes) {
    if (!(await fechaDeReverso(String(v.fecha)))) return `El asiento #${v.id} no se puede reversar: el período original y el actual están cerrados`;
  }
  return null;
}
