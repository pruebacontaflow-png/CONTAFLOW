/** Herramientas de solo lectura del asistente. Ninguna escribe en la base. */
import type Anthropic from "@anthropic-ai/sdk";
import db from "@/lib/db";
import { cuentaCorriente } from "@/lib/cuenta-corriente";
import { realPorCuentaMes } from "@/lib/resultados";
import { hoyAR } from "@/lib/cotizacion";

const MAX = 40;
const num = (n: number) => Math.round(n * 100) / 100;
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const masDias = (fecha: string, dias: number) => new Date(Date.parse(fecha) + dias * 86400000).toISOString().slice(0, 10);

const texto = { type: "string" as const };
const lado = { type: "string" as const, enum: ["proveedor", "cliente"] };
const herramienta = (name: string, description: string, properties: Record<string, unknown> = {}, required: string[] = []): Anthropic.Tool =>
  ({ name, description, input_schema: { type: "object", properties, required } });

export const HERRAMIENTAS_CONSULTA: Anthropic.Tool[] = [
  herramienta("cuenta_corriente", "Saldo y comprobantes abiertos (con factura_id) de proveedores o clientes. Con nombre filtra por razón social; sin nombre devuelve los saldos de todos.", { lado, nombre: texto }, ["lado"]),
  herramienta("antiguedad_saldos", "Aging: saldo abierto en ARS por tramo de atraso (corriente, 1-30, 31-60, 61-90, más de 90).", { lado }, ["lado"]),
  herramienta("vencimientos", "Comprobantes por pagar y por cobrar vencidos o que vencen en los próximos días, más vencimientos fiscales e impuestos pendientes.", { dias: { type: "integer", description: "Días hacia adelante (por defecto 7)" } }),
  herramienta("saldos_bancos", "Saldo actual de cada cuenta bancaria."),
  herramienta("resumen_financiero", "Totales: bancos, deuda con proveedores, créditos con clientes y vencido de cada lado."),
  herramienta("ficha", "Datos del maestro de un proveedor o cliente (con su id).", { lado, nombre: texto }, ["lado", "nombre"]),
  herramienta("ordenes_de_pago", "Últimas órdenes de pago, opcionalmente de un proveedor.", { nombre: texto }),
  herramienta("resultados", "Ingresos y egresos de un año según los asientos (incluye borradores): total por mes y cuentas principales.", { anio: { type: "integer" } }, ["anio"]),
  herramienta("cuentas_resultado", "Busca cuentas de ingresos o egresos del plan por nombre o código, con el presupuesto cargado en un año.", { texto, anio: { type: "integer" } }, ["texto"]),
];

async function abiertos(esCliente: boolean) {
  const cc = await cuentaCorriente(esCliente);
  return cc.flatMap(e => e.facturas.filter((f: any) => f.abierta).map((f: any) => ({
    factura_id: f.id, entidad_id: e.id, nombre: e.nombre, comprobante: `${f.tipo_comprobante} ${f.punto_venta || ""}-${f.numero}`,
    emision: f.fecha_emision, vencimiento: f.fecha_vencimiento, saldo: f.saldo, moneda: f.moneda || "ARS",
  })));
}

const total = (filas: { saldo: number; moneda: string }[], ars = true) =>
  num(filas.filter(f => (f.moneda === "ARS") === ars).reduce((s, f) => s + f.saldo, 0));

