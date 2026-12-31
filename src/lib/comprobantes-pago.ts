/**
 * Comprobantes de pago desde el Drive (Comprobantes → carpeta del mes).
 * Se activa con el lote: cuando un lote se aprueba y se ejecuta, ContaFlow busca los comprobantes de ESAS OP en Comprobantes → mes
 * hasta encontrarlos todos (corrida de las 00:00 y botón "Buscar comprobantes ahora" del lote). No hay barrido suelto: un comprobante
 * que no coincide con una OP de un lote ejecutado queda en la Bandeja. Lee cada comprobante, lo busca contra esas OP, lo renombra
 * "Comprobante de Pago - Proveedor - FC Nro X", crea la subcarpeta del proveedor solo si hay retención,
 * adjunta el comprobante a la OP y deja el aviso de pago en "Mails a enviar".
 * NUNCA marca pagada una factura solo por el comprobante: si no hay una OP que coincida, va a la Bandeja y no se renombra.
 */
import fs from "fs";
import path from "path";
import db from "@/lib/db";
import { getBackend, tokenPermiteEscribir, type DriveBackend, type DriveItem } from "@/lib/drive-service";
import { leerComprobante, normalizarComprobante, ClaudeNoDisponibleError, probarClaude, type LecturaComprobante } from "@/lib/drive-extractor";
import { abrirCorrida, cerrarCorrida, estaActiva, param, ahoraAR } from "@/lib/automatizaciones";
import { detectarEstructura, subcarpetasDe, hoyDrive } from "@/lib/drive-madre";
import { encolarMail, htmlAvisoPago } from "@/lib/mails";
import { registrarPago } from "@/lib/ordenes-pago";
import { checkPeriodoCerrado } from "@/lib/periodos";
import type { ResultadoCorrida, ItemDetalle } from "@/lib/drive-sync";
import { raizEmpresa } from "@/lib/empresa-contexto";

const MESES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];
const MIMES = ["application/pdf", "image/jpeg", "image/png"];
const r2 = (x: number) => Math.round(x * 100) / 100;
const dig = (s: any) => String(s ?? "").replace(/\D/g, "");
const sinTilde = (s: string) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const norm = (s: string) => sinTilde(s).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
const yaRenombrado = (n: string) => /^\s*Comprobante de Pago\s*-/i.test(n);

/** Nombre del proveedor tal como va en el archivo (los nombres fijos de Ro; si no, personas "Apellido Nombre", empresas sin "SA/SRL") */
export function nombreParaArchivo(razonSocial: string, cuit: string, fijos: Record<string, string>, alternativa = ""): string {
  if (fijos[razonSocial]) return fijos[razonSocial];
  if (alternativa && fijos[alternativa]) return fijos[alternativa];
  const persona = /^(20|23|24|27)/.test(dig(cuit));
  let w = norm(razonSocial).split(" ");
  if (persona) w = w.slice(0, 2);
  else w = w.filter(x => !["SA", "S", "A", "SRL", "R", "L", "SAS", "SOCIEDAD", "ANONIMA"].includes(x) || w.length <= 1);
  return w.map(x => x.charAt(0) + x.slice(1).toLowerCase()).join(" ");
}

export function listaFC(nums: string[]): string {
  const n = nums.map(x => String(Number(dig(x).slice(-8))));
  return n.length <= 1 ? n.join("") : n.slice(0, -1).join(", ") + " y " + n[n.length - 1];
}

/** Números de factura que figuran en el nombre del archivo ("FC 249", "FC Nro 249 y 250") */
export function numerosEnNombre(nombre: string): string[] {
  const m = sinTilde(nombre).match(/FC\s*(?:Nro\.?)?\s*((?:\d{1,8})(?:\s*(?:,|y|-)\s*\d{1,8})*)/i);
  return m ? m[1].split(/\D+/).filter(Boolean).map(x => String(Number(x))) : [];
}

interface Prov { id: number; razon_social: string; cuit: string; email: string; nombre_en_cxp: string }
interface Op { id: number; numero: string; proveedor_id: number; importe_neto: number; total_retenciones: number; estado: string; fecha: string; op_nro_tango: string; comprobante_path: string }
interface FacturaOp { numero: string; importe: number; total: number }

