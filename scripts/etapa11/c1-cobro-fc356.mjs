// Cierre etapa 11, punto 1: cobro de la FC 00001-00000356 (MDA CONSULTORA S.A.) según el paquete actualizado.
// Cheque Macro N° 261223665 por $ 7.617.343,40 (en cartera) + retención de Ganancias certificado N° 10545 por $ 126.656,60 (cuenta 11408).
// Simula por defecto; con --aplicar escribe en la base (hacer backup antes). Todo con asiento (en borrador, como el resto de los cobros del paquete) y reversible.
import { APLICAR, db, lib, hoja, iso, txt, norm, redondear, pesos, copiarPdf } from "../etapa10/comun.mjs";
const { registrarRecibo } = lib("cobros");
const USUARIO = "etapa11_cierre";
const L = (...a) => console.log(...a);

// ── 1. Datos del paquete actualizado ───────────────────────────────────────
const fe = hoja("04_Facturas_Emitidas_2024-2026.xlsx", "Facturas emitidas").find(r => Number(r.PV) === 1 && Number(r.Nro) === 356 && /MDA/i.test(txt(r.Cliente)));
const cb = hoja("09_Retenciones_en_Cobros.xlsx", "Cobros 2026 Banco vs FC").find(r => txt(r["FC IT Click"]) === "356");
if (!fe || !cb) throw new Error("No encuentro la FC 356 en 04 o en 09 del paquete");
const total = redondear(fe.Total), cheque = redondear(cb["Ingreso Banco"]), ganancias = redondear(cb["Ret. Ganancias (certificado)"]);
const fecha = iso(cb["Fecha cobro"]), cuit = txt(fe.CUIT_cliente).replace(/\D/g, "");
if (txt(fe.Estado) !== "Cobrado" || iso(fe.F_Cobro) !== fecha) throw new Error("La FC 356 no figura cobrada el " + fecha + " en el paquete");
if (Math.abs(total - cheque - ganancias) > 0.01) throw new Error("La planilla no cierra: " + [total, cheque, ganancias]);
const obs = txt(fe.Obs_cobro), op = /OP (\d+)/.exec(obs)?.[1], numRet = /N° (\d+)/.exec(obs)?.[1], numCheque = /N° (\d+)/.exec(txt(cb["Observación"]))?.[1];
L("Paquete:", { fecha, total, cheque, ganancias, cuit, op, retencionN: numRet, chequeN: numCheque });
if (!op || !numRet || !numCheque) throw new Error("Falta OP / N° de retención / N° de cheque en el paquete");

// ── 2. Cliente MDA: CUIT y duplicados ──────────────────────────────────────
const cli = await db.all("select id, razon_social, cuit from clientes where replace(cuit,'-','')=? or upper(razon_social) like '%MDA CONSULTORA%'", [cuit]);
L("Clientes MDA en ContaFlow:", JSON.stringify(cli));
if (!cli.length) throw new Error("No hay cliente MDA");
const principal = cli.find(c => c.cuit?.replace(/\D/g, "") === cuit) ?? cli[0];
const cuitFmt = `${cuit.slice(0, 2)}-${cuit.slice(2, 10)}-${cuit.slice(10)}`;
if (!principal.cuit?.trim() && APLICAR) await db.run("update clientes set cuit=? where id=?", [cuitFmt, principal.id]);
if (!principal.cuit?.trim()) L("  → se completa el CUIT", cuitFmt);
if (cli.length > 1) L("  ⚠ hay más de un cliente MDA: revisar duplicados (no se unifica solo):", JSON.stringify(cli));
else L("  Cliente único con CUIT", principal.cuit || cuitFmt, "→ sin duplicados");

// ── 3. Factura y estado ────────────────────────────────────────────────────
const f = await db.get("select id, estado, importe_total, cliente_id from facturas_emitidas where punto_venta='00001' and cast(numero as integer)=356 and tipo_comprobante='Factura A'");
if (!f) throw new Error("La FC 356 no está en ContaFlow");
if (Math.abs(f.importe_total - total) > 0.01 || f.cliente_id !== principal.id) throw new Error("La FC 356 de ContaFlow no coincide con el paquete");
const yaRecibo = await db.get("select r.numero from recibos_cobro_items i join recibos_cobro r on r.id=i.recibo_id and coalesce(r.anulado,0)=0 where i.factura_id=?", [f.id]);
if (yaRecibo) { L("La FC 356 ya tiene el recibo", yaRecibo.numero, "→ nada que hacer (idempotente)"); process.exit(0); }
L("FC 356 id", f.id, "estado", f.estado, "→ se registra el recibo");

// ── 4. Certificado PDF ─────────────────────────────────────────────────────
const archivo = txt(cb["Archivo certificado"]);
const pdf = copiarPdf("PDF/Retenciones_Cobros_2026/" + archivo);
if (!pdf) throw new Error("Falta el PDF del certificado " + archivo);
L("Certificado PDF →", pdf);
if (!APLICAR) { L("SIMULACIÓN (usar --aplicar)"); process.exit(0); }

// ── 5. Recibo + cheque + retención + asiento ───────────────────────────────
const id = await registrarRecibo({
  clienteId: principal.id, fecha, importe: cheque, medioCobro: "cheque", usuario: USUARIO, estadoAsiento: "borrador",
  concepto: `Cobranza ${principal.razon_social} - FC A 00001-00000356 (OP ${op} de MDA del 23/12/2026)`,
  facturas: [{ factura_id: f.id, importe: total }],
  cheque: { banco: "Banco Macro", numero: numCheque, notas: `Cheque de terceros recibido con la OP ${op} de MDA (23/12/2026). Fecha de emisión del cheque no informada. En cartera, pendiente de depósito.` },
  retenciones: [{ tipo: "ganancias", certificado_numero: numRet, importe: ganancias, fecha, certificado_path: pdf, fuente: "Certificado " + archivo, observaciones: `OP ${op} de MDA. Importe exacto de 09_Retenciones_en_Cobros.` }],
});
await db.run("update recibos_cobro set origen='paquete_2024_2026' where id=?", [id]);
const r = await db.get("select * from recibos_cobro where id=?", [id]);
L("RECIBO", r.numero, "id", id, "importe", pesos(r.importe), "asiento", r.asiento_id);
for (const l of await db.all("select p.codigo, p.nombre, l.debe, l.haber from asientos_lineas l join plan_cuentas p on p.id=l.cuenta_id where l.asiento_id=?", [r.asiento_id])) L("   ", l.codigo, l.nombre.padEnd(36), pesos(l.debe).padStart(15), pesos(l.haber).padStart(15));
L("APLICADO");
