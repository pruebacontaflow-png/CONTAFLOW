/**
 * Mails que ContaFlow arma solo (los manda n8n desde la bandeja "Mails a enviar"):
 *  - Retenciones quincenales para Sole (días 1 y 16)
 *  - Solicitud mensual de factura (honorarios y alquiler) a partir del día 25
 *  - Reclamo de la factura de honorarios del mes anterior (días 3 y 8)
 * Cada uno corre solo si su interruptor está prendido y no duplica nada: cada mail tiene una clave única.
 */
import fs from "fs";
import path from "path";
import db from "@/lib/db";
import { ahoraAR, estaActiva, param, setParam, type ClaveAuto } from "@/lib/automatizaciones";
import { encolarMail, esc, linea, salto, firmaDiv, firmaP } from "@/lib/mails";
import { excelRetenciones } from "@/lib/retenciones-excel";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const ymd = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const sigMes = (a: number, m: number) => (m === 12 ? { a: a + 1, m: 1 } : { a, m: m + 1 });
const antMes = (a: number, m: number) => (m === 1 ? { a: a - 1, m: 12 } : { a, m: m - 1 });

async function linkCarpeta(p: any, anio: number): Promise<string> {
  if (p.drive_carpeta && /^https?:/.test(String(p.drive_carpeta))) return String(p.drive_carpeta);
  const r = await db.get(`SELECT link FROM proveedor_drive_carpetas WHERE proveedor_id=? ORDER BY anio DESC LIMIT 1`, [p.id]);
  return r?.link ? String(r.link) : "";
}

/** Quincena ya cerrada que corresponde informar hoy (igual que el flujo de n8n: el 1 la 2da del mes anterior, el 16 la 1ra del mes) */
export function quincenaAInformar(h: { anio: number; mes: number; dia: number }) {
  if (h.dia >= 16) return { q: 1 as const, nombre: "1ra Quincena", anio: h.anio, mes: h.mes, desde: ymd(h.anio, h.mes, 1), hasta: ymd(h.anio, h.mes, 15) };
  const a = antMes(h.anio, h.mes);
  const ultimo = new Date(Date.UTC(a.a, a.m, 0)).getUTCDate();
  return { q: 2 as const, nombre: "2da Quincena", anio: a.a, mes: a.m, desde: ymd(a.a, a.m, 16), hasta: ymd(a.a, a.m, ultimo) };
}