export async function consultar(nombre: string, input: any): Promise<unknown> {
  const esCliente = input.lado === "cliente";
  switch (nombre) {
    case "cuenta_corriente": {
      const cc = await cuentaCorriente(esCliente);
      const q = norm(input.nombre);
      if (!q) {
        const con = cc.filter(e => e.saldo || e.saldo_usd).sort((a, b) => b.saldo - a.saldo);
        return { cantidad: con.length, total_ars: num(con.reduce((s, e) => s + e.saldo, 0)), mayores: con.slice(0, MAX).map(e => ({ id: e.id, nombre: e.nombre, saldo_ars: e.saldo, saldo_usd: e.saldo_usd })) };
      }
      const hallados = cc.filter(e => norm(e.nombre).includes(q));
      if (!hallados.length) return { mensaje: `No hay comprobantes de un ${input.lado} que coincida con "${input.nombre}"` };
      return hallados.slice(0, 5).map(e => {
        const ab = e.facturas.filter((f: any) => f.abierta);
        return {
          id: e.id, nombre: e.nombre, cuit: e.cuit, saldo_ars: e.saldo, saldo_usd: e.saldo_usd, cantidad_abiertos: ab.length,
          abiertos: ab.slice(0, MAX).map((f: any) => ({ factura_id: f.id, comprobante: `${f.tipo_comprobante} ${f.punto_venta || ""}-${f.numero}`, emision: f.fecha_emision, vencimiento: f.fecha_vencimiento, saldo: f.saldo, moneda: f.moneda, lote: f.lote || undefined })),
        };
      });
    }
    case "antiguedad_saldos": {
      const cc = await cuentaCorriente(esCliente);
      const suma = (k: string) => num(cc.reduce((s, e) => s + e[k], 0));
      return { al: hoyAR(), corriente: suma("corriente"), dias_1_30: suma("vencida_30"), dias_31_60: suma("vencida_60"), dias_61_90: suma("vencida_90"), mas_de_90: suma("vencida_mas"), total_ars: suma("saldo"), total_usd: suma("saldo_usd") };
    }
    case "vencimientos": {
      const hoy = hoyAR();
      const hasta = masDias(hoy, Math.min(Math.max(Number(input.dias) || 7, 0), 365));
      const lista = async (cliente: boolean) => {
        const f = (await abiertos(cliente)).filter(x => x.saldo > 0 && x.vencimiento && x.vencimiento <= hasta).sort((a, b) => String(a.vencimiento).localeCompare(String(b.vencimiento)));
        const vencidos = f.filter(x => x.vencimiento < hoy), proximos = f.filter(x => x.vencimiento >= hoy);
        return {
          vencidos: { cantidad: vencidos.length, total_ars: total(vencidos), total_usd: total(vencidos, false), detalle: vencidos.slice(-MAX) },
          proximos: { cantidad: proximos.length, total_ars: total(proximos), total_usd: total(proximos, false), detalle: proximos.slice(0, MAX) },
        };
      };
      return {
        hoy, hasta, a_pagar: await lista(false), a_cobrar: await lista(true),
        fiscales: await db.all(`SELECT descripcion, fecha_vencimiento, importe FROM vencimientos_fiscales WHERE estado='pendiente' AND fecha_vencimiento<=? ORDER BY fecha_vencimiento`, [hasta]),
        declaraciones_juradas: await db.all(`SELECT tipo, periodo, fecha_vencimiento, monto FROM declaraciones_juradas WHERE estado<>'pagada' AND COALESCE(fecha_vencimiento,'')<>'' AND fecha_vencimiento<=? ORDER BY fecha_vencimiento`, [hasta]),
      };
    }
    case "saldos_bancos":
      return db.all(`SELECT banco, tipo, moneda, saldo_actual, updated_at AS actualizado FROM cuentas_bancarias ORDER BY moneda, banco`);
    case "resumen_financiero": {
      const hoy = hoyAR();
      const de = async (cliente: boolean) => {
        const f = await abiertos(cliente);
        const v = f.filter(x => x.vencimiento && x.vencimiento < hoy);
        return { comprobantes_abiertos: f.length, total_ars: total(f), total_usd: total(f, false), vencido_ars: total(v), vencido_usd: total(v, false) };
      };
      return {
        al: hoy,
        bancos: await db.all(`SELECT moneda, ROUND(SUM(saldo_actual),2) AS saldo FROM cuentas_bancarias GROUP BY moneda`),
        proveedores: await de(false), clientes: await de(true),
      };
    }
    case "ficha": {
      const tabla = esCliente ? "clientes" : "proveedores";
      const campos = esCliente
        ? "id, codigo_cliente AS numero, razon_social, cuit, email, condicion_iva, plazo_dias, activo"
        : "id, codigo_proveedor AS numero, razon_social, nombre_comercial, cuit, email, telefono, contacto, direccion, condicion_iva, banco, cbu, alias_cbu, activo";
      const q = norm(input.nombre);
      const todos = await db.all(`SELECT ${campos} FROM ${tabla}`);
      const hallados = todos.filter(x => norm(x.razon_social).includes(q) || norm(x.nombre_comercial).includes(q));
      return hallados.length ? hallados.slice(0, 5) : { mensaje: `No hay un ${input.lado} que coincida con "${input.nombre}"` };
    }
    case "ordenes_de_pago": {
      const q = norm(input.nombre);
      const ops = await db.all(`SELECT o.numero, o.fecha, o.estado, o.importe_bruto, o.total_retenciones, o.importe_neto, o.medio_pago, COALESCE(p.razon_social, o.nombre_en_banco) AS proveedor
                                FROM ordenes_pago o LEFT JOIN proveedores p ON p.id=o.proveedor_id ORDER BY o.fecha DESC, o.id DESC`);
      return ops.filter(o => !q || norm(o.proveedor).includes(q)).slice(0, 15);
    }
    case "resultados": {
      const anio = Number(input.anio);
      const filas = await realPorCuentaMes(anio);
      const meses = Array.from({ length: 12 }, (_, i) => {
        const de = (tipo: string) => num(filas.filter(f => Number(f.mes) === i + 1 && f.tipo === tipo).reduce((s, f) => s + Number(f.importe), 0));
        return { mes: i + 1, ingresos: de("ingreso"), egresos: de("egreso") };
      }).filter(m => m.ingresos || m.egresos);
      const porCuenta = new Map<string, number>();
      for (const f of filas) {
        const k = `${f.tipo}: ${f.codigo} ${f.nombre}`;
        porCuenta.set(k, (porCuenta.get(k) || 0) + Number(f.importe));
      }
      return { anio, meses, cuentas_principales: Array.from(porCuenta).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 15).map(([cuenta, importe]) => ({ cuenta, importe: num(importe) })) };
    }
    case "cuentas_resultado": {
      const q = norm(input.texto), anio = Number(input.anio) || Number(hoyAR().slice(0, 4));
      const cuentas = (await db.all(`SELECT id, codigo, nombre, tipo FROM plan_cuentas WHERE tipo IN ('ingreso','egreso') AND imputable=1`))
        .filter(c => norm(c.nombre).includes(q) || String(c.codigo) === q).slice(0, 15);
      for (const c of cuentas) c.presupuesto = await db.all(`SELECT mes, importe FROM presupuesto_cuentas WHERE cuenta_id=? AND anio=? ORDER BY mes`, [c.id, anio]);
      return { anio, cuentas };
    }
    default:
      throw new Error(`Herramienta desconocida: ${nombre}`);
  }
}
