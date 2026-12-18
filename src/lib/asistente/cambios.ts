/**
 * Cambios pedidos al asistente. El modelo solo puede proponer: cada propuesta queda como borrador
 * y se graba recién cuando un usuario la confirma (queda registrado quién).
 * No entran datos bancarios ni nada que mueva asientos: eso se hace desde su pantalla.
 */
import type Anthropic from "@anthropic-ai/sdk";
import db from "@/lib/db";
import { audit } from "@/lib/audit";
import { hoyAR } from "@/lib/cotizacion";
import { grabarPresupuesto } from "@/lib/resultados";

export class ErrorCambio extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const TIPOS_GESTION = ["Llamado", "Email", "WhatsApp", "Carta documento", "Visita", "Otro"];
const RESULTADOS_GESTION = ["Sin contacto", "Prometió pago", "Pago parcial", "Niega deuda", "Acordó plan", "Pagó total"];
const FACTURA_ABIERTA = ["pendiente_revision", "requiere_revision", "pendiente_pago", "cobro_pendiente"];

type Linea = { campo: string; antes: string; despues: string };
type Armado = { entidad_tipo: string; entidad_id: number; datos: any; antes: any; detalle: Linea[]; resumen: string };

interface Tipo {
  herramienta: Anthropic.Tool;
  /** Valida el pedido del modelo y arma el borrador */
  preparar(input: any): Promise<Armado>;
  /** Valor actual de lo que se va a tocar, para detectar que cambió entre el borrador y la confirmación */
  actual(datos: any, entidadId: number): Promise<any>;
  aplicar(datos: any, entidadId: number, usuario: string): Promise<void>;
}

const fechaValida = (f: unknown) => typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f)) && new Date(f).toISOString().startsWith(f);
const fechaAR = (f: string) => (f ? f.split("-").reverse().join("/") : "—");
const pesos = (n: number) => "$ " + new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2 }).format(n);
const vacio = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const texto = { type: "string" as const };
const entero = { type: "integer" as const };
const herramienta = (name: string, description: string, properties: Record<string, unknown>, required: string[]): Anthropic.Tool =>
  ({ name, description: `${description} No graba: crea un borrador que el usuario tiene que confirmar.`, input_schema: { type: "object", properties, required } });

async function factura(lado: string, id: unknown) {
  if (lado !== "proveedor" && lado !== "cliente") throw new ErrorCambio("Indicá si la factura es de proveedor o de cliente");
  const f: any = await db.get(
    lado === "cliente"
      ? `SELECT f.*, c.razon_social AS nombre FROM facturas_emitidas f JOIN clientes c ON c.id=f.cliente_id WHERE f.id=?`
      : `SELECT f.*, p.razon_social AS nombre FROM facturas_recibidas f JOIN proveedores p ON p.id=f.proveedor_id WHERE f.id=?`, [Number(id)]);
  if (!f) throw new ErrorCambio("No existe esa factura");
  if (!FACTURA_ABIERTA.includes(f.estado)) throw new ErrorCambio(`La factura está en estado "${f.estado}": solo se modifican facturas abiertas`);
  return { f, titulo: `${f.tipo_comprobante} ${f.numero} de ${f.nombre}` };
}

const tablaFactura = (lado: string) => (lado === "cliente" ? "facturas_emitidas" : "facturas_recibidas");

