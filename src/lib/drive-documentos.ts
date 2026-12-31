/**
 * Documentos de la carpeta del año que no son facturas de proveedores: Facturación y Ventas, Impuestos y Legal.
 *  - Ventas: cada PDF se vincula a su factura emitida por número. Si la factura no existe NO se crea: va a la Bandeja.
 *  - Impuestos: se propone vincular el archivo a la DDJJ o al vencimiento (por impuesto y período). Una persona lo confirma en la Bandeja.
 *  - Legal: se propone sumarlo al Legajo de la empresa. Una persona lo confirma en la Bandeja.
 * Solo se procesan archivos nuevos o modificados desde la última corrida (id + fecha de modificación). No se renombra ni se mueve nada en el Drive.
 */
import fs from "fs";
import path from "path";
import db from "@/lib/db";
import { getBackend, type DriveBackend, type DriveItem } from "@/lib/drive-service";
import { abrirCorrida, cerrarCorrida, estaActiva } from "@/lib/automatizaciones";
import { detectarEstructura, subcarpetasDe, normNombre, type ClaveSubcarpeta } from "@/lib/drive-madre";
import { raizEmpresa } from "@/lib/empresa-contexto";
import { TIPOS_DOCUMENTO_EMPRESA } from "@/lib/legajo-empresa";
import { carpetaLegajoEmpresa } from "@/lib/legajo-carpetas";
import type { ResultadoCorrida, ItemDetalle } from "@/lib/drive-sync";

