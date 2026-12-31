/**
 * POST /api/automatico/ejecutar — la corrida de las 00:00.
 * La llama la tarea del Programador de Windows (scripts/sincronizar-contaflow.ps1) con el encabezado x-api-key = AUTOMATICO_API_KEY (.env.local).
 * Respeta los interruptores: una tarea apagada no corre.
 */
import { NextRequest, NextResponse } from "next/server";
import { ejecutarCorridaDiaria } from "@/lib/automatico";
import { corridaPendiente, estaActiva } from "@/lib/automatizaciones";
import db from "@/lib/db";
import { conEmpresa } from "@/lib/empresa-contexto";

export const maxDuration = 600;

export async function POST(req: NextRequest) {
  const clave = process.env.AUTOMATICO_API_KEY;
  if (!clave || req.headers.get("x-api-key") !== clave) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const disparo = ["00:00", "recuperación", "inicio de sesión"].includes(body.disparo) ? body.disparo : "00:00";
  // Cada empresa activa corre con su propia base, su carpeta, su Drive y sus interruptores (los de una empresa nueva arrancan apagados)
  const empresas = await db.all(`SELECT id FROM empresas WHERE activa=1 ORDER BY id`);
  const salida: any[] = [];
  for (const e of empresas) {
    const id = Number(e.id);
    try {
      salida.push(await conEmpresa(id, async () => {
        // Al iniciar sesión / recuperación: solo corre si la de las 00:00 de hoy no se hizo (PC apagada)
        if (disparo !== "00:00") {
          const [f, c, d] = await Promise.all([estaActiva("drive_facturas"), estaActiva("drive_comprobantes"), estaActiva("drive_documentos")]);
          const falta = (f && await corridaPendiente("drive_facturas")) || (c && await corridaPendiente("drive_comprobantes")) || (d && await corridaPendiente("drive_documentos"));
          if (!falta) return { empresa: id, omitida: "La corrida de hoy ya se hizo o no hay tareas prendidas" };
        }
        const r = await ejecutarCorridaDiaria(disparo, "tarea programada");
        return { empresa: id, facturas: r.facturas?.resumen ?? "apagada", comprobantes: r.comprobantes?.resumen ?? "apagada", documentos: r.documentos?.resumen ?? "apagada" };
      }));
    } catch (err: any) {
      salida.push({ empresa: id, error: String(err?.message || err).slice(0, 200) });
    }
  }
  const primera = salida[0] ?? {};
  // La respuesta mantiene el formato de siempre para la empresa 1 y suma el detalle por empresa
  return NextResponse.json({ ok: true, omitida: primera.omitida, facturas: primera.facturas, comprobantes: primera.comprobantes, empresas: salida });
}