async function retencionesSole(usuario: string): Promise<string> {
  const h = ahoraAR();
  const qz = quincenaAInformar(h);
  const clave = `retenciones:${qz.anio}-${String(qz.mes).padStart(2, "0")}-Q${qz.q}`;
  if (await db.get(`SELECT id FROM mails_a_enviar WHERE clave_unica=?`, [clave])) return "";
  const { buffer, filas, sufijo } = await excelRetenciones({ anio: qz.anio, mes: qz.mes, quincena: qz.q, desde: qz.desde, hasta: qz.hasta });
  if (!filas.length) return `Retenciones a Sole (${qz.nombre} de ${MESES[qz.mes - 1]}): no hubo retenciones, no se arma mail.`;

  const base = await param("retenciones_sole_carpeta", "");
  const carpeta = path.join(base || path.join(process.cwd(), "datos", "retenciones"), `${qz.nombre} ${MESES[qz.mes - 1]} ${qz.anio}`);
  fs.mkdirSync(carpeta, { recursive: true });
  const adjuntos: string[] = [];
  const excel = path.join(carpeta, `Retenciones ${sufijo}.xlsx`);
  fs.writeFileSync(excel, buffer); adjuntos.push(excel);

  // Por cada pago con retención: comprobante de pago, orden de pago y certificado (los que existan)
  const ops = Array.from(new Set(filas.map(f => Number(f.op_id))));
  const faltan: string[] = [];
  for (const opId of ops) {
    const op: any = await db.get(`SELECT numero, comprobante_path, comprobante_paths, tango_pdf_path, tango_ret_paths FROM ordenes_pago WHERE id=?`, [opId]);
    const rutas = [op.comprobante_path, ...String(op.comprobante_paths || "").split(";"), op.tango_pdf_path, ...String(op.tango_ret_paths || "").split(";")].map((x: string) => String(x || "").trim()).filter(Boolean);
    const unicas = Array.from(new Set(rutas));
    let ok = 0;
    for (const rel of unicas) {
      const abs = path.isAbsolute(rel) ? rel : path.join(process.cwd(), rel);
      if (!fs.existsSync(abs)) continue;
      const dest = path.join(carpeta, path.basename(abs));
      if (!fs.existsSync(dest)) fs.copyFileSync(abs, dest);
      adjuntos.push(dest); ok++;
    }
    if (!ok) faltan.push(String(op.numero));
  }
  const q = qz.nombre.toLowerCase(), mes = MESES[qz.mes - 1].toLowerCase();
  const nota = faltan.length ? `<p><i>Ojo: no se encontraron los PDF de ${esc(faltan.join(", "))}.</i></p>` : "";
  const html = `<p>Hola Solcito, buen día.</p><p>Te adjunto los comprobantes de pago, órdenes de pago y certificados de retención de la ${q} de ${mes}.</p>${nota}<p>Cualquier duda o inquietud, a disposición</p><p>Saludos,</p>${firmaP()}`;
  const dest = await param("mail_sole_destinatario", "");
  const r = await encolarMail({
    tipo: "retenciones_sole", destinatario: dest, cc: await param("mail_sole_cc", ""), asunto: `Retenciones - ${qz.nombre} ${MESES[qz.mes - 1]} ${qz.anio}`,
    cuerpo_html: html, adjuntos: Array.from(new Set(adjuntos)), clave_unica: clave, referencia_tipo: "quincena_retenciones", creado_por: usuario, permitirSinDestinatario: true,
  });
  return r.creado ? `Retenciones a Sole (${qz.nombre} de ${MESES[qz.mes - 1]}): mail armado con ${adjuntos.length} adjuntos.` : "";
}

async function solicitudFactura(usuario: string): Promise<string> {
  const h = ahoraAR();
  if (h.dia < 25) return "";
  const instr = await param("mail_instructivo_ruta", "");
  const adj = instr && fs.existsSync(instr) ? [instr] : [];
  const provs: any[] = await db.all(`SELECT id, razon_social, email, drive_carpeta, solicitud_factura, solicitud_hasta FROM proveedores WHERE activo=1 AND COALESCE(solicitud_factura,'')<>'' ORDER BY razon_social`);
  const sig = sigMes(h.anio, h.mes);
  const mesHoy = `${h.anio}-${String(h.mes).padStart(2, "0")}`;
  let n = 0;
  for (const p of provs) {
    if (p.solicitud_hasta && String(p.solicitud_hasta) < mesHoy) continue;               // ya no se le pide (ej.: Sheila desde diciembre 2026)
    const alq = p.solicitud_factura === "alquiler";
    const mes = alq ? MESES[sig.m - 1] : MESES[h.mes - 1];
    const periodo = alq ? `${sig.a}-${String(sig.m).padStart(2, "0")}` : mesHoy;
    const link = await linkCarpeta(p, h.anio);
    const que = alq ? `al alquiler del estudio del mes de ${mes}` : `a los honorarios del mes de ${mes}`;
    const html = [
      linea("Buenos días,"), salto(),
      linea(`Favor de enviar la factura correspondiente ${esc(que)}.`), salto(),
      linea("Adjunto el instructivo con los pasos para subir la factura directamente a tu carpeta personal en Drive."), salto(),
      ...(link ? [linea(`Tu carpeta: <a href="${esc(link)}">${esc(link)}</a>`), salto()] : []),
      linea("Quedo atenta a cualquier consulta."), salto(), linea("Saludos,"), salto(), firmaDiv(),
    ].join("");
    const r = await encolarMail({
      tipo: "solicitud_factura", destinatario: p.email, asunto: alq ? `Solicitud de Factura - ${mes}` : `Solicitud de Factura - Honorarios ${mes}`,
      cuerpo_html: html, adjuntos: adj, clave_unica: `solicitud:${p.id}:${periodo}`, referencia_tipo: "proveedor", referencia_id: p.id, proveedor_id: p.id, creado_por: usuario,
    });
    if (r.creado) n++;
  }
  return n ? `Solicitud de factura: ${n} mails armados.` : "";
}