/** Cambio de datos de contacto de un maestro */
function datosMaestro(tabla: "proveedores" | "clientes", entidad: "proveedor" | "cliente", campos: Record<string, string>): Tipo {
  const actual = async (datos: any, id: number) => {
    const fila: any = await db.get(`SELECT * FROM ${tabla} WHERE id=?`, [id]);
    return fila ? Object.fromEntries(Object.keys(datos).map(k => [k, fila[k] ?? ""])) : null;
  };
  return {
    herramienta: herramienta(`proponer_datos_${entidad}`, `Propone cambiar datos de un ${entidad} (${Object.values(campos).join(", ")}). No admite datos bancarios, CUIT ni razón social.`,
      { [`${entidad}_id`]: entero, ...Object.fromEntries(Object.keys(campos).map(k => [k, k === "plazo_dias" ? entero : texto])) }, [`${entidad}_id`]),
    async preparar(input) {
      const id = Number(input[`${entidad}_id`]);
      const fila: any = await db.get(`SELECT * FROM ${tabla} WHERE id=?`, [id]);
      if (!fila) throw new ErrorCambio(`No existe ese ${entidad}`);
      const datos: any = {};
      for (const k of Object.keys(campos)) {
        if (input[k] === undefined || input[k] === null) continue;
        const v = k === "plazo_dias" ? Number(input[k]) : String(input[k]).trim();
        if (k === "plazo_dias" && !(Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 365)) throw new ErrorCambio("El plazo tiene que ser un número de días entre 0 y 365");
        if (k === "email" && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v))) throw new ErrorCambio("El email no tiene un formato válido");
        if (String(v) !== String(fila[k] ?? "")) datos[k] = v;
      }
      if (!Object.keys(datos).length) throw new ErrorCambio("No hay ningún dato distinto del que ya está cargado");
      return {
        entidad_tipo: entidad, entidad_id: id, datos, antes: await actual(datos, id),
        detalle: Object.keys(datos).map(k => ({ campo: campos[k], antes: vacio(fila[k]), despues: vacio(datos[k]) })),
        resumen: `Cambiar datos de ${fila.razon_social}`,
      };
    },
    actual,
    async aplicar(datos, id) {
      const claves = Object.keys(datos).filter(k => k in campos);
      await db.run(`UPDATE ${tabla} SET ${claves.map(k => `${k}=?`).join(", ")} WHERE id=?`, [...claves.map(k => datos[k]), id]);
    },
  };
}

const presupuestoActual = async (datos: any, cuentaId: number) => {
  const x: any = await db.get(`SELECT importe FROM presupuesto_cuentas WHERE cuenta_id=? AND anio=? AND mes=?`, [cuentaId, datos.anio, datos.mes]);
  return { importe: Number(x?.importe || 0) };
};

