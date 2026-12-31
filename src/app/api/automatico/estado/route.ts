/**
 * GET /api/automatico/estado[?probar=1] — panel "Estado de la conexión" de /configuracion-drive.
 * Sin ?probar devuelve lo que se sabe sin llamar a nadie; con ?probar=1 además prueba el Drive y la API de Claude de verdad.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { execFile } from "child_process";
import { tokenExists, tokenPermiteEscribir, probarConexionDrive, getAuthUrl } from "@/lib/drive-service";
import { probarClaude } from "@/lib/drive-extractor";
import { param } from "@/lib/automatizaciones";

const NOMBRE_TAREA = "ContaFlow - Sincronizacion 00hs";

function tareaProgramada(): Promise<{ existe: boolean; estado?: string; proxima?: string; ultima?: string; resultado?: number; detalle?: string }> {
  if (process.platform !== "win32") return Promise.resolve({ existe: false, detalle: "Solo se puede consultar en Windows" });
  const cmd = `$t = Get-ScheduledTask -TaskName '${NOMBRE_TAREA}' -ErrorAction SilentlyContinue; if (-not $t) { '{"existe":false}' } else { $i = Get-ScheduledTaskInfo -TaskName '${NOMBRE_TAREA}'; [pscustomobject]@{ existe=$true; estado=[string]$t.State; proxima=if($i.NextRunTime){$i.NextRunTime.ToString('s')}else{''}; ultima=if($i.LastRunTime -and $i.LastRunTime.Year -gt 2000){$i.LastRunTime.ToString('s')}else{''}; resultado=$i.LastTaskResult } | ConvertTo-Json -Compress }`;
  return new Promise(resolve => {
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", cmd], { timeout: 15000 }, (err, out) => {
      if (err) return resolve({ existe: false, detalle: "No se pudo consultar el Programador de tareas" });
      try { resolve(JSON.parse(out.trim())); } catch { resolve({ existe: false, detalle: "Respuesta ilegible" }); }
    });
  });
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const probar = req.nextUrl.searchParams.get("probar") === "1";

  const modoPrueba = (await param("drive_modo_prueba_ruta")) !== "";
  const conectado = await tokenExists();
  const drive: any = { conectado: conectado || modoPrueba, escritura: modoPrueba || await tokenPermiteEscribir(), modo_prueba: modoPrueba, auth_url: conectado ? null : await getAuthUrl() };
  if (probar && conectado && !modoPrueba) Object.assign(drive, await probarConexionDrive());

  const claude: any = { clave_cargada: !!process.env.ANTHROPIC_API_KEY, modelo: await param("claude_modelo_extraccion", "claude-sonnet-5-5") };
  if (probar) Object.assign(claude, await probarClaude());

  const tarea = await tareaProgramada();
  const [automatizaciones, corridas, raizProv, raizComp, madreId, madreNombre, detectada, avisoAnio] = await Promise.all([
    db.all(`SELECT a.*, (SELECT MAX(inicio) FROM corridas_automaticas c WHERE c.clave=a.clave AND c.estado IN ('ok','parcial')) AS ultima_corrida FROM automatizaciones a ORDER BY rowid`),
    db.all(`SELECT id, clave, inicio, fin, disparo, iniciado_por, estado, archivos, cargadas, a_bandeja, duplicados, ignorados, errores, resumen FROM corridas_automaticas ORDER BY id DESC LIMIT 30`),
    param("drive_raiz_proveedores_id"), param("drive_raiz_comprobantes_id"), param("drive_madre_id"), param("drive_madre_nombre"),
    param("drive_estructura_detectada"), param("drive_aviso_anio"),
  ]);
  let estructura: any = null; try { estructura = detectada ? JSON.parse(detectada) : null; } catch { estructura = null; }
  return NextResponse.json({
    drive, claude, tarea_programada: { ...tarea, nombre: NOMBRE_TAREA },
    madre: { id: madreId, nombre: madreNombre }, estructura_detectada: estructura, aviso_anio: avisoAnio,
    raiz_proveedores: { id: raizProv, nombre: await param("drive_raiz_proveedores_nombre") },
    raiz_comprobantes: { id: raizComp, nombre: await param("drive_raiz_comprobantes_nombre") },
    prefijo: await param("drive_prefijo_cargado", "CXP - "), confianza_minima: await param("claude_confianza_minima", "0.85"),
    automatizaciones, corridas, es_admin: (session.user as any).role === "admin",
  });
}
