/**
 * Corrida diaria de facturas de proveedores: Drive → ContaFlow.
 *  - Busca, dentro de la carpeta madre, la carpeta «Facturas de Proveedores» del año en curso (en enero también la del año anterior)
 *    y recorre sus subcarpetas (una por proveedor). Mientras no se confirme la madre usa la raíz de proveedores de antes.
 *  - Lee PDF e imágenes que no empiecen con el prefijo de cargada (CXP - / CXP-).
 *  - Valida, carga con asiento o manda a la Bandeja con el motivo, y renombra las cargadas.
 * Todo configurable en /configuracion-drive (parametros), sin rutas escritas en el código.
 */
import fs from "fs";
import db from "@/lib/db";
import { getBackend, tokenPermiteEscribir, type DriveBackend, type DriveItem, MIME_CARPETA } from "@/lib/drive-service";
import { leerFactura, normalizarLectura, probarClaude, ClaudeNoDisponibleError, type LecturaFactura } from "@/lib/drive-extractor";
import { cargarFacturaAuto } from "@/lib/carga-auto";
import { abrirCorrida, cerrarCorrida, estaActiva, param } from "@/lib/automatizaciones";
import { detectarEstructura, subcarpetasDe } from "@/lib/drive-madre";

const MIMES_LEIBLES = ["application/pdf", "image/jpeg", "image/png"];
/** Profundidad máxima DESDE la carpeta «Facturas de Proveedores»: proveedor (1) → subcarpetas del proveedor (2 y 3) → archivos. Desde la madre son año → tipo → proveedor → … */
const PROFUNDIDAD_MAX = 3;

export const yaCargado = (nombre: string) => /^\s*CXP\s*-/i.test(nombre);

export interface ItemDetalle {
  archivo: string; carpeta: string; resultado: "cargada" | "bandeja" | "duplicado" | "ignorado" | "error";
  factura_id?: number; motivos?: string[]; renombrado?: boolean; aviso?: string; error?: string;
}
export interface ResultadoCorrida {
  ok: boolean; omitida?: boolean; corrida_id?: number; resumen: string;
  archivos: number; cargadas: number; a_bandeja: number; duplicados: number; ignorados: number; errores: number; detalle: ItemDetalle[];
}

interface Candidato { item: DriveItem; carpetaProveedor: DriveItem; ruta: string }

/** Carpeta del proveedor (primer nivel bajo la raíz) → proveedor del maestro, si su link de Drive está cargado */
async function proveedorDeCarpeta(carpetaId: string): Promise<number | null> {
  const like = `%${carpetaId}%`;
  const a = await db.get(`SELECT id FROM proveedores WHERE drive_carpeta LIKE ? LIMIT 1`, [like]);
  if (a) return Number(a.id);
  const b = await db.get(`SELECT proveedor_id FROM proveedor_drive_carpetas WHERE link LIKE ? LIMIT 1`, [like]);
  return b ? Number(b.proveedor_id) : null;
}

async function recorrer(b: DriveBackend, raizId: string, etiqueta = ""): Promise<Candidato[]> {
  const out: Candidato[] = [];
  const pre = etiqueta ? etiqueta + "/" : "";
  const bajar = async (carpeta: DriveItem, prov: DriveItem, ruta: string, nivel: number) => {
    for (const f of await b.listarArchivos(carpeta.id)) out.push({ item: f, carpetaProveedor: prov, ruta: pre + ruta });
    if (nivel >= PROFUNDIDAD_MAX) return;
    for (const sub of await b.listarCarpetas(carpeta.id)) await bajar(sub, prov, `${ruta}/${sub.name}`, nivel + 1);
  };
  for (const prov of await b.listarCarpetas(raizId)) await bajar(prov, prov, prov.name, 1);
  // los archivos sueltos en la raíz también se leen (carpeta = la raíz)
  const raiz: DriveItem = { id: raizId, name: "(raíz)", mimeType: MIME_CARPETA };
  for (const f of await b.listarArchivos(raizId)) out.push({ item: f, carpetaProveedor: raiz, ruta: pre + "(raíz)" });
  return out;
}

