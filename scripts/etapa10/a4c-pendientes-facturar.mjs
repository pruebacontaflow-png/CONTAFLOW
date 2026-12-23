// Las 8 filas «Sin facturar» (DAK, servicios GCBA ago-nov 2026) no son facturas: van a pendientes_facturar.
import { APLICAR, db, hoja, txt, redondear } from "./comun.mjs";
const fe = hoja("04_Facturas_Emitidas_2024-2026.xlsx", "Facturas emitidas").filter(r => txt(r.Estado) === "Sin facturar");
const cli = await db.get("select id from clientes where razon_social like 'DAK%'");
if (APLICAR) {
  await db.run(`CREATE TABLE IF NOT EXISTS pendientes_facturar (id INTEGER PRIMARY KEY AUTOINCREMENT, cliente_id INTEGER, cliente TEXT, concepto TEXT DEFAULT '', periodo TEXT DEFAULT '', importe REAL DEFAULT 0, fuente TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now')))`);
  if (!(await db.get("select id from pendientes_facturar limit 1"))) for (const r of fe) await db.run("INSERT INTO pendientes_facturar (cliente_id,cliente,concepto,periodo,importe,fuente) VALUES (?,?,?,?,?,?)", [cli?.id ?? null, txt(r.Cliente), txt(r.Concepto), txt(r.Periodo), redondear(r.Total), txt(r.Fuente)]);
}
console.log(fe.length, "filas;", "total", redondear(fe.reduce((a, r) => a + r.Total, 0)));
