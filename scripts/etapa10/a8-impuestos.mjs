// Bloque A.8: vencimientos (ya coinciden con el paquete; se verifica) y pagos de impuestos de Tango 2024-2025 como declaraciones_juradas pagadas.
// Los «IVA - Banco» son IVA de comisiones bancarias (ya están en el extracto) y no se cargan como pago de impuesto.
import { APLICAR, db, hoja, iso, txt, redondear, pesos } from "./comun.mjs";
const pi = hoja("07_Impuestos.xlsx", "Pagos impuestos Tango 24-25").filter(r => !txt(r.Anulado));
const grupos = new Map(); for (const r of pi) { if (/^IVA - Banco/.test(txt(r.Concepto))) continue; (grupos.get(txt(r.Comprobante)) ?? grupos.set(txt(r.Comprobante), []).get(txt(r.Comprobante))).push(r); }
const MAPA = [[/Sicore|SICORE/, "SICORE (Ret. Ganancias)", "ARCA"], [/IIBB/, "IIBB", "ARBA / AGIP"], [/Bs Personales/, "Bienes Personales - Acciones y Participaciones (Plan Mis Facilidades)", "ARCA"], [/DDJJ|PAGOS AFIP|IVA agosto/, "Plan de pagos ARCA (Mis Facilidades)", "ARCA"]];
const dj = await db.all("select id,tipo,monto,fecha_pago,extracto_linea_id from declaraciones_juradas");
const lineas = await db.all("select id,fecha,debito from extractos_lineas where debito>0");
const usadas = new Set(dj.map(d => d.extracto_linea_id).filter(Boolean));
let nuevos = 0, yaEstan = 0, conLinea = 0; const aIns = [];
for (const [comp, rs] of grupos) {
  const concepto = txt(rs[0].Concepto); const m = MAPA.find(([re]) => re.test(concepto)); if (!m) { console.log("SIN MAPA", concepto); continue; }
  const fecha = iso(rs[0].Fecha); const total = redondear(rs.reduce((a, r) => a + r.Importe, 0));
  if (dj.some(d => d.fecha_pago === fecha && Math.abs(d.monto - total) < 0.02)) { yaEstan++; continue; }
  const capital = redondear(rs.filter(r => /^21/.test(String(r.Cuenta))).reduce((a, r) => a + r.Importe, 0)), interes = redondear(total - capital);
  const l = fecha >= "2025-01-01" ? lineas.find(x => !usadas.has(x.id) && Math.abs(x.debito - total) < 0.02 && Math.abs(Date.parse(x.fecha) - Date.parse(fecha)) <= 3 * 86400000) : null;
  if (l) { usadas.add(l.id); conLinea++; }
  aIns.push({ comp, tipo: m[1], org: m[2], fecha, total, capital, interes, ley: txt(rs[0].Leyenda), linea: l?.id ?? null }); nuevos++;
}
console.log({ comprobantes: grupos.size, yaEstan, nuevos, conLineaDeExtracto: conLinea, total: pesos(aIns.reduce((a, x) => a + x.total, 0)) });
if (APLICAR) for (const x of aIns) await db.run("INSERT INTO declaraciones_juradas (tipo,periodo,monto,fecha_pago,extracto_linea_id,estado,notas,organismo,origen,importe_determinado) VALUES (?,?,?,?,?,'pagada',?,?,'tango_2024_2025',?)",
  [x.tipo, x.fecha.slice(0, 7), x.total, x.fecha, x.linea, `Pago de Tango ${x.comp}${x.ley && x.ley !== "$" ? " · " + x.ley : ""}. Capital ${pesos(x.capital)}${x.interes ? ` + intereses ${pesos(x.interes)}` : ""}. Período = mes del pago (el paquete no informa el período del impuesto).`, x.org, x.total]);
// control de vencimientos
const vi = hoja("07_Impuestos.xlsx", "Vencimientos IC"); const cf = await db.all("select * from vencimientos_fiscales");
const vencidos = cf.filter(v => v.estado === "pendiente" && v.fecha_vencimiento < "2026-12-23");
console.log("vencimientos CF", cf.length, "paquete", vi.length, "(2 filas del paquete sin fecha ni monto: IVA y IIBB noviembre 2026, pagados)", "| vencidos sin pagar en CF:", vencidos.map(v => `${v.descripcion.slice(0, 40)} ${v.fecha_vencimiento} ${pesos(v.importe)}`));
console.log(APLICAR ? "APLICADO" : "SIMULACIÓN");
