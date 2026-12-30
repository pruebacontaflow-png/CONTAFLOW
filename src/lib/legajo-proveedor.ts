import path from "path";
import { raizEmpresa } from "@/lib/empresa-contexto";

/** Documentos del legajo de un proveedor. Se guardan fuera de git (carpeta datos/). */
export const TIPOS_DOCUMENTO = ["Obra social", "Monotributo", "Celular", "Acuerdo / contrato", "Constancia ARCA", "Constancia de CBU", "DNI", "Seguro", "Otro"];
export const EXTENSIONES: Record<string, string> = {
  ".pdf": "application/pdf", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
export const MAX_BYTES = 10 * 1024 * 1024;
export const carpetaLegajo = async (proveedorId: number) => path.join(await raizEmpresa(), "datos", "legajos", String(proveedorId));