async function proveedorDe(l: LecturaComprobante): Promise<Prov | null> {
  const cols = `id, razon_social, cuit, email, COALESCE(nombre_en_cxp,'') AS nombre_en_cxp`;
  if (l.cbu.length === 22) {
    const r = await db.all(`SELECT ${cols} FROM proveedores WHERE replace(replace(cbu,' ',''),'-','') = ? OR replace(replace(alias_cbu,' ',''),'-','') = ?`, [l.cbu, l.cbu]);
    if (r.length === 1) return r[0] as any;
    if (r.length > 1) { const act = r.filter((x: any) => true); if (act.length === 1) return act[0] as any; }
  }
  if (l.cuit_beneficiario.length === 11) {
    const r = await db.all(`SELECT ${cols} FROM proveedores WHERE replace(cuit,'-','') = ?`, [l.cuit_beneficiario]);
    if (r.length === 1) return r[0] as any;
  }
  if (l.beneficiario) {
    const toks = norm(l.beneficiario).split(" ").filter(w => w.length > 1);
    if (toks.length >= 2) {
      const todos = await db.all(`SELECT ${cols}, nombre_comercial FROM proveedores WHERE activo=1`);
      const c = todos.filter((p: any) => { const w = norm(`${p.razon_social} ${p.nombre_comercial || ""}`).split(" "); return toks.every(t => w.includes(t)); });
      if (c.length === 1) return c[0] as any;
    }
  }
  return null;
}

async function opsAbiertas(provId: number, fechaPago: string, loteId?: number | null): Promise<Op[]> {
  const desde = fechaPago && /^\d{4}-\d{2}-\d{2}$/.test(fechaPago) ? fechaPago : "2000-01-01";
  return await db.all(
    `SELECT op.id, op.numero, op.proveedor_id, op.importe_neto, op.total_retenciones, op.estado, op.fecha, COALESCE(op.op_nro_tango,'') AS op_nro_tango, COALESCE(op.comprobante_path,'') AS comprobante_path
     FROM ordenes_pago op
     WHERE op.proveedor_id=? AND op.estado IN ('pagada','emitida') AND COALESCE(op.comprobante_path,'')='' AND COALESCE(op.comprobante_paths,'')=''
       AND op.fecha >= date(?, '-45 day') AND op.fecha <= date(?, '+10 day')
       AND op.id NOT IN (SELECT op_id FROM comprobantes_pago_drive WHERE estado='vinculado' AND op_id IS NOT NULL)
       AND op.id IN (SELECT i.op_id FROM lotes_pago_items i JOIN lotes_pago l ON l.id=i.lote_id
                     WHERE i.op_id IS NOT NULL AND l.estado='ejecutado' AND ${loteId ? "l.id = ?" : "l.comprobantes_completos_en IS NULL AND l.ejecutado_en IS NOT NULL"})
     ORDER BY op.fecha, op.id`, loteId ? [provId, desde, desde, loteId] : [provId, desde, desde]) as any;
}

async function facturasDeOp(opId: number): Promise<FacturaOp[]> {
  return await db.all(
    `SELECT f.numero, i.importe, f.importe_total AS total FROM ordenes_pago_items i JOIN facturas_recibidas f ON f.id=i.factura_id
     WHERE i.orden_pago_id=? AND f.tipo_comprobante NOT LIKE 'Nota de Cr%' ORDER BY f.fecha_emision, f.numero`, [opId]) as any;
}

