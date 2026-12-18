/** Verifica el dígito de control de un CUIT/CUIL (con o sin guiones). */
export function cuitValido(cuit: string): boolean {
  const d = String(cuit || "").replace(/\D/g, "");
  if (d.length !== 11) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const resto = 11 - (pesos.reduce((s, p, i) => s + p * Number(d[i]), 0) % 11);
  const dv = resto === 11 ? 0 : resto === 10 ? 9 : resto;
  return dv === Number(d[10]);
}
