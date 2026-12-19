import db from "./db";

/** Retorna un mensaje de error si el período está cerrado, o null si está abierto. */
export async function checkPeriodoCerrado(fecha: string): Promise<string | null> {
  // Sin new Date(): "AAAA-MM-01" es UTC y en Argentina caía en el mes anterior
  const [anio, mes] = String(fecha).split("-").map(Number);
  const periodo = await db.get(
    `SELECT cerrado FROM periodos_contables WHERE anio=? AND mes=?`,
    [anio, mes]
  );
  if (periodo?.cerrado) {
    return `El período ${mes.toString().padStart(2, "0")}/${anio} está cerrado. No se pueden registrar operaciones en él.`;
  }
  return null;
}