async function lectura(b: DriveBackend, c: Candidato, buffer: Buffer): Promise<LecturaFactura> {
  // Solo en la carpeta local de prueba: si el archivo trae su .extraccion.json se usa en vez de llamar a la API
  if (b.tipo === "local" && fs.existsSync(c.item.id + ".extraccion.json")) return normalizarLectura(JSON.parse(fs.readFileSync(c.item.id + ".extraccion.json", "utf-8")));
  return leerFactura(buffer, c.item.mimeType);
}

export async function correrFacturasDrive(opts: { disparo: string; usuario: string; forzar?: boolean }): Promise<ResultadoCorrida> {
  const vacio = (resumen: string, extra: Partial<ResultadoCorrida> = {}): ResultadoCorrida => ({ ok: false, resumen, archivos: 0, cargadas: 0, a_bandeja: 0, duplicados: 0, ignorados: 0, errores: 0, detalle: [], ...extra });
  if (!opts.forzar && !(await estaActiva("drive_facturas"))) return vacio("La tarea «Facturas de proveedores desde el Drive» está apagada (Configuración → Automatizaciones).", { omitida: true });

  const enCurso = await db.get(`SELECT id FROM corridas_automaticas WHERE clave='drive_facturas' AND estado='en_curso' AND inicio > datetime('now','localtime','-60 minutes')`);
  if (enCurso) return vacio("Ya hay una sincronización en curso. Esperá a que termine.", { omitida: true });

  let b: DriveBackend;
  try { b = await getBackend(); } catch (e: any) { return vacio(String(e.message || e)); }
  let raices: { anio: number; id: string; nombre: string }[];
  try {
    const est = await detectarEstructura(b, { guardar: true });
    raices = subcarpetasDe(est, "facturas");
    if (!raices.length) return vacio(est.modo === "" ? "Falta elegir la carpeta madre de la empresa en Configuración → Google Drive." : (est.avisos.filter(a => !a.startsWith("Todavía")).join(" ") || "No se encontró la carpeta de facturas de proveedores."));
  } catch (e: any) { return vacio("No se pudo leer la estructura del Drive: " + String(e?.message || e).slice(0, 200)); }

  const corridaId = await abrirCorrida("drive_facturas", opts.disparo, opts.usuario);
  const detalle: ItemDetalle[] = [];
  const cont = { archivos: 0, cargadas: 0, a_bandeja: 0, duplicados: 0, ignorados: 0, errores: 0 };
  const cerrar = async (estado: "ok" | "parcial" | "error", resumen: string): Promise<ResultadoCorrida> => {
    await cerrarCorrida(corridaId, estado, cont, resumen, detalle);
    await db.run(`UPDATE parametros SET valor=? WHERE clave='automatico_ultima_corrida'`, [new Date().toISOString()]).catch(() => {});
    return { ok: estado !== "error", corrida_id: corridaId, resumen, ...cont, detalle };
  };

  try {
    const puedeEscribir = b.tipo === "local" || (await tokenPermiteEscribir());
    const prefijo = await param("drive_prefijo_cargado", "CXP - ");
    const candidatos: Candidato[] = [];
    for (const r of raices) candidatos.push(...await recorrer(b, r.id, raices.length > 1 ? String(r.anio) : ""));
    let claudeProbado = b.tipo === "local";

    for (const c of candidatos) {
      const f = c.item, nombre = f.name;
      if (yaCargado(nombre)) { cont.ignorados++; continue; }                                  // ya cargada: se saltea
      if (!MIMES_LEIBLES.includes(f.mimeType)) { cont.ignorados++; continue; }                // solo PDF, JPG y PNG
      const visto = await db.get(`SELECT resultado, intentos, modificado FROM drive_archivos_vistos WHERE drive_file_id=?`, [f.id]);
      // Solo lo nuevo o modificado desde la última corrida: un archivo ya procesado se saltea, salvo que se haya modificado después
      const modificadoDespues = !!(visto && f.modifiedTime && visto.modificado && String(f.modifiedTime) > String(visto.modificado) && visto.resultado !== "cargada");
      if (visto && visto.resultado !== "error" && !modificadoDespues) { cont.ignorados++; continue; }  // ya procesado en otra corrida
      if (visto && Number(visto.intentos) >= 3) { cont.ignorados++; continue; }
      const yaEnSistema = await db.get(`SELECT id FROM facturas_recibidas WHERE drive_file_id=?`, [f.id]);
      if (yaEnSistema) { cont.ignorados++; continue; }

      cont.archivos++;
      const marcar = (res: string, fid?: number, err = "") => db.run(
        `INSERT INTO drive_archivos_vistos (drive_file_id,nombre,carpeta,resultado,factura_id,intentos,ultimo_error,corrida_id,modificado) VALUES (?,?,?,?,?,1,?,?,?)
         ON CONFLICT(drive_file_id) DO UPDATE SET resultado=excluded.resultado, factura_id=excluded.factura_id, intentos=intentos+1, ultimo_error=excluded.ultimo_error, corrida_id=excluded.corrida_id, modificado=excluded.modificado, actualizado_en=datetime('now','localtime')`,
        [f.id, nombre, c.ruta, res, fid ?? null, err, corridaId, f.modifiedTime || ""]);
      try {
        const buffer = await b.descargar(f.id);
        if (!claudeProbado && !(b.tipo === "local" && fs.existsSync(f.id + ".extraccion.json"))) {
          const p = await probarClaude();
          if (!p.ok) throw new ClaudeNoDisponibleError(p.error || "La API de Claude no está disponible.");
          claudeProbado = true;
        }
        const l = await lectura(b, c, buffer);
        const provCarpeta = c.carpetaProveedor.name === "(raíz)" ? null : await proveedorDeCarpeta(c.carpetaProveedor.id);
        const r = await cargarFacturaAuto(l, { driveFileId: f.id, driveUrl: f.webViewLink, carpeta: c.ruta, nombreOriginal: nombre, mimeType: f.mimeType, buffer, corridaId, proveedorDeCarpeta: provCarpeta });

        if (r.resultado === "duplicado") {
          cont.duplicados++; await marcar("duplicado", r.factura_id);
          detalle.push({ archivo: nombre, carpeta: c.ruta, resultado: "duplicado", factura_id: r.factura_id, motivos: r.motivos });
        } else if (r.resultado === "bandeja") {
          cont.a_bandeja++; await marcar("bandeja", r.factura_id);
          detalle.push({ archivo: nombre, carpeta: c.ruta, resultado: "bandeja", factura_id: r.factura_id, motivos: r.motivos });
        } else {
          cont.cargadas++; await marcar("cargada", r.factura_id);
          const item: ItemDetalle = { archivo: nombre, carpeta: c.ruta, resultado: "cargada", factura_id: r.factura_id, renombrado: false };
          if (!puedeEscribir) item.aviso = "No se renombró: la conexión con el Drive es de solo lectura. Reconectá la cuenta para dar permiso de escritura.";
          else {
            try { await b.renombrar(f.id, prefijo + nombre); item.renombrado = true; }
            catch (e: any) { item.aviso = "Se cargó, pero no se pudo renombrar en el Drive: " + String(e?.message || e).slice(0, 120); }
          }
          detalle.push(item);
        }
      } catch (e: any) {
        if (e instanceof ClaudeNoDisponibleError) {
          // Sin la API de Claude no se puede leer nada: se corta y no se toca ningún archivo
          return await cerrar("error", `No se leyó ningún archivo: ${e.message}`);
        }
        cont.errores++;
        const msg = String(e?.message || e).slice(0, 300);
        await marcar("error", undefined, msg);
        const intentos = Number(visto?.intentos || 0) + 1;
        if (intentos >= 3) {
          // Después de 3 intentos no se sigue gastando la API: queda en la Bandeja para cargarlo a mano
          const provId = c.carpetaProveedor.name === "(raíz)" ? null : await proveedorDeCarpeta(c.carpetaProveedor.id);
          const ins = await db.run(
            `INSERT INTO facturas_recibidas (proveedor_id, tipo_comprobante, punto_venta, numero, fecha_emision, fecha_vencimiento, importe_neto, tipo_iva, importe_iva, importe_total, estado, origen, motivo_revision, drive_file_id, drive_url, drive_carpeta, archivo_drive_original, carga_auto, corrida_id)
             VALUES (?,?,?,?,?,?,0,'exento',0,0,'requiere_revision','drive',?,?,?,?,?,0,?)`,
            [provId ?? 0, "Factura", "", "", new Date().toISOString().slice(0, 10), new Date().toISOString().slice(0, 10), `No se pudo leer el archivo después de ${intentos} intentos: ${msg}`, f.id, f.webViewLink || "", c.ruta, nombre, corridaId]);
          await marcar("bandeja", Number(ins.lastInsertRowid), msg);
          cont.a_bandeja++; cont.errores--;
          detalle.push({ archivo: nombre, carpeta: c.ruta, resultado: "bandeja", factura_id: Number(ins.lastInsertRowid), motivos: [`No se pudo leer el archivo (${intentos} intentos): ${msg}`] });
          continue;
        }
        detalle.push({ archivo: nombre, carpeta: c.ruta, resultado: "error", error: msg });
      }
    }

    if (cont.archivos === 0) return await cerrar("ok", `No había archivos nuevos (${cont.ignorados} ya procesados o ya cargados).`);
    const partes = [`Se cargaron ${cont.cargadas} factura${cont.cargadas === 1 ? "" : "s"}`];
    const motivos: Record<string, number> = {};
    for (const d of detalle) if (d.resultado === "bandeja") for (const m of d.motivos || []) {
      const clave = m.startsWith("Proveedor nuevo") ? "proveedor nuevo" : m.startsWith("El receptor") ? "receptor distinto" : m.startsWith("Los importes") ? "importes que no suman" : m.startsWith("Confianza") ? "confianza baja" : m.includes("cuenta contable") ? "proveedor sin cuenta contable" : m.includes("nota de crédito") ? "nota de crédito sin imputar" : m.includes("cerrado") ? "período cerrado" : "otros motivos";
      motivos[clave] = (motivos[clave] || 0) + 1;
    }
    partes.push(`${cont.a_bandeja} quedaron en la bandeja${cont.a_bandeja ? " (" + Object.entries(motivos).map(([k, v]) => `${v} ${k}`).join(", ") + ")" : ""}`);
    if (cont.duplicados) partes.push(`${cont.duplicados} duplicada${cont.duplicados === 1 ? "" : "s"} (no se cargaron)`);
    if (cont.errores) partes.push(`${cont.errores} con error`);
    const sinRenombrar = detalle.filter(d => d.resultado === "cargada" && !d.renombrado).length;
    if (sinRenombrar) partes.push(`${sinRenombrar} sin renombrar en el Drive`);
    return await cerrar(cont.errores > 0 || sinRenombrar > 0 ? "parcial" : "ok", partes.join(", ") + ".");
  } catch (e: any) {
    return await cerrar("error", "La corrida se cortó: " + String(e?.message || e).slice(0, 300));
  }
}

