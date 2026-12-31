// Prueba de la carpeta madre del Drive con una carpeta LOCAL de prueba (no toca el Drive real). Usar siempre con una COPIA de la base:
//   CONTAFLOW_DB=datos/test-madre.db node scripts/etapa11/test-carpeta-madre.mjs
// Arma una madre con "00. Año 2026" y "00. Año 2027" y comprueba: enero procesa los dos años, febrero solo 2027, sin la carpeta 2027 sigue con 2026 y avisa,
// reconocimiento de subcarpetas (con mayúsculas/tildes distintas), corrección manual, duplicados entre carpetas y solo lo nuevo.
import fs from "fs";
import path from "path";
import { db, lib } from "../etapa10/comun.mjs";
if (!String(process.env.CONTAFLOW_DB || "").includes("test-")) { console.log("Usar CONTAFLOW_DB con una copia de prueba."); process.exit(1); }
const { setParam } = lib("automatizaciones");
const madreLib = lib("drive-madre");
const sync = lib("drive-sync"), docs = lib("drive-documentos"), pagos = lib("comprobantes-pago");
const ROOT = path.resolve("datos/test-madre-drive"), MADRE = path.join(ROOT, "MADRE IT CLICK PRUEBA");
const desde = Date.now();
let fallas = 0;
const ok = (cond, msg) => { console.log((cond ? "  PASS " : "  FALLA ") + msg); if (!cond) fallas++; };
const mk = (...p) => { fs.mkdirSync(path.join(MADRE, ...p), { recursive: true }); return path.join(MADRE, ...p); };
const pdf = (dir, nombre, texto = nombre) => { const f = path.join(dir, nombre); fs.writeFileSync(f, "%PDF-1.4 prueba " + texto + " " + Math.random()); return f; };
const factura = (dir, nombre, pv, num, fecha) => {
  const f = pdf(dir, nombre, `${pv}-${num}`);
  fs.writeFileSync(f + ".extraccion.json", JSON.stringify({ clase: "factura", letra: "C", punto_venta: pv, numero: num, fecha_emision: fecha, fecha_vencimiento: fecha, cuit_emisor: "23324965424", razon_social_emisor: "AISEN LEILA MELISA",
    cuit_receptor: "30714759724", razon_social_receptor: "IT CLICK VIDEO", neto_gravado: 1000, iva_21: 210, total: 1210, moneda: "ARS", tipo_cambio: 1, cae: "1", concepto: "prueba", confianza: 0.99 }));
  return f;
};
const estructura = (anio, nombres = {}) => {
  const base = `00. Año ${anio}`;
  return {
    facturas: mk(base, nombres.facturas ?? `01. Facturas de Proveedores - ${anio}`, "AISEN"),
    pagos: mk(base, nombres.pagos ?? `02. Pago de Proveedores - ${anio}`, "DICIEMBRE"),
    ventas: mk(base, nombres.ventas ?? "03. Facturación y Ventas", "Municipalidad"),
    impuestos: mk(base, nombres.impuestos ?? "04. Impuestos y Contabilidad", "IVA"),
    legal: mk(base, nombres.legal ?? "05. Legal y Societario"),
  };
};
const cuenta = async () => (await db.get("SELECT COUNT(*) n FROM facturas_recibidas WHERE origen='drive' AND punto_venta='07777'")).n;
const fecha = async f => { await setParam("drive_fecha_prueba", f); };
const carpetasProc = r => [...new Set((r.detalle || []).map(d => d.carpeta.split("/")[0]))].join(",");

fs.rmSync(ROOT, { recursive: true, force: true });
await db.run("DELETE FROM facturas_recibidas WHERE origen='drive' AND punto_venta='07777'");
await db.run("DELETE FROM drive_archivos_vistos WHERE nombre LIKE '%TEST-%'");
await db.run("DELETE FROM drive_documentos");
await db.run("UPDATE facturas_emitidas SET drive_file_id='', drive_url='', drive_carpeta='' WHERE drive_file_id LIKE '%test-madre%'");
await setParam("drive_modo_prueba_ruta", ROOT);
await setParam("drive_madre_id", MADRE); await setParam("drive_madre_nombre", "MADRE IT CLICK PRUEBA"); await setParam("drive_madre_ajustes", "{}");
await setParam("drive_raiz_proveedores_id", ""); await setParam("drive_raiz_comprobantes_id", "");

