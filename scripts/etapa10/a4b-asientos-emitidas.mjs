// Asiento de venta y de cobro (borrador) para las facturas emitidas pendientes o cobradas que no lo tengan.
import { APLICAR, db, lib } from "./comun.mjs";
const { asientoVenta } = lib("asientos-auto");
const cuenta = async clave => { const p = await db.get("select valor from parametros where clave=?", [clave]); return Number((await db.get("select id from plan_cuentas where codigo=?", [p.valor])).id); };
const cBanco = await cuenta("cuenta_banco_default"), cDeudores = await cuenta("cuenta_creditos_clientes");
const sinVenta = await db.all(`SELECT f.id FROM facturas_emitidas f WHERE f.estado IN ('cobro_pendiente','cobrada') AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=f.id AND a.referencia_tipo='factura_emitida' AND a.tipo<>'cobro' AND a.reversa_de IS NULL AND a.reversado_por IS NULL)`);
const sinCobro = await db.all(`SELECT f.id,f.tipo_comprobante,f.numero,f.importe_total,f.fecha_cobro FROM facturas_emitidas f WHERE f.estado='cobrada' AND COALESCE(f.fecha_cobro,'')<>'' AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=f.id AND a.referencia_tipo='factura_emitida' AND a.tipo='cobro' AND a.reversa_de IS NULL AND a.reversado_por IS NULL) AND NOT EXISTS (SELECT 1 FROM recibos_cobro_items i JOIN recibos_cobro r ON r.id=i.recibo_id WHERE i.factura_id=f.id AND COALESCE(r.anulado,0)=0)`);
console.log({ sinVenta: sinVenta.length, sinCobro: sinCobro.length });
if (APLICAR) {
  for (const f of sinVenta) { await asientoVenta(Number(f.id)); await db.run("UPDATE asientos SET estado='borrador' WHERE referencia_id=? AND referencia_tipo='factura_emitida'", [f.id]); }
  for (const f of sinCobro) {
    const desc = `Cobro ${f.tipo_comprobante} ${f.numero}`; const f0 = String(f.fecha_cobro);
    const r = await db.run("INSERT INTO asientos (fecha,descripcion,tipo,estado,referencia_id,referencia_tipo,anio,mes) VALUES (?,?,'cobro','borrador',?,'factura_emitida',?,?)", [f0, desc, f.id, Number(f0.slice(0, 4)), Number(f0.slice(5, 7))]);
    const id = Number(r.lastInsertRowid);
    await db.run("INSERT INTO asientos_lineas (asiento_id,cuenta_id,debe,haber,descripcion) VALUES (?,?,?,0,?)", [id, cBanco, f.importe_total, desc]);
    await db.run("INSERT INTO asientos_lineas (asiento_id,cuenta_id,debe,haber,descripcion) VALUES (?,?,0,?,?)", [id, cDeudores, f.importe_total, desc]);
  }
  const chk = await db.get(`SELECT COUNT(*) n FROM facturas_emitidas f WHERE f.estado IN ('cobro_pendiente','cobrada') AND NOT EXISTS (SELECT 1 FROM asientos a WHERE a.referencia_id=f.id AND a.referencia_tipo='factura_emitida' AND a.tipo<>'cobro' AND a.reversa_de IS NULL AND a.reversado_por IS NULL)`);
  console.log("sin asiento de venta ahora:", chk.n);
}
