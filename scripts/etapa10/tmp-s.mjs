import { db, lib } from "./comun.mjs";
await db.run("update facturas_recibidas set moneda='ARS', comentario_admin=comentario_admin||' · Se guarda en pesos ($ 2.265.120, TC 1.440): en ContaFlow las facturas en USD llevan el importe en dólares.' where id=752");
const cc = await lib("cuenta-corriente").cuentaCorriente(false);
const h = cc.find(x => /HITCOWORK/i.test(x.nombre)); console.log(h.saldo, h.saldo_usd);