/**
 * Cuando una persona aprueba en la Bandeja una factura que vino del Drive, el archivo también se marca como cargado
 * (prefijo "CXP - "), igual que las que se cargan solas. Es "mejor esfuerzo": si el Drive no deja, se avisa pero la factura queda aprobada.
 */
export async function marcarCargadaEnDrive(facturaId: number): Promise<{ renombrado: boolean; aviso?: string }> {
  const f = await db.get(`SELECT drive_file_id, archivo_drive_original, origen FROM facturas_recibidas WHERE id=?`, [facturaId]);
  if (!f || f.origen !== "drive" || !f.drive_file_id || !f.archivo_drive_original) return { renombrado: false };
  if (yaCargado(String(f.archivo_drive_original))) return { renombrado: false };
  try {
    const b = await getBackend();
    if (b.tipo !== "local" && !(await tokenPermiteEscribir())) return { renombrado: false, aviso: "No se renombró en el Drive: la conexión es de solo lectura." };
    const prefijo = await param("drive_prefijo_cargado", "CXP - ");
    const nuevoId = await b.renombrar(String(f.drive_file_id), prefijo + String(f.archivo_drive_original));
    if (nuevoId !== f.drive_file_id) await db.run(`UPDATE facturas_recibidas SET drive_file_id=? WHERE id=?`, [nuevoId, facturaId]);
    await db.run(`UPDATE drive_archivos_vistos SET resultado='cargada', actualizado_en=datetime('now','localtime') WHERE drive_file_id=?`, [f.drive_file_id]);
    return { renombrado: true };
  } catch (e: any) {
    return { renombrado: false, aviso: "No se pudo renombrar en el Drive: " + String(e?.message || e).slice(0, 120) };
  }
}
