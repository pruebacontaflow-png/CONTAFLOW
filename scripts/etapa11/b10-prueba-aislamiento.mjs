// Bloque 10 · Multiempresa: prueba de aislamiento. SOLO sobre una COPIA de la base (CONTAFLOW_DB=datos/xxx.db), nunca sobre la real.
// Crea una empresa de prueba vacía, comprueba que no ve nada de IT Click, que lo que se carga en ella no aparece en IT Click, y la elimina.
import { createRequire } from "module";
import path from "path";
import fs from "fs";
const require = createRequire(import.meta.url);
const jiti = require("jiti")(import.meta.url, { alias: { "@": path.resolve("src") }, interopDefault: true });
const ctx = jiti(path.resolve("src/lib/empresa-contexto.ts"));
const dbm = jiti(path.resolve("src/lib/db.ts"));
const emp = jiti(path.resolve("src/lib/empresas.ts"));
const info = jiti(path.resolve("src/lib/empresa-info.ts"));
const db = dbm.default ?? dbm.db;
if (!process.env.CONTAFLOW_DB || /^contaflow\.db$/.test(path.basename(process.env.CONTAFLOW_DB))) { console.error("Usar solo con CONTAFLOW_DB apuntando a una copia."); process.exit(1); }

let fallas = 0;
if (process.argv.includes("--verificar-borrado")) {
  // Segundo arranque: la carpeta pendiente se borra sola y el número no se reutiliza
  const idx = Number(process.argv[process.argv.indexOf("--verificar-borrado") + 1]);
  await db.get("SELECT 1");
  const hay = fs.existsSync(ctx.raizDe(idx));
  console.log(hay ? "🔴 la carpeta sigue" : "✅ al reiniciar, la carpeta de la empresa eliminada se borró");
  const nueva = await emp.crearEmpresa({ nombre: "OTRA EMPRESA DE PRUEBA", cuit: "30-50001235-4", usuario: "prueba" });
  console.log(nueva > idx ? `✅ el número ${idx} no se reutiliza (nueva = ${nueva})` : "🔴 reutilizó el número");
  await emp.eliminarEmpresaVacia(nueva, "prueba");
  process.exit(hay || nueva <= idx ? 1 : 0);
}
const ok = (c, m) => { console.log(`${c ? "✅" : "🔴"} ${m}`); if (!c) fallas++; };
const n = async (t) => Number((await db.get(`SELECT COUNT(*) AS n FROM ${t}`)).n);
const TABLAS = ["facturas_recibidas", "facturas_emitidas", "proveedores", "clientes", "cuentas_bancarias", "asientos", "asiento_lineas", "ordenes_pago", "recibos_cobro", "extractos_bancarios", "extractos_lineas", "cheques", "retenciones_practicadas", "retenciones_sufridas", "vencimientos", "legajo_documentos"];

const tablasExistentes = new Set((await db.all(`SELECT name FROM sqlite_master WHERE type='table'`)).map(r => r.name));
const tablas = TABLAS.filter(t => tablasExistentes.has(t));
const antes = {}; for (const t of tablas) antes[t] = await n(t);
console.log("IT Click (antes):", JSON.stringify(antes));
const usuariosAntes = await n("usuarios");

// Una empresa con proveedores cargados NO se puede eliminar (protección)
const id = await emp.crearEmpresa({ nombre: "EMPRESA DE PRUEBA SRL", cuit: "30-50001234-6", usuario: "prueba" }).catch(e => { console.log("crearEmpresa:", e.message); return null; });
if (!id) process.exit(1);
console.log("Empresa de prueba creada, id", id);

