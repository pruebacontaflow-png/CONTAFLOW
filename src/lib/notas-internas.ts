/**
 * Notas internas de débito (NDI) y de crédito (NCI): ajustes sin valor fiscal.
 * Circuito: borrador (pendiente_revision) → aprobar (genera asiento) → anular (reversa el asiento).
 * NDI: suma una obligación (Debe cuenta elegida / Haber proveedores).
 * NCI: descuenta saldo de una factura (Debe proveedores / Haber cuenta elegida).
 */
import { completarCentroCosto } from "@/lib/centros-costo";
import db from "@/lib/db";
import { asientoNotaInterna } from "@/lib/asientos-auto";
import { puedeReversar, reversarAsientosDe } from "@/lib/asientos-reverso";
import { checkPeriodoCerrado } from "@/lib/periodos";
import { audit } from "@/lib/audit";

export const TIPO_NDI = "Nota de Débito Interna";
export const TIPO_NCI = "Nota de Crédito Interna";

type Resultado = { ok: true; id: number; aviso?: string } | { ok: false; error: string; status: number };

const redondear = (n: number) => Math.round(n * 100) / 100;
const error = (e: string, status = 400): Resultado => ({ ok: false, error: e, status });

async function proveedorInterno(): Promise<number> {
  const p: any = await db.get(`SELECT id FROM proveedores WHERE cuit='00000000000' AND activo=1 LIMIT 1`);
  if (p) return Number(p.id);
  const r = await db.run(
    `INSERT INTO proveedores (razon_social, cuit, nombre_en_cxp, categoria, condicion_iva, activo)
     VALUES ('INTERNO','00000000000','INTERNO','Interno','Exento',1)`);
  return Number(r.lastInsertRowid);
}

/** Saldo que le queda a una factura: total − crédito interno − lo que ya tiene en órdenes de pago. */
async function saldoFactura(id: number): Promise<number> {
  const f: any = await db.get(`SELECT importe_total, credito_interno FROM facturas_recibidas WHERE id=?`, [id]);
  const p: any = await db.get(
    `SELECT COALESCE(SUM(CASE WHEN i.importe=0 THEN f.importe_total ELSE i.importe END),0) AS pagado
     FROM ordenes_pago_items i JOIN ordenes_pago o ON o.id=i.orden_pago_id AND o.estado IN ('emitida','pagada')
     JOIN facturas_recibidas f ON f.id=i.factura_id WHERE i.factura_id=?`, [id]);
  return redondear(Number(f.importe_total) - Number(f.credito_interno || 0) - Number(p.pagado));
}

async function facturaImputable(facturaId: number, proveedorId: number, importe: number): Promise<string | null> {
  const f: any = await db.get(`SELECT proveedor_id, estado, tipo_comprobante, numero, moneda FROM facturas_recibidas WHERE id=?`, [facturaId]);
  if (!f) return "La factura que se quiere imputar no existe";
  if (Number(f.proveedor_id) !== proveedorId) return "La factura es de otro proveedor";
  if (String(f.tipo_comprobante).startsWith("Nota de Cr")) return "No se puede imputar una nota de crédito a otra";
  if (f.estado !== "pendiente_pago") return `La factura ${f.numero} no está pendiente de pago`;
  if ((f.moneda || "ARS") !== "ARS") return "Las notas internas son en pesos: la factura está en otra moneda";
  const lote: any = await db.get(
    `SELECT l.nombre FROM lotes_pago_items li JOIN lotes_pago l ON l.id=li.lote_id
     WHERE li.factura_id=? AND l.estado IN ('borrador','pendiente','aprobado')`, [facturaId]);
  if (lote) return `La factura está en el lote "${lote.nombre}": sacala del lote antes de aplicarle crédito`;
  const saldo = await saldoFactura(facturaId);
  if (importe > saldo + 0.01) return `El importe supera el saldo de la factura (${saldo.toLocaleString("es-AR", { minimumFractionDigits: 2 })})`;
  return null;
}

export async function crearNota(datos: any, usuario: string): Promise<Resultado> {
  const credito = datos.clase === "nci";
  const importe = redondear(Math.abs(Number(datos.importe) || 0));
  const motivo = String(datos.motivo || "").trim();
  if (!motivo) return error("El motivo es obligatorio");
  if (!importe) return error("Indicá el importe");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datos.fecha_emision || "")) return error("Indicá la fecha");
  const cerrado = await checkPeriodoCerrado(datos.fecha_emision);
  if (cerrado) return error(cerrado, 422);
  const cuenta: any = await db.get(`SELECT id FROM plan_cuentas WHERE id=? AND activo=1`, [Number(datos.cuenta_id) || 0]);
  if (!cuenta) return error("Elegí la cuenta contable");

  let proveedorId = Number(datos.proveedor_id) || 0;
  const facturaId = Number(datos.factura_id) || null;
  if (credito) {
    if (!proveedorId || !facturaId) return error("La nota de crédito interna se imputa a una factura de un proveedor");
    const malo = await facturaImputable(facturaId, proveedorId, importe);
    if (malo) return error(malo);
  } else if (!proveedorId) proveedorId = await proveedorInterno();

  const prefijo = credito ? "NCI" : "NDI";
  const n: any = await db.get(`SELECT COUNT(*) AS n FROM facturas_recibidas WHERE tipo_comprobante=?`, [credito ? TIPO_NCI : TIPO_NDI]);
  const numero = String(datos.numero || "").trim() || `${prefijo}-${String(Number(n.n) + 1).padStart(4, "0")}`;
  const signo = credito ? -importe : importe;
  const r = await db.run(
    `INSERT INTO facturas_recibidas
       (proveedor_id, tipo_comprobante, numero, fecha_emision, fecha_vencimiento, importe_neto, tipo_iva, importe_iva, importe_total,
        concepto, estado, es_interna, motivo_interna, nc_imputa_id, nota_cuenta_id)
     VALUES (?,?,?,?,?,?,'exento',0,?,?,'pendiente_revision',1,?,?,?)`,
    [proveedorId, credito ? TIPO_NCI : TIPO_NDI, numero, datos.fecha_emision, datos.fecha_vencimiento || datos.fecha_emision,
     signo, signo, motivo, motivo, credito ? facturaId : null, Number(cuenta.id)]);
  const id = Number(r.lastInsertRowid);
  await completarCentroCosto(id);
  await audit(usuario, "crear", "nota_interna", id, null, { numero, importe: signo, motivo, factura_id: facturaId });
  return { ok: true, id };
}