// 2026 con la estructura de siempre; 2027 con nombres escritos distinto (mayúsculas, sin tildes) y una carpeta que no se reconoce
const e26 = estructura(2026), e27 = estructura(2027, { facturas: "01. FACTURAS DE PROVEEDORES - 2027", ventas: "03. Facturacion y ventas", impuestos: "04. Tributos y balances" });
mk("00. Año 2027", "99. Varios");
factura(e26.facturas + "/../AISEN", "TEST-dic26.pdf", "07777", "00000001", "2026-12-10");
factura(e27.facturas + "/../AISEN", "TEST-ene27.pdf", "07777", "00000002", "2027-01-05");
// ventas / impuestos / legal
pdf(e26.ventas, "FC 00001-00000156.pdf"); pdf(e26.ventas, "FC A 00001-00000156.pdf"); pdf(e26.ventas, "FC 00001-00009999.pdf");
pdf(e26.impuestos, "IVA 11-2026.pdf"); pdf(e26.legal, "Estatuto IT Click.pdf");

console.log("\n1) Enero (15/01/2027): procesa 2027 y 2026");
await fecha("2027-01-15");
let est = await madreLib.detectarEstructura(undefined, { guardar: true });
ok(est.aniosBuscados.join() === "2027,2026" && est.anios.length === 2, `busca ${est.aniosBuscados} y encuentra ${est.anios.map(a => a.anio)}`);
const a27 = est.anios.find(a => a.anio === 2027);
ok(a27.subcarpetas.facturas?.nombre === "01. FACTURAS DE PROVEEDORES - 2027" && a27.subcarpetas.ventas?.nombre === "03. Facturacion y ventas", "reconoce 'FACTURAS DE PROVEEDORES' en mayúsculas y 'Facturacion y ventas' sin tilde");
ok(!a27.subcarpetas.impuestos && a27.noReconocidas.map(n => n.nombre).sort().join("|") === "04. Tributos y balances|99. Varios", "'Tributos y balances' y 'Varios' quedan como no reconocidas");
let r = await sync.correrFacturasDrive({ disparo: "prueba", usuario: "test", forzar: true });
ok(r.cargadas === 2, `facturas: ${r.resumen}`);
ok(carpetasProc(r).split(",").sort().join() === "2026,2027", "se leyeron las dos carpetas: " + carpetasProc(r));
ok((await cuenta()) === 2, "2 facturas cargadas en la base");

console.log("\n2) Solo lo nuevo: misma corrida otra vez");
r = await sync.correrFacturasDrive({ disparo: "prueba", usuario: "test", forzar: true });
ok(r.archivos === 0 && /No había archivos nuevos/.test(r.resumen), r.resumen);

console.log("\n3) Febrero (10/02/2027): solo 2027");
factura(e26.facturas + "/../AISEN", "TEST-nuevo26.pdf", "07777", "00000003", "2026-12-20");
factura(e27.facturas + "/../AISEN", "TEST-feb27.pdf", "07777", "00000004", "2027-02-03");
await fecha("2027-02-10");
est = await madreLib.detectarEstructura();
ok(est.aniosBuscados.join() === "2027" && est.anios.length === 1, `busca solo ${est.aniosBuscados}`);
r = await sync.correrFacturasDrive({ disparo: "prueba", usuario: "test", forzar: true });
ok(r.cargadas === 1 && (await cuenta()) === 3, `procesó solo la de 2027: ${r.resumen}`);
ok(fs.existsSync(path.join(e26.facturas, "../AISEN", "TEST-nuevo26.pdf")), "la factura nueva de 2026 queda sin tocar (sin el prefijo CXP)");

console.log("\n4) Duplicado: la misma factura subida en dos carpetas");
const dup = factura(e27.facturas + "/../AISEN", "TEST-dup.pdf", "07777", "00000004", "2027-02-03");
r = await sync.correrFacturasDrive({ disparo: "prueba", usuario: "test", forzar: true });
ok(r.duplicados === 1 && (await cuenta()) === 3, `no se carga dos veces: ${r.resumen}`);