/** Busca la OP (o las OP de un mismo lote) que explican el comprobante. null + motivo si no hay una única coincidencia. */
export async function emparejar(l: LecturaComprobante, nombreArchivo: string, loteId?: number | null): Promise<{ prov?: Prov; ops?: Op[]; motivo?: string }> {
  if (!(l.importe > 0)) return { motivo: "No se pudo leer el importe del comprobante" };
  const prov = await proveedorDe(l);
  if (!prov) return { motivo: `No encontré al proveedor (CBU ${l.cbu || "—"}, ${l.beneficiario || "sin beneficiario"}) en el maestro` };
  let cand = await opsAbiertas(prov.id, l.fecha, loteId);
  if (!cand.length) return { prov, motivo: `${prov.razon_social} no tiene una OP de un lote ejecutado que esté esperando comprobante (¿el lote ya se ejecutó?)` };
  const enNombre = numerosEnNombre(nombreArchivo);
  let exactas = cand.filter(o => Math.abs(Number(o.importe_neto) - l.importe) < 0.01);
  if (exactas.length > 1 && enNombre.length) {
    const f: Op[] = [];
    for (const o of exactas) { const fc = (await facturasDeOp(o.id)).map(x => String(Number(dig(x.numero).slice(-8)))); if (enNombre.every(n => fc.includes(n))) f.push(o); }
    if (f.length) exactas = f;
  }
  if (exactas.length === 1) return { prov, ops: exactas };
  if (exactas.length > 1) return { prov, motivo: `Hay ${exactas.length} OP de ${prov.razon_social} con el mismo importe: no se sabe a cuál corresponde` };
  // Varias OP del mismo proveedor que salieron juntas por el banco
  if (cand.length <= 8) {
    const sols: Op[][] = [];
    for (let m = 3; m < (1 << cand.length); m++) {
      if ((m & (m - 1)) === 0) continue; // las de una sola OP ya se probaron
      const sub = cand.filter((_, i) => m & (1 << i));
      if (Math.abs(sub.reduce((a, o) => a + Number(o.importe_neto), 0) - l.importe) < 0.01) sols.push(sub);
    }
    if (sols.length === 1) return { prov, ops: sols[0] };
    if (sols.length > 1) return { prov, motivo: "El importe coincide con más de una combinación de OP" };
  }
  return { prov, motivo: `El importe no coincide con ninguna OP de ${prov.razon_social} (¿pago parcial o es de otro lote?)` };
}

async function guardarLocal(rel: string, buf: Buffer): Promise<string> {
  const abs = path.join(await raizEmpresa(), rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, buf);
  return rel.replace(/\\/g, "/");
}