try {
  await ctx.conEmpresa(id, async () => {
    for (const t of tablas) ok((await n(t)) === 0, `La empresa de prueba ve 0 filas en ${t}`);
    const rz = await db.get(`SELECT valor FROM parametros WHERE clave='empresa_razon_social'`);
    ok(rz?.valor === "EMPRESA DE PRUEBA SRL", "Razón social propia en los parámetros de la empresa de prueba");
    const e = await info.getEmpresaInfo();
    ok(e.razonSocial === "EMPRESA DE PRUEBA SRL" && e.cuit === "30-50001234-6", "Encabezado de PDF: razón social y CUIT de la empresa de prueba");
    ok(!/CLICK|Libertador|Jinkis/i.test(JSON.stringify(e)), "Encabezado de PDF: nada de IT Click (domicilio, firmante) en la empresa de prueba");
    ok(!fs.existsSync(path.join(ctx.raizDe(id), "datos", "firmas")), "Sin firma de IT Click en la carpeta de la empresa de prueba");
    // Cargar datos en la empresa de prueba
    const pr = await db.run(`INSERT INTO proveedores (razon_social, cuit) VALUES ('PROVEEDOR SOLO EN PRUEBA', '30-11111111-1')`);
    ok(Number(pr.lastInsertRowid) > 0, "Proveedor cargado en la empresa de prueba");
    ok((await n("proveedores")) === 1, "La empresa de prueba tiene 1 proveedor");
    const raiz = ctx.raizDe(id);
    fs.mkdirSync(path.join(raiz, "facturas-pdf"), { recursive: true });
    fs.writeFileSync(path.join(raiz, "facturas-pdf", "prueba.pdf"), "x");
    ok(!fs.existsSync(path.resolve("facturas-pdf", "prueba.pdf")), "El PDF de la empresa de prueba no está en la carpeta de IT Click");
  });
  const e1 = await info.getEmpresaInfo();
  ok(e1.razonSocial === "IT CLICK VIDEO SA" && e1.cuit === "30-71475972-4", "IT Click conserva su encabezado de PDF");
  // Accesos: sin filas entra solo a la 1; con la empresa nueva y sin tocar nada, sigue en la 1
  ok(JSON.stringify(await ctx.empresasVigentes(999001)) === "[1]", "Un usuario sin accesos escritos entra solo a la empresa 1");
  await db.run(`INSERT INTO usuario_empresas (usuario_id, empresa_id) VALUES (999002, ?)`, [id]); ctx.olvidarAccesos();
  ok(JSON.stringify(await ctx.empresasVigentes(999002)) === `[${id}]`, "Un usuario con acceso solo a la empresa de prueba no ve la 1");
  await db.run(`UPDATE empresas SET activa=0 WHERE id=?`, [id]); ctx.olvidarAccesos();
  ok(JSON.stringify(await ctx.empresasVigentes(999002)) === "[1]", "Al desactivar la empresa, nadie entra a ella");
  await db.run(`UPDATE empresas SET activa=1 WHERE id=?`, [id]);
  await db.run(`DELETE FROM usuario_empresas WHERE usuario_id IN (999001, 999002)`); ctx.olvidarAccesos();
  // IT Click no cambió
  for (const t of tablas) ok((await n(t)) === antes[t], `IT Click sigue con ${antes[t]} filas en ${t}`);
  const visible = await db.get(`SELECT id FROM proveedores WHERE razon_social='PROVEEDOR SOLO EN PRUEBA'`);
  ok(!visible, "El proveedor de la empresa de prueba NO aparece en IT Click");
  ok((await n("usuarios")) === usuariosAntes, "Usuarios (globales) sin cambios");
  // Un usuario global ve la tabla de usuarios desde la empresa de prueba (siempre la maestra)
  const desde = await ctx.conEmpresa(id, async () => n("usuarios"));
  ok(desde === usuariosAntes, "Desde la empresa de prueba, los usuarios son los mismos del sistema");
  // Archivo de base propio
  ok(fs.existsSync(ctx.archivoDb(id)) && ctx.archivoDb(id) !== ctx.archivoDb(1), "La empresa de prueba tiene su propio archivo de base");
} finally {
  // Una empresa con datos no se elimina: se vacía lo cargado en la prueba y recién ahí se elimina
  await ctx.conEmpresa(id, async () => { await db.run(`DELETE FROM proveedores`); });
  await emp.eliminarEmpresaVacia(id, "prueba").then(r => console.log("Empresa de prueba eliminada; carpeta borrada ya:", r.carpetaBorrada), e => { console.log("No se pudo eliminar:", e.message); fallas++; });
}
ok(!(await db.get(`SELECT id FROM empresas WHERE id=?`, [id])), "Fila de la empresa de prueba eliminada");
console.log("(la carpeta se termina de borrar al reiniciar: correr de nuevo con --verificar-borrado)");
console.log(fallas ? `\n🔴 ${fallas} fallas` : "\n✅ Aislamiento verificado");
process.exit(fallas ? 1 : 0);
