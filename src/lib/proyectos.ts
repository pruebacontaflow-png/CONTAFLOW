/** Clave de un nombre de proyecto: sin mayúsculas, tildes ni espacios ("AMBROSÍA" = "Ambrosia", "Blue Moon" = "BlueMoon"). */
export const claveProyecto = (s: any) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** ¿Es el mismo proyecto? Igual clave, o una es el comienzo de la otra (mínimo 6 letras): "Aeropuertos" = "AEROPUERTOS ARG" = "AEROPUERTOS ARGENTINA". */
export function mismoProyecto(a: any, b: any): boolean {
  const x = claveProyecto(a), y = claveProyecto(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return Math.min(x.length, y.length) >= 6 && (x.startsWith(y) || y.startsWith(x));
}
