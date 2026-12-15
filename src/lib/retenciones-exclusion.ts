// Exenciones y certificados de exclusión del proveedor aplicados al cálculo de retenciones.
// - exento_ganancias / exento_iibb: no se retiene ese impuesto.
// - Certificado de exclusión de Ganancias vigente a la fecha de la OP: la retención se reduce en el % del certificado
//   (100 % = no se retiene). Fuera de la vigencia el certificado no se aplica.

export interface ProveedorExclusion {
  exento_ganancias?: number | null;
  exento_iibb?: number | null;
  exclusion_ganancias_cert?: string | null;
  exclusion_ganancias_pct?: number | null;
  exclusion_ganancias_desde?: string | null;
  exclusion_ganancias_hasta?: string | null;
}

/** Devuelve el factor que multiplica la retención (1 = completa, 0 = no se retiene) y el motivo si se redujo. */
export function factorRetencion(
  prov: ProveedorExclusion | null | undefined,
  tipoRegimen: string,
  fechaOp: string
): { factor: number; motivo: string } {
  if (!prov) return { factor: 1, motivo: "" };
  const tipo = String(tipoRegimen || "");

  if (tipo.startsWith("iibb")) {
    return prov.exento_iibb ? { factor: 0, motivo: "Proveedor exento de Ingresos Brutos" } : { factor: 1, motivo: "" };
  }

  if (tipo.startsWith("ganancias")) {
    if (prov.exento_ganancias) return { factor: 0, motivo: "Proveedor exento de Ganancias" };
    const cert = String(prov.exclusion_ganancias_cert || "").trim();
    if (cert) {
      const desde = String(prov.exclusion_ganancias_desde || "");
      const hasta = String(prov.exclusion_ganancias_hasta || "");
      const vigente = (!desde || desde <= fechaOp) && (!hasta || hasta >= fechaOp);
      if (vigente) {
        const pct = Math.min(100, Math.max(0, Number(prov.exclusion_ganancias_pct) || 0));
        if (pct > 0) {
          return { factor: 1 - pct / 100, motivo: `Excluido según certificado N° ${cert} (${pct.toFixed(0)}%)` };
        }
      }
    }
  }
  return { factor: 1, motivo: "" };
}
