// Punto 2: completa CBU, email y carpeta de Drive (solo campos vacíos) y da de alta los proveedores del maestro
// que no existen. Cruce por CUIT. Sin --aplicar solo muestra. Imprime el informe en Markdown.
import { db, APLICAR, hoja, EXCEL_CXP, CUENTAS_PASIVO, txt, soloDigitos, cuitFmt, norm } from './comun.mjs';

const maestro = hoja(EXCEL_CXP, 'Proveedores y Cuentas').slice(1).filter(r => txt(r[0]));
const provs = (await db.execute(
  `SELECT p.id, p.razon_social, p.nombre_en_cxp, p.cuit, p.cbu, p.alias_cbu, p.email, p.drive_carpeta, pc.codigo AS cta, d.link
   FROM proveedores p LEFT JOIN plan_cuentas pc ON pc.id=p.cuenta_contable_id
   LEFT JOIN proveedor_drive_carpetas d ON d.proveedor_id=p.id AND d.anio=2026`)).rows;

const sinQuery = u => txt(u).split('?')[0];
const dif = [], noCargado = [], altas = [];
const completados = { cbu: 0, alias: 0, email: 0, drive: 0 };

for (const [nombre, drive, , codigo, cbuX, emailX, cuitX] of maestro) {
  const cuit = soloDigitos(cuitX), cta = txt(codigo);
  let cbu = '', alias = '', email = '';
  const c = txt(cbuX);
  if (/^\d{22}$/.test(c)) cbu = c;
  else if (/^\d+$/.test(c)) noCargado.push(`${txt(nombre)}: CBU de ${c.length} dígitos (debe tener 22): ${c}`);
  else if (c) alias = c;
  const e = txt(emailX);
  const partes = e.split(/[\/;,]+/).map(x => x.trim()).filter(Boolean); // puede haber varios emails en la celda
  if (partes.length && partes.every(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))) email = partes.join(', ');
  else if (e) noCargado.push(`${txt(nombre)}: email «${e}» no es una dirección`);
  const link = txt(drive).startsWith('http') ? txt(drive) : '';

  let p = cuit.length === 11 ? provs.find(x => soloDigitos(x.cuit) === cuit) : null;
  if (!p) p = provs.find(x => norm(x.razon_social) === norm(nombre) || norm(x.nombre_en_cxp) === norm(nombre));
  if (p && cuit.length !== 11) noCargado.push(`${txt(nombre)}: sin CUIT en el maestro; se cruzó por nombre (ID ${p.id})`);

  if (!p) {
    if (cuit.length !== 11) { noCargado.push(`${txt(nombre)}: no existe en ContaFlow y no tiene CUIT: no se dio de alta`); continue; }
    let cuentaId = null;
    if (cta && !CUENTAS_PASIVO.includes(cta)) {
      cuentaId = (await db.execute({ sql: 'SELECT id FROM plan_cuentas WHERE codigo=? AND activo=1', args: [cta] })).rows[0]?.id ?? null;
    }
    altas.push(`| ${txt(nombre)} | ${cuitFmt(cuit)} | ${cuentaId ? cta : `sin cuenta (maestro: ${cta || 'vacío'})`} |`);
    if (!APLICAR) continue;
    const r = await db.execute({
      sql: `INSERT INTO proveedores (razon_social, nombre_en_cxp, cuit, cbu, alias_cbu, email, drive_carpeta, cuenta_contable_id, condicion_iva)
            VALUES (?,?,?,?,?,?,?,?,'')`,
      args: [txt(nombre), txt(nombre), cuitFmt(cuit), cbu, alias, email, link, cuentaId],
    });
    if (link) await db.execute({ sql: 'INSERT OR IGNORE INTO proveedor_drive_carpetas (proveedor_id, anio, link) VALUES (?,2026,?)', args: [r.lastInsertRowid, link] });
    continue;
  }

  const fila = (campo, actual, nuevo) => dif.push(`| ${p.id} | ${p.razon_social} | ${campo} | ${actual} | ${nuevo} |`);
  const set = {};
  if (cbu) { if (!txt(p.cbu)) { set.cbu = cbu; completados.cbu++; } else if (soloDigitos(p.cbu) !== cbu) fila('CBU', p.cbu, cbu); }
  if (alias) { if (!txt(p.alias_cbu)) { set.alias_cbu = alias; completados.alias++; } else if (txt(p.alias_cbu).toUpperCase() !== alias.toUpperCase()) fila('Alias CBU', p.alias_cbu, alias); }
  if (email) { if (!txt(p.email)) { set.email = email; completados.email++; } else if (txt(p.email).toLowerCase() !== email.toLowerCase()) fila('Email', p.email, email); }
  if (link) {
    const actual = txt(p.link) || txt(p.drive_carpeta);
    if (!actual) completados.drive++;
    else if (sinQuery(actual) !== sinQuery(link)) fila('Carpeta Drive', actual, link);
    if (!txt(p.drive_carpeta) && !actual) set.drive_carpeta = link;
    if (APLICAR && !txt(p.link) && !actual) await db.execute({ sql: 'INSERT OR IGNORE INTO proveedor_drive_carpetas (proveedor_id, anio, link) VALUES (?,2026,?)', args: [p.id, link] });
  }
  if (cta && p.cta && String(p.cta) !== cta) fila('Cuenta contable', p.cta, cta);
  const campos = Object.keys(set);
  if (APLICAR && campos.length) await db.execute({ sql: `UPDATE proveedores SET ${campos.map(k => `${k}=?`).join(', ')} WHERE id=?`, args: [...campos.map(k => set[k]), p.id] });
}

console.log(`## 11. Datos de proveedores: maestro 2026 contra ContaFlow (16/12/2026)

Campos vacíos completados: CBU ${completados.cbu}, alias ${completados.alias}, email ${completados.email}, carpeta de Drive ${completados.drive}. Altas: ${altas.length}.

### Diferencias (no se pisó nada: queda el dato de ContaFlow)

| ID | Proveedor | Campo | En ContaFlow | En el maestro |
|---:|-----------|-------|--------------|---------------|
${dif.join('\n') || '| — | sin diferencias | | | |'}

### Datos del maestro que no se cargaron o hay que revisar

${noCargado.map(x => '- ' + x).join('\n')}

### Proveedores dados de alta

| Proveedor | CUIT | Cuenta |
|-----------|------|--------|
${altas.join('\n')}
`);