export async function correrComprobantesDrive(opts: { disparo: string; usuario: string; forzar?: boolean; loteId?: number | null }): Promise<ResultadoCorrida> {
  const vacio = (resumen: string, extra: Partial<ResultadoCorrida> = {}): ResultadoCorrida => ({ ok: false, resumen, archivos: 0, cargadas: 0, a_bandeja: 0, duplicados: 0, ignorados: 0, errores: 0, detalle: [], ...extra });
  if (!opts.forzar && !(await estaActiva("drive_comprobantes"))) return vacio("La tarea «Comprobantes de pago desde el Drive» está apagada.", { omitida: true });
  if (!opts.loteId && !(await lotesEsperandoComprobantes()).length) return vacio("Ningún lote ejecutado está esperando comprobantes: no hay nada que buscar.", { omitida: true });
  let b: DriveBackend;
  try { b = await getBackend(); } catch (e: any) { return vacio(String(e.message || e)); }
  let raicesPagos: { anio: number; id: string; nombre: string }[];
  try {
    const est = await detectarEstructura(b, { guardar: true });
    raicesPagos = subcarpetasDe(est, "pagos");
    if (!raicesPagos.length) return vacio(est.modo === "" ? "Falta elegir la carpeta madre de la empresa en Configuración → Google Drive." : (est.avisos.filter(a => !a.startsWith("Todavía")).join(" ") || "No se encontró la carpeta de pagos a proveedores."));
  } catch (e: any) { return vacio("No se pudo leer la estructura del Drive: " + String(e?.message || e).slice(0, 200)); }

  const corridaId = await abrirCorrida("drive_comprobantes", opts.disparo, opts.usuario);
  const detalle: ItemDetalle[] = [];
  const cont = { archivos: 0, cargadas: 0, a_bandeja: 0, duplicados: 0, ignorados: 0, errores: 0 };
  const cerrar = async (estado: "ok" | "parcial" | "error", resumen: string): Promise<ResultadoCorrida> => {
    await cerrarCorrida(corridaId, estado, cont, resumen, detalle);
    return { ok: estado !== "error", corrida_id: corridaId, resumen, ...cont, detalle };
  };

  try {
    const puedeEscribir = b.tipo === "local" || (await tokenPermiteEscribir());
    let nombresFijos: Record<string, string> = {};
    try { nombresFijos = JSON.parse(await param("comprobantes_nombres_fijos", "{}")); } catch { nombresFijos = {}; }
    const hoy = await hoyDrive();
    const mesesBuscar = [MESES[hoy.mes - 1], MESES[(hoy.mes + 10) % 12]];
    // En cada carpeta de pagos (la del año en curso y, en enero, la del año anterior) se miran el mes actual y el anterior
    const carpetasMes: DriveItem[] = [];
    for (const r of raicesPagos) carpetasMes.push(...(await b.listarCarpetas(r.id)).filter(c => mesesBuscar.some(m => norm(c.name).includes(m))));
    let claudeProbado = b.tipo === "local";

    for (const mes of carpetasMes) {
      const enMes = await b.listarArchivos(mes.id);
      const subcarpetas = await b.listarCarpetas(mes.id);
      const nombresUsados = new Set<string>(enMes.map(f => f.name));
      for (const sc of subcarpetas) for (const f of await b.listarArchivos(sc.id)) nombresUsados.add(f.name);

      const sueltos = enMes.filter(f => MIMES.includes(f.mimeType) && !yaRenombrado(f.name));
      cont.ignorados += enMes.length - sueltos.length;
      // OP y certificados por nombre: O_P_<n>.pdf y O_P_<n>_G<n>.pdf
      const ops = sueltos.filter(f => /^O_P_\d+\.pdf$/i.test(f.name));
      const certs = sueltos.filter(f => /^O_P_\d+_G\d+/i.test(f.name));
      const bancarios = sueltos.filter(f => !ops.includes(f) && !certs.includes(f));
      const usados = new Set<string>();

      for (const f of bancarios) {
        const previo = await db.get(`SELECT estado, lectura_json FROM comprobantes_pago_drive WHERE drive_file_id=?`, [f.id]);
        if (previo?.estado === "vinculado") { cont.ignorados++; continue; }
        cont.archivos++;
        try {
          const buffer = await b.descargar(f.id);
          let l: LecturaComprobante;
          if (previo?.lectura_json) l = normalizarComprobante(JSON.parse(String(previo.lectura_json)));
          else if (b.tipo === "local" && fs.existsSync(f.id + ".extraccion.json")) l = normalizarComprobante(JSON.parse(fs.readFileSync(f.id + ".extraccion.json", "utf-8")));
          else {
            if (!claudeProbado) { const p = await probarClaude(); if (!p.ok) throw new ClaudeNoDisponibleError(p.error || "La API de Claude no está disponible."); claudeProbado = true; }
            l = await leerComprobante(buffer, f.mimeType);
          }
          const guardarEstado = async (estado: string, motivo: string, extra: Record<string, any> = {}) => {
            await db.run(
              `INSERT INTO comprobantes_pago_drive (drive_file_id, nombre_original, nombre_nuevo, carpeta_mes, tipo, estado, op_id, proveedor_id, monto, fecha, cbu, facturas, motivo, corrida_id, lectura_json, archivo_local)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT(drive_file_id) DO UPDATE SET nombre_nuevo=excluded.nombre_nuevo, estado=excluded.estado, op_id=excluded.op_id, proveedor_id=excluded.proveedor_id, motivo=excluded.motivo, corrida_id=excluded.corrida_id, lectura_json=excluded.lectura_json, facturas=excluded.facturas, archivo_local=excluded.archivo_local, procesado_en=datetime('now','localtime')`,
              [f.id, f.name, extra.nombre_nuevo || "", mes.name, "comprobante", estado, extra.op_id ?? null, extra.proveedor_id ?? null, l.importe, l.fecha, l.cbu, extra.facturas || "", motivo, corridaId, JSON.stringify(l), extra.archivo_local || ""]);
          };
          if (l.tipo !== "transferencia" || l.confianza < 0.6) {
            await guardarEstado("sin_vincular", l.tipo !== "transferencia" ? `No parece un comprobante de transferencia (se leyó como "${l.tipo}")` : "Lectura poco confiable");
            cont.a_bandeja++; detalle.push({ archivo: f.name, carpeta: mes.name, resultado: "bandeja", motivos: ["No se pudo leer como comprobante bancario"] }); continue;
          }
          const m = await emparejar(l, f.name, opts.loteId);
          if (!m.ops || !m.prov) {
            await guardarEstado("sin_vincular", m.motivo || "Sin coincidencia", { proveedor_id: m.prov?.id });
            cont.a_bandeja++; detalle.push({ archivo: f.name, carpeta: mes.name, resultado: "bandeja", motivos: [m.motivo || "Sin coincidencia"] }); continue;
          }
          // Hay coincidencia con una OP: ahora sí se arma todo
          const err = await checkPeriodoCerrado(String(m.ops[0].fecha));
          if (err) { await guardarEstado("sin_vincular", err, { proveedor_id: m.prov.id }); cont.a_bandeja++; detalle.push({ archivo: f.name, carpeta: mes.name, resultado: "bandeja", motivos: [err] }); continue; }

          const facturas: FacturaOp[] = [];
          for (const o of m.ops) facturas.push(...await facturasDeOp(o.id));
          const nums = facturas.map(x => x.numero);
          const parcial = facturas.some(x => Number(x.importe) > 0 && Number(x.importe) < Number(x.total) - 0.01);
          const conRet = m.ops.some(o => Number(o.total_retenciones) > 0);
          const certsDeLaOp = certs.filter(c => m.ops!.some(o => o.op_nro_tango && Number(dig(o.op_nro_tango)) === Number(c.name.match(/^O_P_(\d+)_/i)![1])));
          const opsDeLaOp = ops.filter(c => m.ops!.some(o => o.op_nro_tango && Number(dig(o.op_nro_tango)) === Number(c.name.match(/^O_P_(\d+)\./i)![1])));
          const nombre = nombreParaArchivo(m.prov.nombre_en_cxp || m.prov.razon_social, m.prov.cuit, nombresFijos, m.prov.razon_social);
          const ext = path.extname(f.name) || ".pdf";
          let nuevo = `Comprobante de Pago - ${nombre} - FC Nro ${listaFC(nums.length ? nums : ["0"])}${parcial ? " (pago parcial)" : ""}${ext}`;
          for (let i = 2; nombresUsados.has(nuevo); i++) nuevo = nuevo.replace(/( \(\d+\))?(\.[^.]+)$/, ` (${i})$2`);
          nombresUsados.add(nuevo);

          // 1) Base de datos y copias locales primero: si el Drive falla, no queda nada a medias
          const rel = path.posix.join("facturas-pdf", "comprobantes", String(hoy.anio), mes.name, nombre);
          const rutas: string[] = [];
          const pComp = await guardarLocal(path.posix.join(rel, nuevo), buffer); rutas.push(pComp);
          const pCerts: string[] = [];
          for (const c of [...certsDeLaOp]) { const p = await guardarLocal(path.posix.join(rel, c.name), await b.descargar(c.id)); pCerts.push(p); }
          let pOp = "";
          for (const c of opsDeLaOp) pOp = await guardarLocal(path.posix.join(rel, c.name), await b.descargar(c.id));
          for (const o of m.ops) {
            const prev = String((await db.get(`SELECT comprobante_paths FROM ordenes_pago WHERE id=?`, [o.id]))?.comprobante_paths || "");
            await db.run(`UPDATE ordenes_pago SET comprobante_path=?, comprobante_paths=?, tango_pdf_path=COALESCE(NULLIF(?,''),tango_pdf_path), tango_ret_paths=COALESCE(NULLIF(?,''),tango_ret_paths) WHERE id=?`,
              [pComp, [prev, pComp].filter(Boolean).join(";"), pOp, pCerts.join(";"), o.id]);
            await db.run(`UPDATE facturas_recibidas SET comprobante_pago_path=? WHERE id IN (SELECT factura_id FROM ordenes_pago_items WHERE orden_pago_id=?)`, [pComp, o.id]);
            if (o.estado === "emitida") {            // la OP existía sin pagar: con el comprobante queda pagada
              await db.run(`UPDATE ordenes_pago SET estado='pagada' WHERE id=?`, [o.id]);
              await registrarPago(o.id);
            }
          }
          await guardarEstado("vinculado", parcial ? "Pago parcial" : "", { op_id: m.ops[0].id, proveedor_id: m.prov.id, nombre_nuevo: nuevo, facturas: listaFC(nums.length ? nums : ["0"]), archivo_local: pComp });
          for (const c of [...certsDeLaOp, ...opsDeLaOp]) usados.add(c.id);

          // 2) Aviso de pago en la bandeja de mails
          const raiz = await raizEmpresa();
          const adjuntos = [pComp, ...(conRet ? [pOp, ...pCerts].filter(Boolean) : [])].map(x => path.join(raiz, x));
          const aviso = htmlAvisoPago({ hora: Number(ahoraAR().hora.slice(0, 2)), facturas: nums.map(n => String(Number(dig(n).slice(-8)))), parcial, conRetencion: conRet });
          await encolarMail({ tipo: "aviso_pago", destinatario: m.prov.email, asunto: aviso.asunto, cuerpo_html: aviso.html, adjuntos, clave_unica: `aviso:op:${m.ops.map(o => o.id).join("-")}`, referencia_tipo: "orden_pago", referencia_id: m.ops[0].id, proveedor_id: m.prov.id, creado_por: opts.usuario });

          // 3) Drive: renombrar, y subcarpeta del proveedor solo si hay retención
          const item: ItemDetalle = { archivo: f.name, carpeta: mes.name, resultado: "cargada", renombrado: false, factura_id: undefined };
          if (!puedeEscribir) item.aviso = "Vinculado y con aviso preparado, pero no se renombró: la conexión con el Drive es de solo lectura.";
          else {
            try {
              const idNuevo = await b.renombrar(f.id, nuevo);
              if (conRet) {
                const nomCarpeta = nombre.toUpperCase();
                let carpeta: DriveItem | undefined = subcarpetas.find(s => norm(s.name) === norm(nomCarpeta));
                if (!carpeta) { carpeta = await b.crearCarpeta(mes.id, nomCarpeta); subcarpetas.push(carpeta); }
                for (const x of [{ id: idNuevo }, ...certsDeLaOp, ...opsDeLaOp]) await b.mover(x.id, mes.id, carpeta.id);
              }
              item.renombrado = true;
            } catch (e: any) { item.aviso = "Vinculado, pero no se pudo renombrar o mover en el Drive: " + String(e?.message || e).slice(0, 120); }
          }
          cont.cargadas++; detalle.push({ ...item, motivos: [`Vinculado con ${m.ops.map(o => o.numero).join(", ")}${conRet ? " (con retención: subcarpeta del proveedor)" : ""}`] });
        } catch (e: any) {
          if (e instanceof ClaudeNoDisponibleError) return await cerrar("error", `No se leyó ningún comprobante: ${e.message}`);
          cont.errores++; detalle.push({ archivo: f.name, carpeta: mes.name, resultado: "error", error: String(e?.message || e).slice(0, 300) });
        }
      }

      // OP y certificados que quedaron sin comprobante: se avisan en la Bandeja pasadas 24 horas (como hacía n8n)
      for (const f of [...ops, ...certs]) {
        if (usados.has(f.id)) continue;
        const edadH = f.createdTime || f.modifiedTime ? (Date.now() - new Date(String(f.createdTime || f.modifiedTime)).getTime()) / 3600000 : 0;
        if (edadH < 24 && b.tipo !== "local") continue;
        await db.run(
          `INSERT INTO comprobantes_pago_drive (drive_file_id, nombre_original, carpeta_mes, tipo, estado, motivo, corrida_id) VALUES (?,?,?,?,?,?,?)
           ON CONFLICT(drive_file_id) DO NOTHING`,
          [f.id, f.name, mes.name, /_G\d+/i.test(f.name) ? "certificado" : "op", "sin_vincular", "Sin comprobante bancario asociado", corridaId]);
      }
    }
    await actualizarCompletitudLotes();
    if (cont.archivos === 0) return await cerrar("ok", "No había comprobantes nuevos.");
    const partes = [`${cont.cargadas} comprobante${cont.cargadas === 1 ? "" : "s"} vinculado${cont.cargadas === 1 ? "" : "s"} con su OP`, `${cont.a_bandeja} sin vincular (quedan en la bandeja, sin renombrar)`];
    if (cont.errores) partes.push(`${cont.errores} con error`);
    return await cerrar(cont.errores ? "parcial" : "ok", partes.join(", ") + ".");
  } catch (e: any) {
    return await cerrar("error", "La corrida de comprobantes se cortó: " + String(e?.message || e).slice(0, 300));
  }
}

