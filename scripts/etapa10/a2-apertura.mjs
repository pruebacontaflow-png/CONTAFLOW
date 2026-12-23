// Bloque A.2: asiento de apertura 01/01/2024 (borrador) desde 08_Contabilidad. El plan de cuentas ya tiene las 190 cuentas del paquete.
import { APLICAR, db, hoja, iso, redondear, pesos } from "./comun.mjs";
const ap = hoja("08_Contabilidad.xlsx", "Asiento apertura 01-01-2024");
const cuentas = new Map((await db.all("select id,codigo from plan_cuentas")).map(c => [c.codigo, c.id]));
const lineas = ap.map(r => ({ cuenta_id: cuentas.get(String(r.Cuenta)), descripcion: r.Descripcion || "Apertura", debe: redondear(r.Debe), haber: redondear(r.Haber), cod: r.Cuenta }));
const falta = lineas.filter(l => !l.cuenta_id); if (falta.length) { console.log("CUENTAS FALTANTES", falta); process.exit(1); }
const debe = redondear(lineas.reduce((a, l) => a + l.debe, 0)), haber = redondear(lineas.reduce((a, l) => a + l.haber, 0));
console.log("líneas", lineas.length, "debe", pesos(debe), "haber", pesos(haber));
const ya = await db.get("select id from asientos where tipo='apertura' and fecha='2024-01-01'");
if (ya) { console.log("ya existe asiento de apertura", ya.id); process.exit(0); }
if (Math.abs(debe - haber) > 0.01) { console.log("NO BALANCEA"); process.exit(1); }
if (APLICAR) {
  const r = await db.run("INSERT INTO asientos (fecha,descripcion,tipo,referencia_id,referencia_tipo,anio,mes,estado) VALUES ('2024-01-01','Asiento de apertura 01/01/2024 (paquete Tango)','apertura',0,'apertura',2024,1,'borrador')");
  const id = Number(r.lastInsertRowid);
  for (const l of lineas) await db.run("INSERT INTO asientos_lineas (asiento_id,cuenta_id,descripcion,debe,haber) VALUES (?,?,?,?,?)", [id, l.cuenta_id, l.descripcion, l.debe, l.haber]);
  console.log("asiento", id, "creado");
} else console.log("SIMULACIÓN");
