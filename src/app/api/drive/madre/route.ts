/**
 * Carpeta madre del Drive (solo admin).
 * GET                              → carpeta madre, carpetas viejas, propuesta de migración y la estructura detectada hoy (consulta el Drive)
 * POST { accion: "confirmar_propuesta" }                          → confirma la madre propuesta a partir de la carpeta ya configurada
 * POST { accion: "ajuste", anio, clave, carpeta_id | null }       → asigna a mano qué subcarpeta es cada cosa en un año (null = quitar la corrección)
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { param, setParam } from "@/lib/automatizaciones";
import { getBackend, tokenExists } from "@/lib/drive-service";
import { CLAVES, detectarEstructura, guardarAjuste, proponerMadre, carpetaMadre, type ClaveSubcarpeta } from "@/lib/drive-madre";
import { audit } from "@/lib/audit";

async function admin() {
  const s = await getServerSession(authOptions);
  return s && ["admin", "contador"].includes((s.user as any).role) ? s : null;
}

export async function GET() {
  const s = await admin();
  if (!s) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const madre = await carpetaMadre();
  const viejas = { proveedores: { id: await param("drive_raiz_proveedores_id"), nombre: await param("drive_raiz_proveedores_nombre") }, comprobantes: { id: await param("drive_raiz_comprobantes_id"), nombre: await param("drive_raiz_comprobantes_nombre") } };
  const out: any = { madre, viejas, propuesta: null, estructura: null, error: "" };
  const modoPrueba = (await param("drive_modo_prueba_ruta")) !== "";
  if (!modoPrueba && !(await tokenExists())) { out.error = "El Drive no está conectado."; return NextResponse.json(out); }
  try {
    const b = await getBackend();
    if (!madre && (viejas.proveedores.id || viejas.comprobantes.id)) out.propuesta = await proponerMadre(b);
    out.estructura = await detectarEstructura(b, { guardar: true });
  } catch (e: any) { out.error = String(e?.message || e).slice(0, 250); }
  return NextResponse.json(out);
}

export async function POST(req: NextRequest) {
  const s = await getServerSession(authOptions);
  if (!s || (s.user as any).role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const quien = (s.user as any).name || (s.user as any).email || "";
  if (body.accion === "confirmar_propuesta") {
    const p = await proponerMadre(await getBackend());
    if (!p) return NextResponse.json({ error: "No se pudo calcular la carpeta madre. Elegila a mano." }, { status: 400 });
    await setParam("drive_madre_id", p.id); await setParam("drive_madre_nombre", p.nombre);
    await audit(quien, "CONFIRMAR_CARPETA_MADRE", "drive", null, null, { id: p.id, nombre: p.nombre });
    return NextResponse.json({ ok: true, madre: { id: p.id, nombre: p.nombre } });
  }
  if (body.accion === "ajuste") {
    const anio = Number(body.anio), clave = String(body.clave) as ClaveSubcarpeta;
    if (!(anio >= 2000 && anio <= 2100) || !CLAVES.includes(clave)) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    await guardarAjuste(anio, clave, body.carpeta_id ? String(body.carpeta_id) : null);
    await audit(quien, "AJUSTAR_SUBCARPETA_DRIVE", "drive", null, null, { anio, clave, carpeta_id: body.carpeta_id || null });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
}