const MIMES = ["application/pdf", "image/jpeg", "image/png"];
const MIMES_LEGAL = [...MIMES, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/msword", "application/vnd.ms-excel"];
const PROFUNDIDAD_MAX = 3;
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// ───────────────────────── Lectura del nombre ─────────────────────────

/** Punto de venta y número de una factura a partir del nombre del archivo ("00003-00000356", "FC 3-356", "CXC - 30714759724_002_00001_00000002"). */
export function numeroDeNombre(nombre: string): { pv?: number; numero?: number; clase?: "Factura" | "Nota de Cr" | "Nota de D"; letra?: string } | null {
  const r = numeroSinClase(nombre);
  if (!r) return null;
  const n = normNombre(nombre);
  const clase = /(^| )(nc|nota de credito|notas de credito)( |$)/.test(n) ? "Nota de Cr" : /(^| )(nd|nota de debito)( |$)/.test(n) ? "Nota de D" : /(^| )(fc|fa|factura|facturas)( |$)/.test(n) ? "Factura" : undefined;
  const l = n.match(/(?:^| )(?:fc|fa|nc|nd|factura|nota de credito|nota de debito) ([abcem])(?= |$)/);
  return { ...r, clase, letra: l ? l[1].toUpperCase() : undefined };
}
function numeroSinClase(nombre: string): { pv?: number; numero?: number } | null {
  const n = nombre.replace(/\.[a-z0-9]{2,4}$/i, "");
  let m = n.match(/(\d{4,5})\s*[-_]\s*(\d{6,8})(?!\d)/);
  if (m) return { pv: Number(m[1]), numero: Number(m[2]) };
  m = n.match(/(?:^|[^a-z])(?:fc|fa|nc|nd|factura|comprobante|f)\.?\s*(?:[abcem]\s*)?(\d{1,5})\s*[-_]\s*(\d{1,8})(?!\d)/i);
  if (m) return { pv: Number(m[1]), numero: Number(m[2]) };
  m = n.match(/(?:^|[^a-z])(?:fc|fa|nc|nd|factura|n[º°o]?|nro|numero)\.?\s*(?:[abcem]\s)?(\d{3,8})(?!\d)/i);
  if (m) return { numero: Number(m[1]) };
  return null;
}

const IMPUESTOS: [string, RegExp, string][] = [
  ["IVA", /\biva\b|\b2002\b/, "IVA"],
  ["IIBB", /\biibb\b|ingresos brutos|\bsircreb\b|\barba\b|\bagip\b/, "IIBB"],
  ["SICORE", /\bsicore\b|retenciones? (de )?ganancias/, "SICORE"],
  ["Ganancias", /\bganancias\b/, "Ganancias"],
  ["Bienes Personales", /bienes personales/, "Bienes Personales"],
  ["Cargas Sociales", /\b931\b|\bsuss\b|cargas sociales|\bsicoss\b/, "Cargas Sociales"],
  ["ART", /\bart\b/, "ART"],
  ["Plan de pagos", /plan de pagos|mis facilidades/, "Plan de pagos"],
];
export function impuestoDeNombre(texto: string): { tipo: string; clave: string } | null {
  const n = normNombre(texto);
  for (const [tipo, re, clave] of IMPUESTOS) if (re.test(n)) return { tipo, clave };
  return null;
}
/** Período AAAA-MM de un nombre: "11-2026", "2026-11", "202611", "noviembre 2026". */
export function periodoDeNombre(texto: string): string {
  const n = normNombre(texto);
  let m = n.match(/(?:^| )(20\d{2}) ?(0[1-9]|1[0-2])(?: |$)/); if (m) return `${m[1]}-${m[2]}`;
  m = n.match(/(?:^| )(0[1-9]|1[0-2]) ?(20\d{2})(?: |$)/); if (m) return `${m[2]}-${m[1]}`;
  m = n.match(/(?:^| )(20\d{2})(0[1-9]|1[0-2])(?: |$)/); if (m) return `${m[1]}-${m[2]}`;
  for (let i = 0; i < 12; i++) { m = n.match(new RegExp(`${MESES[i]}[a-z]* (?:de )?(20\\d{2})`)); if (m) return `${m[1]}-${String(i + 1).padStart(2, "0")}`; }
  return "";
}
export function tipoLegajoDeNombre(nombre: string): string {
  const n = normNombre(nombre);
  const reglas: [RegExp, string][] = [[/estatuto|contrato social/, "Estatuto"], [/constancia.*cuit|cuit/, "Constancia de CUIT"], [/convenio multilateral/, "Inscripción Convenio Multilateral"],
    [/cumplimiento fiscal/, "Certificado de cumplimiento fiscal"], [/balance/, "Balance"], [/bienes personales/, "Bienes Personales Acc. y Part."], [/participaciones/, "Participaciones societarias"], [/ganancias/, "Impuesto a las Ganancias"]];
  for (const [re, t] of reglas) if (re.test(n) && TIPOS_DOCUMENTO_EMPRESA.includes(t)) return t;
  return "Otro";
}

// ───────────────────────── Recorrido ─────────────────────────

interface Archivo { item: DriveItem; ruta: string; anio: number }
async function archivosDe(b: DriveBackend, raizId: string, anio: number, nombreRaiz: string): Promise<Archivo[]> {
  const out: Archivo[] = [];
  const bajar = async (c: string, ruta: string, nivel: number) => {
    for (const f of await b.listarArchivos(c)) out.push({ item: f, ruta, anio });
    if (nivel >= PROFUNDIDAD_MAX) return;
    for (const s of await b.listarCarpetas(c)) await bajar(s.id, `${ruta}/${s.name}`, nivel + 1);
  };
  await bajar(raizId, nombreRaiz, 0);
  return out;
}

const urlDe = (f: DriveItem, b: DriveBackend) => f.webViewLink || (b.tipo === "google" ? `https://drive.google.com/file/d/${f.id}/view` : "");
const limpio = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "archivo";

async function guardarCopia(b: DriveBackend, f: DriveItem, relDir: string): Promise<string> {
  const raiz = await raizEmpresa();
  const rel = path.posix.join(relDir, `${Date.now()}_${limpio(f.name)}`);
  fs.mkdirSync(path.join(raiz, relDir), { recursive: true });
  fs.writeFileSync(path.join(raiz, rel), await b.descargar(f.id));
  return rel;
}

// ───────────────────────── Ventas ─────────────────────────

async function facturasEmitidasPorNumero(n: { pv?: number; numero?: number; clase?: string; letra?: string }) {
  let todas = await facturasEmitidasPorNumeroTodas(n);
  if (todas.length > 1 && n.letra) { const f = todas.filter((x: any) => String(x.tipo_comprobante).trim().endsWith(" " + n.letra)); if (f.length) todas = f; }
  // Si el nombre dice FC / NC / ND y eso deja al menos una, se usa para desempatar (el mismo número puede ser una factura y una nota)
  if (todas.length > 1 && n.clase) { const f = todas.filter((x: any) => String(x.tipo_comprobante).startsWith(n.clase!)); if (f.length) return f; }
  return todas;
}
async function facturasEmitidasPorNumeroTodas(n: { pv?: number; numero?: number }) {
  if (n.numero === undefined) return [];
  const args: any[] = [n.numero];
  let sql = `SELECT fe.id, fe.tipo_comprobante, fe.punto_venta, fe.numero, fe.fecha_emision, fe.importe_total, fe.drive_file_id, fe.pdf_path, c.razon_social AS cliente
             FROM facturas_emitidas fe LEFT JOIN clientes c ON c.id=fe.cliente_id WHERE CAST(fe.numero AS INTEGER)=?`;
  if (n.pv !== undefined) { sql += ` AND CAST(fe.punto_venta AS INTEGER)=?`; args.push(n.pv); }
  return db.all(sql + ` ORDER BY fe.id`, args);
}

export async function vincularFacturaEmitida(b: DriveBackend, f: DriveItem, facturaId: number, carpeta: string): Promise<void> {
  const fe = await db.get(`SELECT pdf_path FROM facturas_emitidas WHERE id=?`, [facturaId]);
  let pdf = String(fe?.pdf_path || "");
  // Si la factura no tenía PDF, se guarda una copia; si ya tenía uno no se toca
  if (!pdf) pdf = await guardarCopia(b, f, path.posix.join("facturas-pdf", "drive", "ventas"));
  await db.run(`UPDATE facturas_emitidas SET pdf_path=?, drive_file_id=?, drive_url=?, drive_carpeta=? WHERE id=?`, [pdf, f.id, urlDe(f, b), carpeta, facturaId]);
}

// ───────────────────────── Propuestas ─────────────────────────

async function candidatosImpuesto(tipo: string, clave: string, periodo: string) {
  const out: { tipo: "ddjj" | "vencimiento"; id: number; descripcion: string }[] = [];
  const like = `%${clave}%`;
  const ddjj = await db.all(
    `SELECT id, tipo, periodo, vep FROM declaraciones_juradas WHERE tipo LIKE ? ${periodo ? "AND periodo=?" : ""} ORDER BY periodo DESC, id DESC LIMIT 8`, periodo ? [like, periodo] : [like]);
  for (const d of ddjj) out.push({ tipo: "ddjj", id: Number(d.id), descripcion: `DDJJ ${d.tipo} · período ${d.periodo || "—"}${d.vep ? " · VEP " + d.vep : ""}` });
  if (periodo) {
    // la DDJJ de un período vence en el mes siguiente
    const [a, m] = periodo.split("-").map(Number);
    const sig = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
    const venc = await db.all(`SELECT id, descripcion, fecha_vencimiento FROM vencimientos_fiscales WHERE descripcion LIKE ? AND substr(fecha_vencimiento,1,7)=? ORDER BY fecha_vencimiento LIMIT 6`, [`%${tipo}%`, sig]);
    for (const v of venc) out.push({ tipo: "vencimiento", id: Number(v.id), descripcion: `Vencimiento ${v.descripcion} · ${v.fecha_vencimiento}` });
  }
  return out;
}

export async function candidatosDe(docId: number, q = "") {
  const d = await db.get(`SELECT * FROM drive_documentos WHERE id=?`, [docId]);
  if (!d) return [];
  if (d.categoria === "ventas") {
    const n = q.trim() ? { numero: Number(q.replace(/\D/g, "")) || undefined } : numeroDeNombre(String(d.nombre)) || {};
    if (n.numero !== undefined) return (await facturasEmitidasPorNumero({ numero: n.numero, pv: (n as any).pv, clase: (n as any).clase, letra: (n as any).letra })).map((x: any) => ({ tipo: "factura_emitida", id: Number(x.id), descripcion: `${x.tipo_comprobante} ${x.punto_venta}-${x.numero} · ${x.cliente || "—"} · ${x.fecha_emision} · ${Number(x.importe_total).toLocaleString("es-AR")}${x.drive_file_id ? " · YA TIENE un archivo del Drive" : ""}` }));
    return [];
  }
  if (d.categoria === "impuestos") {
    const imp = impuestoDeNombre(`${d.nombre} ${d.carpeta}`);
    const periodo = periodoDeNombre(String(d.nombre)) || periodoDeNombre(String(d.carpeta));
    const base = imp ? await candidatosImpuesto(imp.tipo, imp.clave, periodo) : [];
    if (q.trim()) {
      const extra = await db.all(`SELECT id, tipo, periodo FROM declaraciones_juradas WHERE tipo LIKE ? OR periodo LIKE ? ORDER BY periodo DESC LIMIT 10`, [`%${q.trim()}%`, `%${q.trim()}%`]);
      for (const e of extra) if (!base.some(x => x.tipo === "ddjj" && x.id === Number(e.id))) base.push({ tipo: "ddjj", id: Number(e.id), descripcion: `DDJJ ${e.tipo} · período ${e.periodo || "—"}` });
    }
    return base;
  }
  return [];
}

// ───────────────────────── Confirmación desde la Bandeja ─────────────────────────

export async function confirmarDocumento(id: number, o: { destino_tipo?: string; destino_id?: number; tipo?: string; fecha?: string; descripcion?: string; usuario: string }): Promise<{ ok: boolean; mensaje: string }> {
  const d = await db.get(`SELECT * FROM drive_documentos WHERE id=?`, [id]);
  if (!d) return { ok: false, mensaje: "El documento no existe" };
  if (d.estado !== "pendiente") return { ok: false, mensaje: "Ese documento ya se resolvió" };
  const b = await getBackend();
  const f = await b.info(String(d.drive_file_id));
  let archivoLocal = "", destinoTipo = "", destinoId: number | null = null, mensaje = "";

  if (d.categoria === "ventas") {
    if (o.destino_tipo !== "factura_emitida" || !o.destino_id) return { ok: false, mensaje: "Elegí la factura emitida" };
    await vincularFacturaEmitida(b, f, o.destino_id, String(d.carpeta));
    destinoTipo = "factura_emitida"; destinoId = o.destino_id; mensaje = "El PDF quedó vinculado a la factura emitida.";
  } else if (d.categoria === "impuestos") {
    if (!o.destino_id || !["ddjj", "vencimiento"].includes(String(o.destino_tipo))) return { ok: false, mensaje: "Elegí la DDJJ o el vencimiento" };
    const rel = await guardarCopia(b, f, path.posix.join("datos", "impuestos-drive", String(d.anio || "")));
    archivoLocal = rel;
    if (o.destino_tipo === "ddjj") {
      const dj = await db.get(`SELECT archivo_path, adjuntos FROM declaraciones_juradas WHERE id=?`, [o.destino_id]);
      if (!dj) return { ok: false, mensaje: "La DDJJ no existe" };
      if (!dj.archivo_path) await db.run(`UPDATE declaraciones_juradas SET archivo_path=? WHERE id=?`, [rel, o.destino_id]);
      else await db.run(`UPDATE declaraciones_juradas SET adjuntos=? WHERE id=?`, [[dj.adjuntos, rel].filter(Boolean).join(";"), o.destino_id]);
    } else {
      const v = await db.get(`SELECT archivo_path FROM vencimientos_fiscales WHERE id=?`, [o.destino_id]);
      if (!v) return { ok: false, mensaje: "El vencimiento no existe" };
      await db.run(`UPDATE vencimientos_fiscales SET archivo_path=? WHERE id=?`, [[v.archivo_path, rel].filter(Boolean).join(";"), o.destino_id]);
    }
    destinoTipo = String(o.destino_tipo); destinoId = o.destino_id; mensaje = "El archivo quedó adjunto.";
  } else if (d.categoria === "legal") {
    const tipo = o.tipo || tipoLegajoDeNombre(String(d.nombre));
    if (!TIPOS_DOCUMENTO_EMPRESA.includes(tipo)) return { ok: false, mensaje: "Elegí el tipo de documento" };
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(o.fecha || "")) ? String(o.fecha) : String(d.modificado || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false, mensaje: "Indicá la fecha del documento" };
    const carpeta = await carpetaLegajoEmpresa();
    fs.mkdirSync(carpeta, { recursive: true });
    const ext = path.extname(String(d.nombre)).toLowerCase();
    const enDisco = `${Date.now()}${ext}`;
    fs.writeFileSync(path.join(carpeta, enDisco), await b.descargar(f.id));
    const r = await db.run(`INSERT INTO empresa_documentos (tipo, descripcion, fecha, vencimiento, archivo, nombre_archivo, subido_por) VALUES (?,?,?,?,?,?,?)`,
      [tipo, o.descripcion || `Desde el Drive: ${d.carpeta}`, fecha, "", enDisco, String(d.nombre), o.usuario]);
    destinoTipo = "legajo_empresa"; destinoId = Number(r.lastInsertRowid); mensaje = "El documento se sumó al Legajo de la empresa.";
  } else return { ok: false, mensaje: "Categoría desconocida" };

  await db.run(`UPDATE drive_documentos SET estado='vinculado', destino_tipo=?, destino_id=?, archivo_local=?, resuelto_por=?, resuelto_en=datetime('now','localtime') WHERE id=?`,
    [destinoTipo, destinoId, archivoLocal, o.usuario, id]);
  return { ok: true, mensaje };
}