export const TIPOS_CAMBIO: Record<string, Tipo> = {
  proponer_vencimiento_factura: {
    herramienta: herramienta("proponer_vencimiento_factura", "Propone cambiar la fecha de vencimiento de una factura abierta.",
      { lado: { type: "string", enum: ["proveedor", "cliente"] }, factura_id: entero, fecha_vencimiento: { type: "string", description: "AAAA-MM-DD" } }, ["lado", "factura_id", "fecha_vencimiento"]),
    async preparar(input) {
      const { f, titulo } = await factura(input.lado, input.factura_id);
      const nueva = input.fecha_vencimiento;
      if (!fechaValida(nueva)) throw new ErrorCambio("Fecha de vencimiento inválida");
      if (f.fecha_emision && nueva < f.fecha_emision) throw new ErrorCambio("El vencimiento no puede ser anterior a la emisión");
      return {
        entidad_tipo: input.lado === "cliente" ? "factura_emitida" : "factura_recibida", entidad_id: Number(f.id),
        datos: { lado: input.lado, fecha_vencimiento: nueva }, antes: { fecha_vencimiento: f.fecha_vencimiento ?? "", estado: f.estado },
        detalle: [{ campo: "Vencimiento", antes: fechaAR(f.fecha_vencimiento), despues: fechaAR(nueva) }],
        resumen: `Cambiar el vencimiento de ${titulo}`,
      };
    },
    async actual(datos, id) {
      const f: any = await db.get(`SELECT fecha_vencimiento, estado FROM ${tablaFactura(datos.lado)} WHERE id=?`, [id]);
      return f ? { fecha_vencimiento: f.fecha_vencimiento ?? "", estado: f.estado } : null;
    },
    async aplicar(datos, id) {
      await db.run(`UPDATE ${tablaFactura(datos.lado)} SET fecha_vencimiento=? WHERE id=?`, [datos.fecha_vencimiento, id]);
    },
  },

  proponer_datos_proveedor: datosMaestro("proveedores", "proveedor", { email: "Email", telefono: "Teléfono", contacto: "Contacto", direccion: "Dirección" }),
  proponer_datos_cliente: datosMaestro("clientes", "cliente", { email: "Email", plazo_dias: "Plazo de pago (días)" }),

  proponer_gestion_cobranza: {
    herramienta: herramienta("proponer_gestion_cobranza", "Propone registrar una gestión de cobranza sobre una factura de cliente abierta.",
      { factura_id: entero, tipo: { type: "string", enum: TIPOS_GESTION }, notas: texto, resultado: { type: "string", enum: RESULTADOS_GESTION }, proxima_accion: texto, fecha_proxima: { type: "string", description: "AAAA-MM-DD" } },
      ["factura_id", "tipo", "notas"]),
    async preparar(input) {
      const { f, titulo } = await factura("cliente", input.factura_id);
      const notas = String(input.notas || "").trim();
      if (!notas) throw new ErrorCambio("Falta el detalle de la gestión");
      if (!TIPOS_GESTION.includes(input.tipo)) throw new ErrorCambio("Tipo de gestión inválido");
      if (input.resultado && !RESULTADOS_GESTION.includes(input.resultado)) throw new ErrorCambio("Resultado de gestión inválido");
      if (input.fecha_proxima && !fechaValida(input.fecha_proxima)) throw new ErrorCambio("Fecha de próxima acción inválida");
      const datos = { fecha: hoyAR(), tipo: input.tipo, notas, resultado: input.resultado || "", proxima_accion: String(input.proxima_accion || "").trim(), fecha_proxima: input.fecha_proxima || "" };
      const detalle = [["Fecha", fechaAR(datos.fecha)], ["Tipo", datos.tipo], ["Notas", notas], ["Resultado", datos.resultado], ["Próxima acción", datos.proxima_accion], ["Fecha próxima", datos.fecha_proxima && fechaAR(datos.fecha_proxima)]]
        .filter(([, v]) => v).map(([campo, v]) => ({ campo, antes: "", despues: v }));
      return { entidad_tipo: "factura_emitida", entidad_id: Number(f.id), datos, antes: { estado: f.estado }, detalle, resumen: `Registrar gestión de cobranza en ${titulo}` };
    },
    async actual(_datos, id) {
      const f: any = await db.get(`SELECT estado FROM facturas_emitidas WHERE id=?`, [id]);
      return f ? { estado: f.estado } : null;
    },
    async aplicar(d, id, usuario) {
      await db.run(`INSERT INTO gestiones_cobranza (factura_id, fecha, tipo, resultado, notas, proxima_accion, fecha_proxima, usuario) VALUES (?,?,?,?,?,?,?,?)`,
        [id, d.fecha, d.tipo, d.resultado, d.notas, d.proxima_accion, d.fecha_proxima || null, usuario]);
    },
  },

  proponer_presupuesto: {
    herramienta: herramienta("proponer_presupuesto", "Propone cargar el presupuesto de una cuenta de ingresos o egresos en un mes (importe 0 lo borra).",
      { cuenta_id: entero, anio: entero, mes: entero, importe: { type: "number" } }, ["cuenta_id", "anio", "mes", "importe"]),
    async preparar(input) {
      const anio = Number(input.anio), mes = Number(input.mes), importe = Number(input.importe);
      if (!(anio > 2000 && anio < 2100) || !(Number.isInteger(mes) && mes >= 1 && mes <= 12) || !Number.isFinite(importe) || importe < 0) throw new ErrorCambio("Datos de presupuesto inválidos");
      const c: any = await db.get(`SELECT id, codigo, nombre FROM plan_cuentas WHERE id=? AND tipo IN ('ingreso','egreso')`, [Number(input.cuenta_id)]);
      if (!c) throw new ErrorCambio("Esa cuenta no es de ingresos ni de egresos");
      const antes = await presupuestoActual({ anio, mes }, Number(c.id));
      if (antes.importe === importe) throw new ErrorCambio("Ese presupuesto ya está cargado con ese importe");
      return {
        entidad_tipo: "presupuesto", entidad_id: Number(c.id), datos: { anio, mes, importe }, antes,
        detalle: [{ campo: `${String(mes).padStart(2, "0")}/${anio}`, antes: pesos(antes.importe), despues: pesos(importe) }],
        resumen: `Presupuesto de ${c.codigo} ${c.nombre}`,
      };
    },
    actual: presupuestoActual,
    async aplicar(d, id, usuario) { await grabarPresupuesto(id, d.anio, d.mes, d.importe, usuario); },
  },
};