console.log("\n5) Sin la carpeta 2027 (02/01/2027): sigue con 2026 y avisa");
fs.renameSync(path.join(MADRE, "00. Año 2027"), path.join(MADRE, "x-oculta"));
await fecha("2027-01-02");
est = await madreLib.detectarEstructura(undefined, { guardar: true });
ok(est.anioFaltante === 2027 && est.anios.map(a => a.anio).join() === "2026", `aviso: «${est.avisos[0]}»; procesa ${est.anios.map(a => a.anio)}`);
ok((await setParam("x", "x"), true) && (await db.get("SELECT valor FROM parametros WHERE clave='drive_aviso_anio'")).valor === "No se encontró la carpeta 2027 en el Drive", "el aviso del dashboard quedó guardado");
factura(e26.facturas + "/../AISEN", "TEST-dic26b.pdf", "07777", "00000005", "2026-12-28");
r = await sync.correrFacturasDrive({ disparo: "prueba", usuario: "test", forzar: true });
ok(r.cargadas === 2 && !/error/i.test(r.resumen), `no da error y sigue con 2026 (la nueva de dic. 2026 que quedó de febrero y la de hoy): ${r.resumen}`);
await fecha("2027-03-01");
est = await madreLib.detectarEstructura(undefined, { guardar: true });
ok(est.anioFaltante === 2027 && est.anios.map(a => a.anio).join() === "2026", "en marzo, sin la carpeta 2027, también sigue con 2026 y avisa");
fs.renameSync(path.join(MADRE, "x-oculta"), path.join(MADRE, "00. Año 2027"));
est = await madreLib.detectarEstructura(undefined, { guardar: true });
ok(est.anioFaltante === null && (await db.get("SELECT valor FROM parametros WHERE clave='drive_aviso_anio'")).valor === "", "al aparecer la carpeta 2027 el aviso se borra");

console.log("\n6) Corrección a mano de una subcarpeta con nombre cambiado");
const tributos = (await madreLib.detectarEstructura()).anios[0].noReconocidas.find(n => /Tributos/.test(n.nombre));
await madreLib.guardarAjuste(2027, "impuestos", tributos.id);
est = await madreLib.detectarEstructura();
ok(est.anios[0].subcarpetas.impuestos?.origen === "manual" && est.anios[0].subcarpetas.impuestos.nombre === "04. Tributos y balances", "«Tributos y balances» asignada a mano como Impuestos (2027)");
ok(JSON.parse(await (async () => (await db.get("SELECT valor FROM parametros WHERE clave='drive_madre_ajustes'")).valor)())["2027"].impuestos === tributos.id, "la corrección se guarda por año");
await madreLib.guardarAjuste(2027, "impuestos", null);

console.log("\n7) Ventas, impuestos y legal (documentos para la Bandeja)");
await fecha("2027-01-15");
pdf(mk("00. Año 2027", "03. Facturacion y ventas", "Cliente"), "FC 00001-00000002 Havas.pdf"); pdf(mk("00. Año 2027", "03. Facturacion y ventas", "Cliente"), "NC 00001-00000012.pdf");
r = await docs.correrDocumentosDrive({ disparo: "prueba", usuario: "test", forzar: true });
const v = await db.all("SELECT nombre, estado, motivo FROM drive_documentos ORDER BY id");
v.forEach(x => console.log("     ·", x.nombre, "→", x.estado, "|", x.motivo));
ok(v.find(x => x.nombre === "FC A 00001-00000156.pdf")?.estado === "vinculado", "hay una Factura A y una Factura B con el número 00001-00000156: «FC A …» se vincula a la A (desempata por la letra)");
ok(v.find(x => x.nombre === "FC 00001-00000156.pdf")?.estado === "pendiente" && /coincide con 2/.test(v.find(x => x.nombre === "FC 00001-00000156.pdf").motivo), "sin la letra queda ambigua: va a la Bandeja para elegir");
ok(v.find(x => x.nombre.startsWith("FC 00001-00009999"))?.estado === "pendiente" && /no se crea/.test(v.find(x => x.nombre.startsWith("FC 00001-00009999")).motivo), "factura inexistente → Bandeja, no se crea");
ok(v.find(x => x.nombre.startsWith("FC 00001-00000002"))?.estado === "vinculado", "PDF 2027 (carpeta «Facturacion y ventas» sin tilde) vinculado");
ok(v.find(x => x.nombre === "IVA 11-2026.pdf")?.estado === "pendiente" && /IVA 2026-11/.test(v.find(x => x.nombre === "IVA 11-2026.pdf").motivo), "impuesto IVA 2026-11 propuesto para confirmar");
ok(v.find(x => x.nombre === "Estatuto IT Click.pdf")?.estado === "pendiente" && /Estatuto/.test(v.find(x => x.nombre === "Estatuto IT Click.pdf").motivo), "legal propuesto para el Legajo");
ok((await db.get("SELECT COUNT(*) n FROM facturas_emitidas WHERE drive_file_id<>''")).n >= 2, "las facturas emitidas guardan el id del archivo del Drive");
const nFE = (await db.get("SELECT COUNT(*) n FROM facturas_emitidas")).n;
r = await docs.correrDocumentosDrive({ disparo: "prueba", usuario: "test", forzar: true });
ok(r.archivos === 0, "segunda corrida: solo lo nuevo (" + r.resumen + ")");
// confirmación
const iva = await db.get("SELECT id FROM drive_documentos WHERE nombre='IVA 11-2026.pdf'");
const cands = await docs.candidatosDe(iva.id);
ok(cands.some(c => c.tipo === "ddjj"), "candidatos de la DDJJ: " + cands.map(c => c.descripcion).join(" / "));
const c1 = await docs.confirmarDocumento(iva.id, { destino_tipo: cands[0].tipo, destino_id: cands[0].id, usuario: "test" });
ok(c1.ok && (await db.get("SELECT estado FROM drive_documentos WHERE id=?", [iva.id])).estado === "vinculado", "confirmado IVA: " + c1.mensaje);
const leg = await db.get("SELECT id FROM drive_documentos WHERE nombre='Estatuto IT Click.pdf'");
const nLeg = (await db.get("SELECT COUNT(*) n FROM empresa_documentos")).n;
const c2 = await docs.confirmarDocumento(leg.id, { tipo: "Estatuto", fecha: "2026-06-01", usuario: "test" });
ok(c2.ok && (await db.get("SELECT COUNT(*) n FROM empresa_documentos")).n === nLeg + 1, "confirmado legal → Legajo de la empresa");
const noExiste = await db.get("SELECT id FROM drive_documentos WHERE nombre LIKE 'FC 00001-00009999%'");
await docs.descartarDocumento(noExiste.id, "test", "prueba");
ok((await db.get("SELECT estado FROM drive_documentos WHERE id=?", [noExiste.id])).estado === "descartado", "descartar funciona");
ok((await db.get("SELECT COUNT(*) n FROM facturas_emitidas")).n === nFE, "no se creó ninguna factura emitida");