const leerNota = (id: number) => db.get(`SELECT * FROM facturas_recibidas WHERE id=? AND es_interna=1`, [id]);

export async function aprobarNota(id: number, usuario: string): Promise<Resultado> {
  const n: any = await leerNota(id);
  if (!n) return error("La nota no existe", 404);
  if (n.estado !== "pendiente_revision") return error("La nota ya fue aprobada o anulada");
  const credito = n.tipo_comprobante === TIPO_NCI;
  const importe = Math.abs(Number(n.importe_total));
  if (credito) {
    const malo = await facturaImputable(Number(n.nc_imputa_id), Number(n.proveedor_id), importe);
    if (malo) return error(malo, 409);
  }
  const cerrado = await checkPeriodoCerrado(n.fecha_emision);
  if (cerrado) return error(cerrado, 422);

  await db.run(`UPDATE facturas_recibidas SET estado=?, comentario_admin=? WHERE id=?`,
    [credito ? "nc_aplicada" : "pendiente_pago", `Aprobada por ${usuario}`, id]);
  if (credito) {
    await db.run(`UPDATE facturas_recibidas SET credito_interno=ROUND(COALESCE(credito_interno,0)+?,2) WHERE id=?`, [importe, n.nc_imputa_id]);
    if ((await saldoFactura(Number(n.nc_imputa_id))) <= 0.01) {
      await db.run(`UPDATE facturas_recibidas SET estado='anulada_nc', nc_imputa_id=? WHERE id=?`, [id, n.nc_imputa_id]);
    }
  }
  const a = await asientoNotaInterna(id);
  await audit(usuario, "aprobar", "nota_interna", id, { estado: n.estado }, { estado: credito ? "nc_aplicada" : "pendiente_pago" });
  return { ok: true, id, aviso: a.motivo };
}

export async function anularNota(id: number, motivo: string, usuario: string): Promise<Resultado> {
  const n: any = await leerNota(id);
  if (!n) return error("La nota no existe", 404);
  if (n.estado === "anulada") return error("La nota ya está anulada");
  if (!motivo?.trim()) return error("Indicá el motivo de la anulación");
  const credito = n.tipo_comprobante === TIPO_NCI;
  const aprobada = n.estado !== "pendiente_revision";

  if (aprobada) {
    const bloqueo = await puedeReversar("factura_recibida", id);
    if (bloqueo) return error(bloqueo, 409);
    if (credito) {
      const f: any = await db.get(`SELECT estado FROM facturas_recibidas WHERE id=?`, [n.nc_imputa_id]);
      if (f?.estado === "pagada") return error("La factura ya se pagó descontando esta nota: anulá primero la orden de pago", 409);
    } else {
      const usada: any = await db.get(
        `SELECT 1 AS x FROM ordenes_pago_items i JOIN ordenes_pago o ON o.id=i.orden_pago_id AND o.estado<>'anulada' WHERE i.factura_id=?
         UNION SELECT 1 FROM lotes_pago_items li JOIN lotes_pago l ON l.id=li.lote_id AND l.estado IN ('borrador','pendiente','aprobado') WHERE li.factura_id=?`, [id, id]);
      if (usada) return error("La nota está en una orden de pago o en un lote: anulá la orden o sacala del lote primero", 409);
    }
  }

  await db.run(`UPDATE facturas_recibidas SET estado='anulada', comentario_admin=? WHERE id=?`,
    [`Anulada por ${usuario}: ${motivo.trim()}`, id]);
  if (aprobada) {
    await reversarAsientosDe("factura_recibida", id, { motivo: `${n.numero} anulada: ${motivo.trim()}`, usuario });
    if (credito) {
      await db.run(`UPDATE facturas_recibidas SET credito_interno=MAX(ROUND(COALESCE(credito_interno,0)-?,2),0) WHERE id=?`,
        [Math.abs(Number(n.importe_total)), n.nc_imputa_id]);
      await db.run(`UPDATE facturas_recibidas SET estado='pendiente_pago', nc_imputa_id=NULL WHERE id=? AND estado='anulada_nc' AND nc_imputa_id=?`,
        [n.nc_imputa_id, id]);
    }
  }
  await audit(usuario, "anular", "nota_interna", id, { estado: n.estado }, { estado: "anulada", motivo });
  return { ok: true, id };
}
