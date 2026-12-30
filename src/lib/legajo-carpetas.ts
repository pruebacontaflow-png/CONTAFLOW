/** Carpetas de legajos de la empresa activa (solo servidor). Cada empresa guarda los suyos dentro de su propia carpeta. */
import path from "path";
import { raizEmpresa } from "@/lib/empresa-contexto";

export const carpetaLegajoEmpresa = async () => `${await raizEmpresa()}/datos/legajo-empresa`;
export const carpetaLegajo = async (proveedorId: number) => path.join(await raizEmpresa(), "datos", "legajos", String(proveedorId));