console.log("\n8) Comprobantes de pago: carpetas por año");
await fecha("2027-01-15");
est = await madreLib.detectarEstructura();
ok(madreLib.subcarpetasDe(est, "pagos").map(x => x.anio).join() === "2027,2026", "en enero busca en 'Pago de Proveedores' de 2027 y de 2026");
r = await pagos.correrComprobantesDrive({ disparo: "prueba", usuario: "test", forzar: true, loteId: 147 });
ok(!/Falta elegir|No se encontr/.test(r.resumen), "la corrida de comprobantes arranca con la estructura nueva: " + r.resumen);
await fecha("2027-02-10");
est = await madreLib.detectarEstructura();
ok(madreLib.subcarpetasDe(est, "pagos").map(x => x.anio).join() === "2027", "desde febrero solo 2027");

console.log("\n9) Migración: propuesta de la carpeta madre desde las carpetas viejas");
await setParam("drive_madre_id", ""); await setParam("drive_madre_nombre", "");
await setParam("drive_raiz_proveedores_id", e26.facturas); await setParam("drive_raiz_proveedores_nombre", "01. Facturas de Proveedores - 2026");
est = await madreLib.detectarEstructura();
ok(est.modo === "carpetas-viejas", "sin madre confirmada se siguen usando las carpetas viejas");
const prop = await madreLib.proponerMadre();
ok(prop && prop.id === MADRE, "propone como madre: " + prop?.nombre);
r = await sync.correrFacturasDrive({ disparo: "prueba", usuario: "test", forzar: true });
ok(r.ok, "con las carpetas viejas la corrida sigue funcionando: " + r.resumen);

// limpieza de lo de prueba
await setParam("drive_modo_prueba_ruta", ""); await setParam("drive_fecha_prueba", "");
fs.rmSync(ROOT, { recursive: true, force: true });
const borrar = (dir) => { if (!fs.existsSync(dir)) return; for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n); const st = fs.statSync(p); if (st.isDirectory()) { borrar(p); try { fs.rmdirSync(p); } catch {} } else if (st.mtimeMs >= desde - 1000) fs.unlinkSync(p); } };
["facturas-pdf/drive", "datos/impuestos-drive", "datos/legajo-empresa"].forEach(borrar);
console.log(fallas ? `\n${fallas} FALLAS` : "\nTODO OK");
process.exit(fallas ? 1 : 0);