/** OP candidatas para un comprobante que quedó sin vincular (del mismo proveedor si se conoce, si no todas las abiertas) */
export async function opsCandidatas(comprobanteId: number): Promise<any[]> {
  const c = await db.get(`SELECT proveedor_id, monto, fecha FROM comprobantes_pago_drive WHERE id=?`, [comprobanteId]);
  if (!c) return [];
  const rows = await db.all(
    `SELECT op.id, op.numero, op.fecha, op.importe_neto, op.total_retenciones, op.estado, p.razon_social AS proveedor
     FROM ordenes_pago op JOIN proveedores p ON p.id=op.proveedor_id
     WHERE op.estado IN ('pagada','emitida') AND COALESCE(op.comprobante_path,'')='' AND COALESCE(op.comprobante_paths,'')=''
       AND op.id NOT IN (SELECT op_id FROM comprobantes_pago_drive WHERE estado='vinculado' AND op_id IS NOT NULL)
       AND (? IS NULL OR ?=0 OR op.proveedor_id=?)
       AND op.fecha >= date(COALESCE(NULLIF(?,''),date('now')), '-60 day')
     ORDER BY ABS(op.importe_neto - ?) ASC, op.fecha DESC LIMIT 15`,
    [c.proveedor_id, c.proveedor_id, c.proveedor_id, c.fecha, Number(c.monto) || 0]);
  return rows;
}