export async function descartarDocumento(id: number, usuario: string, motivo: string) {
  await db.run(`UPDATE drive_documentos SET estado='descartado', motivo=?, resuelto_por=?, resuelto_en=datetime('now','localtime') WHERE id=? AND estado='pendiente'`, [motivo || "Descartado a mano", usuario, id]);
}

// ───────────────────────── Corrida ─────────────────────────

export async function correrDocumentosDrive(opts: { disparo: string; usuario: string; forzar?: boolean }): Promise<ResultadoCorrida> {
  const vacio = (resumen: string, extra: Partial<ResultadoCorrida> = {}): ResultadoCorrida => ({ ok: false, resumen, archivos: 0, cargadas: 0, a_bandeja: 0, duplicados: 0, ignorados: 0, errores: 0, detalle: [], ...extra });
  if (!opts.forzar && !(await estaActiva("drive_documentos" as any))) return vacio("La tarea «Facturas emitidas, impuestos y legal desde el Drive» está apagada.", { omitida: true });
  const enCurso = await db.get(`SELECT id FROM corridas_automaticas WHERE clave='drive_documentos' AND estado='en_curso' AND inicio > datetime('now','localtime','-60 minutes')`);
  if (enCurso) return vacio("Ya hay una corrida de documentos en curso.", { omitida: true });
  let b: DriveBackend;
  try { b = await getBackend(); } catch (e: any) { return vacio(String(e.message || e)); }
  let est;
  try { est = await detectarEstructura(b, { guardar: true }); } catch (e: any) { return vacio("No se pudo leer la estructura del Drive: " + String(e?.message || e).slice(0, 200)); }
  if (est.modo !== "madre") return vacio("Hace falta la carpeta madre (Configuración → Google Drive) para leer ventas, impuestos y legal.", { omitida: true });

  const corridaId = await abrirCorrida("drive_documentos", opts.disparo, opts.usuario);
  const detalle: ItemDetalle[] = [];
  const cont = { archivos: 0, cargadas: 0, a_bandeja: 0, duplicados: 0, ignorados: 0, errores: 0 };
  const cerrar = async (estado: "ok" | "parcial" | "error", resumen: string): Promise<ResultadoCorrida> => {
    await cerrarCorrida(corridaId, estado, cont, resumen, detalle);
    return { ok: estado !== "error", corrida_id: corridaId, resumen, ...cont, detalle };
  };
  try {
    const categorias: [ClaveSubcarpeta, string][] = [["ventas", "ventas"], ["impuestos", "impuestos"], ["legal", "legal"]];
    for (const [clave, categoria] of categorias) {
      for (const raiz of subcarpetasDe(est, clave)) {
        for (const a of await archivosDe(b, raiz.id, raiz.anio, `${raiz.anio}/${raiz.nombre}`)) {
          const f = a.item;
          if (!(categoria === "legal" ? MIMES_LEGAL : MIMES).includes(f.mimeType)) { cont.ignorados++; continue; }
          const visto = await db.get(`SELECT id, modificado FROM drive_documentos WHERE drive_file_id=?`, [f.id]);
          if (visto && !(f.modifiedTime && visto.modificado && String(f.modifiedTime) > String(visto.modificado))) { cont.ignorados++; continue; }
          if (categoria === "ventas") {
            const yaVinc = await db.get(`SELECT id FROM facturas_emitidas WHERE drive_file_id=?`, [f.id]);
            if (yaVinc) { cont.ignorados++; continue; }
          }
          cont.archivos++;
          try {
            let estado = "pendiente", motivo = "", propuesta: any = {}, destinoTipo = "", destinoId: number | null = null;
            if (categoria === "ventas") {
              const n = numeroDeNombre(f.name);
              if (!n) motivo = "No se pudo leer el número de factura del nombre del archivo";
              else {
                const fes = await facturasEmitidasPorNumero(n);
                if (fes.length === 0) motivo = `No existe la factura emitida ${n.pv !== undefined ? String(n.pv).padStart(5, "0") + "-" : ""}${String(n.numero).padStart(8, "0")}: no se crea sola`;
                else if (fes.length > 1) { motivo = `El número ${n.numero} coincide con ${fes.length} facturas emitidas: elegir cuál`; propuesta = { candidatas: fes.map((x: any) => x.id) }; }
                else if (fes[0].drive_file_id && fes[0].drive_file_id !== f.id) motivo = `La factura ${fes[0].punto_venta}-${fes[0].numero} ya tiene otro archivo del Drive vinculado`;
                else {
                  await vincularFacturaEmitida(b, f, Number(fes[0].id), a.ruta);
                  estado = "vinculado"; destinoTipo = "factura_emitida"; destinoId = Number(fes[0].id);
                }
              }
            } else if (categoria === "impuestos") {
              const imp = impuestoDeNombre(`${f.name} ${a.ruta}`), periodo = periodoDeNombre(f.name) || periodoDeNombre(a.ruta);
              propuesta = { impuesto: imp?.tipo || "", periodo };
              motivo = !imp ? "No se reconoció el impuesto por el nombre: elegir la DDJJ o el vencimiento" : !periodo ? `Impuesto ${imp.tipo}, pero no se reconoció el período: elegir la DDJJ o el vencimiento` : `Propuesta: ${imp.tipo} ${periodo}. Confirmar.`;
            } else {
              propuesta = { tipo: tipoLegajoDeNombre(f.name) };
              motivo = `Propuesta: sumar al Legajo de la empresa como «${propuesta.tipo}». Confirmar.`;
            }
            await db.run(
              `INSERT INTO drive_documentos (drive_file_id, categoria, anio, nombre, carpeta, drive_url, mime, modificado, estado, motivo, propuesta, destino_tipo, destino_id, corrida_id)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT(drive_file_id) DO UPDATE SET modificado=excluded.modificado, nombre=excluded.nombre, carpeta=excluded.carpeta, motivo=excluded.motivo, propuesta=excluded.propuesta,
                 estado=CASE WHEN drive_documentos.estado='vinculado' THEN 'vinculado' ELSE excluded.estado END, corrida_id=excluded.corrida_id`,
              [f.id, categoria, a.anio, f.name, a.ruta, urlDe(f, b), f.mimeType, f.modifiedTime || "", estado, motivo, JSON.stringify(propuesta), destinoTipo, destinoId, corridaId]);
            if (estado === "vinculado") { cont.cargadas++; detalle.push({ archivo: f.name, carpeta: a.ruta, resultado: "cargada", motivos: [`Vinculado a la factura emitida ${destinoId}`] }); }
            else { cont.a_bandeja++; detalle.push({ archivo: f.name, carpeta: a.ruta, resultado: "bandeja", motivos: [motivo] }); }
          } catch (e: any) { cont.errores++; detalle.push({ archivo: f.name, carpeta: a.ruta, resultado: "error", error: String(e?.message || e).slice(0, 300) }); }
        }
      }
    }
    const resumen = cont.archivos === 0 ? `No había archivos nuevos (${cont.ignorados} ya vistos o de otro tipo).`
      : `${cont.cargadas} PDF de ventas vinculados a su factura emitida, ${cont.a_bandeja} para confirmar o resolver en la Bandeja${cont.errores ? `, ${cont.errores} con error` : ""}.`;
    return await cerrar(cont.errores ? "parcial" : "ok", resumen);
  } catch (e: any) { return await cerrar("error", "La corrida se cortó: " + String(e?.message || e).slice(0, 300)); }
}