async function reclamos(usuario: string): Promise<string> {
  const h = ahoraAR();
  if (h.dia < 3 || h.dia > 10) return "";               // rondas de los días 3 y 8; hasta el 10 por si la PC estaba apagada
  const ant = antMes(h.anio, h.mes);
  const mes = MESES[ant.m - 1];
  const desde = ymd(ant.a, ant.m, 1);
  const periodo = `${ant.a}-${String(ant.m).padStart(2, "0")}`;
  const ronda = h.dia >= 8 ? 8 : 3;                    // si la PC estuvo apagada esos días, se arma al abrir ContaFlow
  const provs: any[] = await db.all(`SELECT id, razon_social, email, drive_carpeta, solicitud_hasta FROM proveedores WHERE activo=1 AND solicitud_factura='honorarios' ORDER BY razon_social`);
  let n = 0;
  for (const p of provs) {
    if (p.solicitud_hasta && String(p.solicitud_hasta) < periodo) continue;
    const recibida = await db.get(`SELECT id FROM facturas_recibidas WHERE proveedor_id=? AND estado<>'rechazada' AND fecha_emision>=? AND tipo_comprobante NOT LIKE 'Nota de Cr%' LIMIT 1`, [p.id, desde]);
    if (recibida) continue;
    const link = await linkCarpeta(p, ant.a);
    const html = [
      linea("Buenos días,"), salto(),
      linea(`Te recuerdo que todavía no recibimos la factura correspondiente a los honorarios del mes de ${esc(mes)}.`), salto(),
      ...(link ? [linea(`Te dejo nuevamente el link a tu carpeta personal en Drive para que puedas subirla: <a href="${esc(link)}">${esc(link)}</a>`), salto()] : []),
      linea("Quedo atenta a cualquier consulta."), salto(), linea("Saludos,"), salto(), firmaDiv(),
    ].join("");
    const r = await encolarMail({
      tipo: "reclamo", destinatario: p.email, asunto: `Recordatorio - Factura Honorarios ${mes}`, cuerpo_html: html,
      clave_unica: `reclamo:${p.id}:${periodo}:${ronda}`, referencia_tipo: "proveedor", referencia_id: p.id, proveedor_id: p.id, creado_por: usuario,
    });
    if (r.creado) n++;
  }
  return n ? `Reclamo de factura de honorarios (${mes}): ${n} mails armados.` : "";
}

/** Arma los mails que toquen hoy según los interruptores. Se puede correr todos los días sin duplicar nada. */
export async function generarMailsProgramados(usuario: string): Promise<string[]> {
  const out: string[] = [];
  const tareas: [ClaveAuto, (u: string) => Promise<string>][] = [
    ["mail_retenciones_sole", retencionesSole], ["mail_solicitud_factura", solicitudFactura], ["mail_reclamos", reclamos],
  ];
  let corrio = false;
  for (const [clave, fn] of tareas) {
    if (!(await estaActiva(clave))) continue;
    corrio = true;
    try { const m = await fn(usuario); if (m) out.push(m); } catch (e: any) { out.push(`Error en ${clave}: ${String(e?.message || e).slice(0, 200)}`); }
  }
  if (corrio) await setParam("automatico_mails_fecha", ahoraAR().fecha);
  return out;
}

/** ¿Hay mails programados prendidos que hoy todavía no se armaron? (para la recuperación al abrir ContaFlow) */
export async function mailsPendientesDeArmar(): Promise<boolean> {
  const alguno = await db.get(`SELECT 1 AS x FROM automatizaciones WHERE activa=1 AND clave IN ('mail_retenciones_sole','mail_solicitud_factura','mail_reclamos')`);
  if (!alguno) return false;
  return (await param("automatico_mails_fecha", "")) < ahoraAR().fecha;
}
