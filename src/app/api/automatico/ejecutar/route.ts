/**
 * POST /api/automatico/ejecutar — la corrida de las 00:00.
 * La llama la tarea del Programador de Windows (scripts/sincronizar-contaflow.ps1) con el encabezado x-api-key = AUTOMATICO_API_KEY (.env.local).
 * Respeta los interruptores: una tarea apagada no corre.
 */
import { NextRequest, NextResponse } from "next/server";
import { ejecutarCorridaDiaria } from "@/lib/automatico";
import { corridaPendiente, estaActiva } from "@/lib/automatizaciones";
import { mailsPendientesDeArmar } from "@/lib/mails-auto";

export const maxDuration = 600;

export async function POST(req: NextRequest) {
  const clave = process.env.AUTOMATICO_API_KEY;
  if (!clave || req.headers.get("x-api-key") !== clave) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const disparo = ["00:00", "recuperación", "inicio de sesión"].includes(body.disparo) ? body.disparo : "00:00";
  // Al iniciar sesión / recuperación: solo corre si la de las 00:00 de hoy no se hizo (PC apagada)
  if (disparo !== "00:00") {
    const [f, c] = await Promise.all([estaActiva("drive_facturas"), estaActiva("drive_comprobantes")]);
    const falta = (f && await corridaPendiente("drive_facturas")) || (c && await corridaPendiente("drive_comprobantes")) || await mailsPendientesDeArmar();
    if (!falta) return NextResponse.json({ ok: true, omitida: "La corrida de hoy ya se hizo o no hay tareas prendidas" });
  }
  const r = await ejecutarCorridaDiaria(disparo, "tarea programada");
  return NextResponse.json({
    ok: true, facturas: r.facturas?.resumen ?? "apagada", comprobantes: r.comprobantes?.resumen ?? "apagada", mails: r.mails ?? [],
  });
}