/**
 * Vinculación a mano de un comprobante que quedó en la Bandeja: una persona elige la OP.
 * Hace lo mismo que la corrida automática (adjunta, renombra, prepara el aviso) pero sin mover a la subcarpeta del proveedor
 * si hay retención solo cuando el archivo está en la carpeta del mes.
 */
export async function vincularManual(comprobanteId: number, opId: number, usuario: string): Promise<{ ok: boolean; error?: string; aviso?: string }> {
  const c = await db.get(`SELECT * FROM comprobantes_pago_drive WHERE id=?`, [comprobanteId]);
  if (!c || c.estado !== "sin_vincular") return { ok: false, error: "El comprobante ya no está sin vincular" };
  if (c.tipo !== "comprobante") return { ok: false, error: "Solo se vinculan comprobantes bancarios. Las OP y los certificados se asocian solos con su comprobante." };
  const op: any = await db.get(`SELECT op.*, p.razon_social, p.cuit, p.email, COALESCE(p.nombre_en_cxp,'') AS nombre_en_cxp FROM ordenes_pago op JOIN proveedores p ON p.id=op.proveedor_id WHERE op.id=?`, [opId]);
  if (!op) return { ok: false, error: "No existe esa orden de pago" };
  if (op.comprobante_path || op.comprobante_paths) return { ok: false, error: "Esa orden de pago ya tiene un comprobante adjunto" };
  const err = await checkPeriodoCerrado(String(op.fecha));
  if (err) return { ok: false, error: err };

  const b = await getBackend();
  const buffer = await b.descargar(c.drive_file_id);
  const info = await b.info(c.drive_file_id);
  let nombresFijos: Record<string, string> = {};
  try { nombresFijos = JSON.parse(await param("comprobantes_nombres_fijos", "{}")); } catch {}
  const nombre = nombreParaArchivo(op.nombre_en_cxp || op.razon_social, op.cuit, nombresFijos, op.razon_social);
  const facturas = await facturasDeOp(opId);
  const nums = facturas.map(x => x.numero);
  const parcial = facturas.some(x => Number(x.importe) > 0 && Number(x.importe) < Number(x.total) - 0.01);
  const ext = path.extname(String(c.nombre_original)) || ".pdf";
  const nuevo = `Comprobante de Pago - ${nombre} - FC Nro ${listaFC(nums.length ? nums : ["0"])}${parcial ? " (pago parcial)" : ""}${ext}`;
  const hoy = ahoraAR();
  const rel = path.posix.join("facturas-pdf", "comprobantes", String(hoy.anio), String(c.carpeta_mes || "MANUAL"), nombre);
  const pComp = await guardarLocal(path.posix.join(rel, nuevo), buffer);
  await db.run(`UPDATE ordenes_pago SET comprobante_path=?, comprobante_paths=? WHERE id=?`, [pComp, pComp, opId]);
  await db.run(`UPDATE facturas_recibidas SET comprobante_pago_path=? WHERE id IN (SELECT factura_id FROM ordenes_pago_items WHERE orden_pago_id=?)`, [pComp, opId]);
  if (op.estado === "emitida") { await db.run(`UPDATE ordenes_pago SET estado='pagada' WHERE id=?`, [opId]); await registrarPago(opId); }
  await db.run(`UPDATE comprobantes_pago_drive SET estado='vinculado', op_id=?, proveedor_id=?, nombre_nuevo=?, facturas=?, motivo='Vinculado a mano', resuelto_por=?, archivo_local=?, procesado_en=datetime('now','localtime') WHERE id=?`,
    [opId, op.proveedor_id, nuevo, listaFC(nums.length ? nums : ["0"]), usuario, pComp, comprobanteId]);

  const conRet = Number(op.total_retenciones) > 0;
  const aviso = htmlAvisoPago({ hora: Number(hoy.hora.slice(0, 2)), facturas: nums.map(n => String(Number(dig(n).slice(-8)))), parcial, conRetencion: conRet });
  const raiz = await raizEmpresa();
  const adj = [path.join(raiz, pComp)];
  if (conRet) for (const rp of [op.tango_pdf_path, ...String(op.tango_ret_paths || "").split(";")].filter(Boolean)) adj.push(path.join(raiz, rp));
  await encolarMail({ tipo: "aviso_pago", destinatario: op.email, asunto: aviso.asunto, cuerpo_html: aviso.html, adjuntos: adj, clave_unica: `aviso:op:${opId}`, referencia_tipo: "orden_pago", referencia_id: opId, proveedor_id: op.proveedor_id, creado_por: usuario });

  let avisoDrive = "";
  if (b.tipo === "local" || (await tokenPermiteEscribir())) {
    try { await b.renombrar(c.drive_file_id, nuevo); } catch (e: any) { avisoDrive = "Quedó vinculado, pero no se pudo renombrar en el Drive: " + String(e?.message || e).slice(0, 120); }
  } else avisoDrive = "Quedó vinculado, pero no se renombró: la conexión con el Drive es de solo lectura.";
  void info;
  await actualizarCompletitudLotes();
  return { ok: true, aviso: avisoDrive || undefined };
}


