// Correcciones de Ro 5, 10 y 11 (facturas emitidas y cobros). Simula salvo --aplicar.
import { APLICAR, db, USUARIO, reasientarVenta, reversarAsientosDe, crearRecibo, asentarRecibo, migrarRetenciones, aConfirmar, pesos } from "./cor-comun.mjs";
const L = (...a) => console.log(...a);
const feBy = id => db.get("select f.*, c.razon_social cli from facturas_emitidas f join clientes c on c.id=f.cliente_id where f.id=?", [id]);
const cobroHist = id => db.all("select id from asientos where referencia_tipo='factura_emitida' and referencia_id=? and tipo='cobro' and reversa_de is null and reversado_por is null", [id]);
const noHist = async (id, motivo) => { for (const a of await cobroHist(id)) await (await import("./cor-comun.mjs")).reversarAsiento(a.id, { motivo, usuario: USUARIO }); };
await migrarRetenciones();
const LIBERO = 25;
L("P5 306 →", (await feBy(250)).cli, "→ Libero; 307 id 387 con recibo nuevo");
if (APLICAR) {
  // 5. FE 306 es de Libero por $ 4.980.701,23 (no MDA $ 6.009.111,60); FE 307 Libero $ 1.028.410,37; proyecto Mendoza; cobradas 29/05/2026 con dos transferencias
  await db.run("update facturas_emitidas set cliente_id=?, cuit_receptor='30-71206355-2', importe_neto=4980701.23, neto_gravado=4980701.23, importe_total=4980701.23, proyecto='Mendoza', fecha_cobro='2026-05-29', estado='cobrada' where id=250", [LIBERO]);
  await db.run("update facturas_emitidas set proyecto='Mendoza', fecha_cobro='2026-05-29', estado='cobrada' where id=387");
  await reasientarVenta(250, "Corrección: la FC 306 es de Libero por $ 4.980.701,23 (estaba a MDA por $ 6.009.111,60, que sumaba la FC 307)");
  // recibo de la 306 (el existente): importe y diferencia
  const r306 = await db.get("select r.id from recibos_cobro r join recibos_cobro_items i on i.recibo_id=r.id where i.factura_id=250 and coalesce(r.anulado,0)=0");
  await db.run("update recibos_cobro set cliente_id=?, importe=4980701.23, concepto='Cobranza Libero - FC 00001-00000306 (Proyecto Mendoza)' where id=?", [LIBERO, r306.id]);
  await db.run("update recibos_cobro_items set importe=4980701.23 where recibo_id=?", [r306.id]);
  await asentarRecibo(r306.id, "Corrección: la FC 306 es de Libero por $ 4.980.701,23, cobrada completa (sin diferencia)");
  // recibo de la 307
  await noHist(387, "Recibo propio de la FC 307 (el cobro histórico se reemplaza por el recibo)");
  const r307 = await crearRecibo({ fecha: "2026-05-29", clienteId: LIBERO, importe: 1028410.37, facturas: [{ id: 387, importe: 1028410.37 }], lineaId: 2694, concepto: "Cobranza Libero - FC 00001-00000307 (Proyecto Mendoza)", motivo: "Recibo de la FC 307" });
  L("  recibo 307:", r307.numero);
}
L("P10 ASUNTO IMPRESO FE 152 cobrada 18/11/2026 $ 46.400 (línea 3476)");
if (APLICAR) {
  await db.run("update facturas_emitidas set fecha_cobro='2026-11-18', estado='cobrada' where id=271");
  await noHist(271, "Recibo propio de la FE 152");
  const r = await crearRecibo({ fecha: "2026-11-18", clienteId: 16, importe: 46400, facturas: [{ id: 271, importe: 46400 }], lineaId: 3476, concepto: "Cobranza Asunto Impreso - FC B 00001-00000152", motivo: "Recibo de la FE 152" });
  L("  recibo 152:", r.numero);
}
L("P11 OMD FE 335: cobro 26/11/2026 $ 9.558.000 + IIBB $ 243.000 (línea 3514)");
if (APLICAR) {
  const f = await feBy(275);
  await db.run("update facturas_emitidas set cliente_id=50, cuit_receptor='30-69154683-3', fecha_cobro='2026-11-26', estado='cobrada' where id=275");
  await noHist(275, "El cobro de la FC 335 fue de $ 9.558.000 más $ 243.000 de retención de IIBB (no $ 9.801.000 al banco)");
  const r = await crearRecibo({ fecha: "2026-11-26", clienteId: 50, importe: 9558000, facturas: [{ id: 275, importe: 9801000 }], lineaId: 3514, concepto: "Cobranza OMD - FC A 00001-00000335 (AEROPUERTOS ARG)", motivo: "Recibo de la FC 335" });
  await db.run("insert into retenciones_sufridas (recibo_id,tipo,certificado_numero,fecha,importe,fuente,observaciones,factura_id,cuenta_codigo) values (?,?,?,?,?,?,?,?,?)", [r.rid, "iibb", "", "2026-11-26", 243000, "informada por Ro", "3% sobre el neto de $ 8.100.000; certificado a pedir al cliente", 275, "11409"]);
  const e = await asentarRecibo(r.rid, "IIBB identificada: $ 243.000 en 11409");
  L("  recibo 335:", r.numero, e);
  await aConfirmar("Clientes OMG/OMD/Libero", "FE 00001-00000335, 303 y 332", "La FC 335 estaba a OMG ARGENTINA y se pasó a OMD ARGENTINA (CUIT 30-69154683-3) según el paquete. Las FC 303 ($ 1.908.970) y 332 ($ 6.000.000) figuran en ContaFlow a OMG y en el paquete a LIBERO: no se tocaron, confirmar.", 7908970);
  await aConfirmar("ERA OP 632", "línea 22/10/2026 $ 3.084.241,21", "El banco debitó $ 3.084.241,21 y la OP 632 (FC 3018/3019/3020/3083 + ND 514) suma $ 3.134.795,92: diferencia $ 50.554,71 sin explicar (¿retención?). No se vinculó la línea.", 50554.71);
}
L(APLICAR ? "APLICADO" : "SIMULACIÓN");
