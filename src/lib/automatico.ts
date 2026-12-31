/**
 * Orquestador de la corrida diaria de las 00:00 (hora de Argentina) y de la recuperación si la PC estaba apagada.
 * Cada tarea corre solo si su interruptor está prendido (arrancan apagados).
 */
import { correrFacturasDrive, type ResultadoCorrida } from "@/lib/drive-sync";
import { corridaPendiente, estaActiva } from "@/lib/automatizaciones";
import { correrComprobantesDrive } from "@/lib/comprobantes-pago";
import { correrDocumentosDrive } from "@/lib/drive-documentos";

export interface ResultadoDiario { facturas?: ResultadoCorrida; comprobantes?: ResultadoCorrida; documentos?: ResultadoCorrida }

export async function ejecutarCorridaDiaria(disparo: string, usuario: string): Promise<ResultadoDiario> {
  const out: ResultadoDiario = {};
  if (await estaActiva("drive_facturas")) out.facturas = await correrFacturasDrive({ disparo, usuario });
  if (await estaActiva("drive_comprobantes")) out.comprobantes = await correrComprobantesDrive({ disparo, usuario });
  if (await estaActiva("drive_documentos")) out.documentos = await correrDocumentosDrive({ disparo, usuario });
  return out;
}

/** Si a las 00:00 la PC estaba apagada: corre sola al abrir ContaFlow y procesa todo lo pendiente desde la última corrida */
export async function recuperarSiHaceFalta(usuario: string): Promise<{ iniciada: boolean; motivo: string }> {
  const [f, c, d] = await Promise.all([estaActiva("drive_facturas"), estaActiva("drive_comprobantes"), estaActiva("drive_documentos")]);
  if (!f && !c && !d) return { iniciada: false, motivo: "Ninguna tarea automática está prendida" };
  const falta = (f && await corridaPendiente("drive_facturas")) || (c && await corridaPendiente("drive_comprobantes")) || (d && await corridaPendiente("drive_documentos"));
  if (!falta) return { iniciada: false, motivo: "La corrida de hoy ya se hizo" };
  // Se lanza en segundo plano: la pantalla no espera
  ejecutarCorridaDiaria("recuperación", usuario).catch(e => console.error("Recuperación:", e));
  return { iniciada: true, motivo: "La corrida de las 00:00 no se había hecho: se está recuperando" };
}