/** Lotes ejecutados que todavía esperan comprobantes (la búsqueda sigue activa para ellos) */
export async function lotesEsperandoComprobantes(): Promise<number[]> {
  const r = await db.all(`SELECT id FROM lotes_pago WHERE estado='ejecutado' AND ejecutado_en IS NOT NULL AND comprobantes_completos_en IS NULL`);
  return r.map((x: any) => Number(x.id));
}

export interface EstadoComprobantesLote {
  total: number; con: number; faltan: number; completos: boolean;
  ops: { op_id: number; numero: string; proveedor: string; neto: number; comprobante: string }[];
}

/** Cuántos comprobantes tiene y cuántos le faltan a un lote ejecutado (una OP por proveedor) */
export async function estadoComprobantesLote(loteId: number): Promise<EstadoComprobantesLote> {
  const ops: any[] = await db.all(
    `SELECT DISTINCT op.id AS op_id, op.numero, COALESCE(p.razon_social, op.nombre_en_banco, '') AS proveedor, op.importe_neto AS neto,
            COALESCE(NULLIF(op.comprobante_path,''), NULLIF(op.comprobante_paths,''), '') AS comprobante
     FROM lotes_pago_items i JOIN ordenes_pago op ON op.id = i.op_id LEFT JOIN proveedores p ON p.id = op.proveedor_id
     WHERE i.lote_id = ? AND i.op_id IS NOT NULL ORDER BY proveedor`, [loteId]);
  const con = ops.filter(o => o.comprobante).length;
  return { total: ops.length, con, faltan: ops.length - con, completos: ops.length > 0 && con === ops.length,
    ops: ops.map(o => ({ op_id: Number(o.op_id), numero: String(o.numero), proveedor: String(o.proveedor), neto: Number(o.neto), comprobante: String(o.comprobante).split(";")[0] })) };
}

/** Marca "comprobantes completos" a los lotes que ya tienen el de cada OP, y deja de buscarlos */
export async function actualizarCompletitudLotes(): Promise<void> {
  for (const id of await lotesEsperandoComprobantes()) {
    const e = await estadoComprobantesLote(id);
    if (e.completos) await db.run(`UPDATE lotes_pago SET comprobantes_completos_en=datetime('now','localtime') WHERE id=?`, [id]);
  }
}