export const HERRAMIENTAS_CAMBIO = Object.values(TIPOS_CAMBIO).map(t => t.herramienta);

/** "2026-12-18 17:30:00" → "18/12/2026 17:30" */
const fechaHora = (s: string) => (s ? `${fechaAR(s.slice(0, 10))} ${s.slice(11, 16)}` : "");

const aCambio = (r: any) => ({
  id: Number(r.id), creado_en: fechaHora(r.creado_en), usuario: r.usuario, pedido: r.pedido, origen: r.origen, resumen: r.resumen,
  detalle: JSON.parse(r.detalle), estado: r.estado, resuelto_por: r.resuelto_por, resuelto_en: fechaHora(r.resuelto_en),
});
export type Cambio = ReturnType<typeof aCambio>;

export async function proponer(nombre: string, input: any, usuario: string, pedido: string, origen: string): Promise<Cambio> {
  const tipo = TIPOS_CAMBIO[nombre];
  if (!tipo) throw new ErrorCambio("Tipo de cambio desconocido");
  const a = await tipo.preparar(input);
  const r = await db.run(
    `INSERT INTO asistente_cambios (usuario, pedido, origen, tipo, entidad_tipo, entidad_id, datos, antes, detalle, resumen) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [usuario, pedido, origen === "audio" ? "audio" : "texto", nombre, a.entidad_tipo, a.entidad_id, JSON.stringify(a.datos), JSON.stringify(a.antes), JSON.stringify(a.detalle), a.resumen]);
  return aCambio(await db.get(`SELECT * FROM asistente_cambios WHERE id=?`, [Number(r.lastInsertRowid)]));
}

export async function listarCambios(): Promise<Cambio[]> {
  return (await db.all(`SELECT * FROM asistente_cambios ORDER BY id DESC LIMIT 50`)).map(aCambio);
}

export async function resolver(id: number, accion: "confirmar" | "descartar", usuario: string): Promise<Cambio> {
  const fila: any = await db.get(`SELECT * FROM asistente_cambios WHERE id=?`, [id]);
  if (!fila) throw new ErrorCambio("No existe ese borrador", 404);
  const estado = accion === "confirmar" ? "confirmado" : "descartado";
  // Toma el borrador en un solo paso: dos clics no lo aplican dos veces
  const tomado = await db.run(
    `UPDATE asistente_cambios SET estado=?, resuelto_por=?, resuelto_en=datetime('now','localtime') WHERE id=? AND estado='borrador'`, [estado, usuario, id]);
  if (!tomado.rowsAffected) throw new ErrorCambio("Ese borrador ya fue confirmado o descartado", 409);

  if (accion === "confirmar") {
    try {
      const tipo = TIPOS_CAMBIO[fila.tipo];
      const datos = JSON.parse(fila.datos), entidadId = Number(fila.entidad_id);
      if (!tipo || JSON.stringify(await tipo.actual(datos, entidadId)) !== fila.antes) {
        throw new ErrorCambio("El dato cambió desde que se armó el borrador. Descartalo y pedilo de nuevo.", 409);
      }
      await tipo.aplicar(datos, entidadId, usuario);
      await audit(usuario, "modificar", fila.entidad_tipo, entidadId, JSON.parse(fila.antes), { ...datos, via: "asistente", cambio_id: id });
    } catch (e) {
      await db.run(`UPDATE asistente_cambios SET estado='borrador', resuelto_por='', resuelto_en='' WHERE id=?`, [id]);
      throw e;
    }
  }
  return aCambio(await db.get(`SELECT * FROM asistente_cambios WHERE id=?`, [id]));
}
