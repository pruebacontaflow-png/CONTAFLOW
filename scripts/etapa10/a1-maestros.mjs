// Bloque A.1: proveedores y clientes desde el paquete. No pisa con vacío lo cargado a mano.
import { APLICAR, db, hoja, cuitSolo, cuitFmt, norm, txt } from "./comun.mjs";
const PASIVO_PENDIENTE = ["21112", "21701"]; // las define la contadora
const nuevaCuenta = new Map((await db.all("select id,codigo from plan_cuentas")).map(c => [c.codigo, c.id]));
// ── Proveedores ──
const pr = hoja("01_Maestro_Proveedores.xlsx", "Proveedores");
const cf = await db.all("select * from proveedores");
const porCuit = new Map(cf.map(p => [cuitSolo(p.cuit), p]));
const porNombre = new Map(cf.flatMap(p => [[norm(p.razon_social), p], [norm(p.nombre_en_cxp), p]]).filter(([k]) => k));
let max = Math.max(...cf.map(p => Number(p.codigo_proveedor) || 0));
const cnt = { actualizados: 0, nuevos: 0, cuentaAsignada: 0, cuentaPendiente: 0, sinCambios: 0 };
const log = [];
for (const r of pr) {
  const cuit = cuitSolo(r.CUIT);
  let p = cuit ? porCuit.get(cuit) : null;
  if (!p) p = porNombre.get(norm(r.Razon_social)) ?? porNombre.get(norm(r.Nombre_planilla));
  const nro = txt(r.Nro_Cuenta_Tango);
  const cuentaId = nro && !PASIVO_PENDIENTE.includes(nro) ? nuevaCuenta.get(nro) : null;
  if (nro && PASIVO_PENDIENTE.includes(nro)) cnt.cuentaPendiente++;
  const campos = {
    razon_social: txt(r.Razon_social), nombre_en_cxp: txt(r.Nombre_planilla), servicio: txt(r.Servicio),
    cbu: txt(r.CBU), email: txt(r.Email), drive_carpeta: txt(r.Carpeta_Drive),
  };
  if (!p) {
    cnt.nuevos++; log.push(`NUEVO ${r.Razon_social} (${cuit || "sin CUIT"})`);
    if (APLICAR) {
      max++;
      await db.run(`INSERT INTO proveedores (razon_social,cuit,email,activo,cuenta_contable_id,nombre_en_cxp,cbu,servicio,codigo_proveedor,drive_carpeta,condicion_iva) VALUES (?,?,?,1,?,?,?,?,?,?,'')`,
        [campos.razon_social, cuit ? cuitFmt(cuit) : "SIN-CUIT-" + norm(r.Razon_social).replace(/ /g, "-"), campos.email, cuentaId ?? null, campos.nombre_en_cxp, campos.cbu, campos.servicio, String(max).padStart(4, "0"), campos.drive_carpeta]);
    }
    if (cuentaId) cnt.cuentaAsignada++;
    continue;
  }
  const set = {}; 
  for (const [k, v] of Object.entries(campos)) if (v && txt(p[k]) !== v && !(k === "razon_social" && norm(v) === norm(p[k]))) set[k] = v;
  if (cuit && !cuitSolo(p.cuit) || (cuit && /^SIN-CUIT/.test(p.cuit))) set.cuit = cuitFmt(cuit);
  if (cuentaId && Number(p.cuenta_contable_id) !== cuentaId) { set.cuenta_contable_id = cuentaId; cnt.cuentaAsignada++; }
  if (!Object.keys(set).length) { cnt.sinCambios++; continue; }
  cnt.actualizados++;
  if (set.razon_social && norm(set.razon_social) !== norm(p.razon_social)) log.push(`RAZÓN SOCIAL ${p.razon_social} → ${set.razon_social}`);
  if (APLICAR) await db.run(`UPDATE proveedores SET ${Object.keys(set).map(k => k + "=?").join(",")} WHERE id=?`, [...Object.values(set), p.id]);
}
console.log("PROVEEDORES", cnt); console.log(log.slice(0, 60).join("\n"));
// ── Clientes ──
if (APLICAR) { for (const c of ["empresas_fantasia", "proyectos"]) { try { await db.run(`ALTER TABLE clientes ADD COLUMN ${c} TEXT DEFAULT ''`); } catch {} } }
const cl = hoja("02_Maestro_Clientes.xlsx", "Clientes");
const cc = await db.all("select * from clientes");
const cPorCuit = new Map(cc.map(c => [cuitSolo(c.cuit), c]));
const cPorNombre = new Map(cc.map(c => [norm(c.razon_social), c]));
let maxC = Math.max(...cc.map(c => Number(c.codigo_cliente) || 0));
const ccnt = { nuevos: 0, actualizados: 0, alias: 0 }; const clog = [];
for (const r of cl) {
  const cuit = cuitSolo(r.CUIT);
  let c = (cuit && cPorCuit.get(cuit)) || cPorNombre.get(norm(r.Razon_social));
  if (!c && !cuit) { // alias de otro cliente de la planilla CxC
    const parecido = cl.find(x => x.CUIT && norm(x.Razon_social) === norm(r.Razon_social)); if (parecido) { ccnt.alias++; clog.push(`ALIAS ${r.Razon_social} = ${parecido.Razon_social}`); continue; }
  }
  const set = {};
  if (!c) {
    if (!cuit) { clog.push(`SIN CUIT Y SIN CLIENTE: ${r.Razon_social}`); continue; }
    ccnt.nuevos++; clog.push(`NUEVO ${r.Razon_social}`);
    if (APLICAR) { maxC++; await db.run(`INSERT INTO clientes (razon_social,cuit,activo,codigo_cliente,empresas_fantasia,proyectos) VALUES (?,?,1,?,?,?)`, [txt(r.Razon_social), cuitFmt(cuit), String(maxC).padStart(4, "0"), txt(r.Empresas_fantasia), txt(r.Proyectos)]); }
    continue;
  }
  if (cuit && (/^SIN-CUIT/.test(c.cuit) || !cuitSolo(c.cuit))) set.cuit = cuitFmt(cuit);
  if (txt(r.Empresas_fantasia) && txt(c.empresas_fantasia) !== txt(r.Empresas_fantasia)) set.empresas_fantasia = txt(r.Empresas_fantasia);
  if (txt(r.Proyectos) && txt(c.proyectos) !== txt(r.Proyectos)) set.proyectos = txt(r.Proyectos);
  if (!Object.keys(set).length) continue;
  ccnt.actualizados++; if (set.cuit) clog.push(`CUIT ${c.razon_social}: ${c.cuit} → ${set.cuit}`);
  if (APLICAR) await db.run(`UPDATE clientes SET ${Object.keys(set).map(k => k + "=?").join(",")} WHERE id=?`, [...Object.values(set), c.id]);
}
console.log("CLIENTES", ccnt); console.log(clog.join("\n"));
console.log(APLICAR ? "APLICADO" : "SIMULACIÓN (usar --aplicar)");
