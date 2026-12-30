/** Datos de la empresa activa para PDF, asientos y lectura de facturas. IT Click (empresa 1) conserva sus valores de siempre; las demás empresas usan solo lo que se cargó en SU base. */
import db from "@/lib/db";
import { empresaActualId, EMPRESA_MAESTRA } from "@/lib/empresa-contexto";
import type { EmpresaInfo } from "@/lib/pdf/base";

const ITCLICK: Record<string, string> = {
  empresa_razon_social: "IT CLICK VIDEO SA",
  empresa_cuit: "30-71475972-4",
  empresa_domicilio: "Avda. del Libertador 6810-P.18",
  empresa_localidad: "C.A.B.A.",
  empresa_firmante: "Lucas Jinkis",
  empresa_firmante_cargo: "Presidente",
};

export async function paramEmpresa(clave: string): Promise<string> {
  const r: any = await db.get(`SELECT valor FROM parametros WHERE clave = ?`, [clave]);
  if (r?.valor) return String(r.valor);
  return (await empresaActualId()) === EMPRESA_MAESTRA ? (ITCLICK[clave] ?? "") : "";
}

export async function getEmpresaInfo(): Promise<EmpresaInfo> {
  return {
    razonSocial: await paramEmpresa("empresa_razon_social"),
    cuit: await paramEmpresa("empresa_cuit"),
    domicilio: await paramEmpresa("empresa_domicilio"),
    localidad: await paramEmpresa("empresa_localidad"),
    firmante: await paramEmpresa("empresa_firmante"),
    cargo: await paramEmpresa("empresa_firmante_cargo"),
  };
}

export async function nombreEmpresa(): Promise<string> {
  return (await empresaActualId()) === EMPRESA_MAESTRA ? "IT Click Video S.A." : await paramEmpresa("empresa_razon_social");
}
