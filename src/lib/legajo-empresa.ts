import { raizEmpresa } from "@/lib/empresa-contexto";
/** Documentos societarios e impositivos de la empresa. Se guardan fuera de git (carpeta datos/). */
export const TIPOS_DOCUMENTO_EMPRESA = [
  "Estatuto", "Constancia de CUIT", "Inscripción Convenio Multilateral", "Certificado de cumplimiento fiscal", "Balance",
  "Bienes Personales Acc. y Part.", "Participaciones societarias", "Impuesto a las Ganancias", "Otro",
];
export const carpetaLegajoEmpresa = async () => `${await raizEmpresa()}/datos/legajo-empresa`;
