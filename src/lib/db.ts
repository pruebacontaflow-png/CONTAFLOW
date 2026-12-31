import { createClient, type Client } from "@libsql/client";
import { migrarNumeracion } from "./numeracion";
import path from "path";
import fs from "fs";
import { AsyncLocalStorage } from "async_hooks";
import { archivoDb, empresaActualId, raizDe, EMPRESA_MAESTRA } from "./empresa-contexto";

// Una base por empresa (ver docs/multiempresa.md): cada archivo tiene su cliente y su inicialización de esquema.
const clientes = new Map<number, Client>();
const inicios = new Map<number, Promise<void>>();
const enInicio = new AsyncLocalStorage<Client>();

function clientePara(id: number): Client {
  let c = clientes.get(id);
  if (!c) {
    // CONTAFLOW_DB permite probar contra una copia de la base sin tocar la real (solo para la empresa 1)
    const urlPath = archivoDb(id).replace(/\\/g, "/");
    if (id !== EMPRESA_MAESTRA) fs.mkdirSync(path.dirname(archivoDb(id)), { recursive: true });
    c = createClient({ url: urlPath.startsWith("/") ? `file:${urlPath}` : `file:/${urlPath}` });
    clientes.set(id, c);
  }
  return c;
}

/** Cliente de la base que se está inicializando (solo dentro de initializeSchema). */
function getClient(): Client {
  const c = enInicio.getStore();
  if (!c) throw new Error("getClient() solo se usa mientras se crea el esquema");
  return c;
}

// Estas tablas son de todo el sistema (usuarios y empresas): siempre van a la base maestra, estés en la empresa que estés.
const TABLAS_GLOBALES = /\b(usuarios|usuario_empresas|empresas)\b/i;

async function ejecutar(sql: string, args: any[] = []) {
  const id = TABLAS_GLOBALES.test(sql) ? EMPRESA_MAESTRA : await empresaActualId();
  await ensureInit(id);
  return clientePara(id).execute({ sql, args });
}

function rowToObject(row: any, columns: string[]): Record<string, any> {
  const obj: Record<string, any> = {};
  columns.forEach((col, i) => { obj[col] = row[i]; });
  return obj;
}

export const db = {
  async get(sql: string, args: any[] = []): Promise<Record<string, any> | null> {
    const result = await ejecutar(sql, args);
    if (!result.rows.length) return null;
    return rowToObject(result.rows[0], result.columns);
  },

  async all(sql: string, args: any[] = []): Promise<Record<string, any>[]> {
    const result = await ejecutar(sql, args);
    return result.rows.map(row => rowToObject(row, result.columns));
  },

  async run(sql: string, args: any[] = []): Promise<{ lastInsertRowid: bigint | undefined; rowsAffected: number }> {
    const result = await ejecutar(sql, args);
    return { lastInsertRowid: result.lastInsertRowid, rowsAffected: result.rowsAffected };
  },

  async exec(sql: string): Promise<void> {
    const statements = sql.split(";").map(s => s.trim()).filter(s => s.length > 0);
    for (const stmt of statements) await ejecutar(stmt);
  },
};

/** Cliente crudo de la empresa activa (para código que necesita transacciones o lotes). */
export async function clienteActivo(): Promise<Client> {
  const id = await empresaActualId();
  await ensureInit(id);
  return clientePara(id);
}

/** Cierra el archivo de una empresa (para poder borrar su carpeta). */
export function cerrarEmpresa(id: number) {
  try { clientes.get(id)?.close(); } catch {}
  clientes.delete(id);
  inicios.delete(id);
}

async function ensureInit(id: number) {
  let p = inicios.get(id);
  if (!p) {
    const c = clientePara(id);
    p = enInicio.run(c, () => initializeSchema()).then(async () => {
      if (id === EMPRESA_MAESTRA) await asegurarRegistroEmpresas(c);
    }).catch((err) => { inicios.delete(id); throw err; });
    inicios.set(id, p);
  }
  await p;
}

/** Registro de empresas y accesos (en la base maestra). La empresa 1 es IT Click Video S.A. */
async function asegurarRegistroEmpresas(c: Client) {
  await c.execute(`CREATE TABLE IF NOT EXISTS empresas (
    id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, cuit TEXT NOT NULL DEFAULT '', activa INTEGER NOT NULL DEFAULT 1,
    creada_en TEXT DEFAULT (datetime('now','localtime')), creada_por TEXT DEFAULT '')`);
  await c.execute(`CREATE TABLE IF NOT EXISTS usuario_empresas (
    usuario_id INTEGER NOT NULL, empresa_id INTEGER NOT NULL, PRIMARY KEY (usuario_id, empresa_id))`);
  await c.execute(`INSERT OR IGNORE INTO empresas (id, nombre, cuit, creada_por) VALUES (1, 'IT Click Video S.A.', '30-71475972-4', 'sistema')`);
  // Empresas eliminadas: queda el registro (y su número no se reutiliza). En Windows el archivo de la base queda abierto hasta que se reinicia la aplicación,
  // así que la carpeta se termina de borrar acá, al arrancar.
  await c.execute(`CREATE TABLE IF NOT EXISTS empresas_eliminadas (
    id INTEGER PRIMARY KEY, nombre TEXT, cuit TEXT, eliminada_en TEXT DEFAULT (datetime('now','localtime')), eliminada_por TEXT DEFAULT '', carpeta_borrada INTEGER NOT NULL DEFAULT 0)`);
  const pendientes = await c.execute(`SELECT id FROM empresas_eliminadas WHERE carpeta_borrada=0 AND id<>1`);
  for (const r of pendientes.rows) {
    const id = Number(r[0]);
    try {
      fs.rmSync(raizDe(id), { recursive: true, force: true });
      await c.execute({ sql: `UPDATE empresas_eliminadas SET carpeta_borrada=1 WHERE id=?`, args: [id] });
    } catch { /* sigue pendiente: se reintenta en el próximo arranque */ }
  }
}

async function tryAlter(sql: string) {
  try { await getClient().execute(sql); } catch {}
}

async function addColumnIfMissing(table: string, definition: string) {
  const column = definition.split(" ")[0];
  const c = getClient();
  const result = await c.execute(`PRAGMA table_info(${table})`);
  if (!result.rows.some((row) => row.name === column)) {
    await c.execute(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
  }
}

async function initializeSchema() {
  const c = getClient();

  // WAL mode y timeout para concurrencia segura
  await c.execute("PRAGMA journal_mode=WAL");
  await c.execute("PRAGMA busy_timeout=5000");
  await c.execute("PRAGMA foreign_keys=ON");

  const tables = [
    `CREATE TABLE IF NOT EXISTS proveedores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      razon_social TEXT NOT NULL,
      cuit TEXT NOT NULL UNIQUE,
      categoria TEXT DEFAULT '',
      email TEXT DEFAULT '',
      telefono TEXT DEFAULT '',
      condicion_iva TEXT DEFAULT 'Responsable Inscripto',
      activo INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      razon_social TEXT NOT NULL,
      cuit TEXT NOT NULL UNIQUE,
      categoria TEXT DEFAULT '',
      email TEXT DEFAULT '',
      condicion_iva TEXT DEFAULT 'Responsable Inscripto',
      activo INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS facturas_recibidas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      proveedor_id INTEGER NOT NULL,
      tipo_comprobante TEXT NOT NULL,
      numero TEXT NOT NULL,
      fecha_emision TEXT NOT NULL,
      fecha_vencimiento TEXT NOT NULL,
      importe_neto REAL NOT NULL DEFAULT 0,
      tipo_iva TEXT NOT NULL DEFAULT '21%',
      importe_iva REAL NOT NULL DEFAULT 0,
      importe_total REAL NOT NULL DEFAULT 0,
      concepto TEXT DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'pendiente_pago',
      pdf_path TEXT DEFAULT '',
      comentario_admin TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS facturas_emitidas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_id INTEGER NOT NULL,
      tipo_comprobante TEXT NOT NULL,
      numero TEXT NOT NULL,
      fecha_emision TEXT NOT NULL,
      fecha_vencimiento TEXT NOT NULL,
      importe_neto REAL NOT NULL DEFAULT 0,
      tipo_iva TEXT NOT NULL DEFAULT '21%',
      importe_iva REAL NOT NULL DEFAULT 0,
      importe_total REAL NOT NULL DEFAULT 0,
      concepto TEXT DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'cobro_pendiente',
      pdf_path TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS cuentas_bancarias (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      banco TEXT NOT NULL,
      tipo TEXT NOT NULL DEFAULT 'Cuenta Corriente',
      moneda TEXT NOT NULL DEFAULT 'ARS',
      saldo_actual REAL NOT NULL DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS movimientos_bancarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cuenta_id INTEGER NOT NULL,
      fecha TEXT NOT NULL,
      descripcion TEXT DEFAULT '',
      saldo_anterior REAL NOT NULL DEFAULT 0,
      saldo_nuevo REAL NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS movimientos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha TEXT NOT NULL,
      descripcion TEXT DEFAULT '',
      tipo TEXT NOT NULL,
      importe REAL NOT NULL DEFAULT 0,
      cuenta_id INTEGER,
      categoria TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS vencimientos_fiscales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      descripcion TEXT NOT NULL,
      fecha_vencimiento TEXT NOT NULL,
      importe REAL DEFAULT 0,
      estado TEXT NOT NULL DEFAULT 'pendiente',
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      rol TEXT NOT NULL DEFAULT 'proveedor',
      proveedor_id INTEGER,
      activo INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
  ];

  for (const sql of tables) {
    await c.execute(sql);
  }

  // Migraciones: agregar columnas nuevas a tablas existentes sin romper datos
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN comentario_admin TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN cargada_por_proveedor INTEGER DEFAULT 0`);

  // Fase 1 — campos para ingesta automática (n8n / portal)
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN punto_venta TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN neto_gravado REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN neto_no_gravado REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN exento REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN percepcion_iva REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN percepcion_iibb REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN percepcion_otras REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN moneda TEXT DEFAULT 'ARS'`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN tipo_cambio REAL DEFAULT 1`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN cuit_emisor TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN cae TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN vencimiento_cae TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN hash_pdf TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN confianza_extraccion REAL DEFAULT 1`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN origen TEXT DEFAULT 'manual'`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN motivo_revision TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN drive_file_id TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN drive_url TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN drive_carpeta TEXT DEFAULT ''`);

  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN punto_venta TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN neto_gravado REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN neto_no_gravado REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN exento REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN percepcion_iva REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN percepcion_iibb REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN percepcion_otras REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN moneda TEXT DEFAULT 'ARS'`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN tipo_cambio REAL DEFAULT 1`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN cuit_receptor TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN cae TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN vencimiento_cae TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN hash_pdf TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN confianza_extraccion REAL DEFAULT 1`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN origen TEXT DEFAULT 'manual'`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN motivo_revision TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN drive_file_id TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN drive_url TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN drive_carpeta TEXT DEFAULT ''`);

  // Fase 2 — datos de pago visibles en el portal proveedor
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN fecha_pago TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN numero_op TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN comprobante_pago_path TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN certificado_retencion_path TEXT DEFAULT ''`);

  // Fase 3 — órdenes de pago, retenciones, cuentas corrientes
  await c.execute(`CREATE TABLE IF NOT EXISTS retenciones_config (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo TEXT NOT NULL DEFAULT 'ganancias_sicore',
    descripcion TEXT NOT NULL,
    codigo_regimen TEXT DEFAULT '',
    alicuota REAL NOT NULL DEFAULT 0,
    minimo_no_imponible REAL DEFAULT 0,
    acumula_mensual INTEGER DEFAULT 1,
    activo INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  await c.execute(`CREATE TABLE IF NOT EXISTS ordenes_pago (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proveedor_id INTEGER NOT NULL,
    fecha TEXT NOT NULL,
    numero TEXT NOT NULL,
    importe_bruto REAL NOT NULL DEFAULT 0,
    total_retenciones REAL NOT NULL DEFAULT 0,
    importe_neto REAL NOT NULL DEFAULT 0,
    cuenta_bancaria_id INTEGER,
    estado TEXT NOT NULL DEFAULT 'borrador',
    observaciones TEXT DEFAULT '',
    comprobante_path TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  await c.execute(`CREATE TABLE IF NOT EXISTS ordenes_pago_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_pago_id INTEGER NOT NULL,
    factura_id INTEGER NOT NULL,
    importe REAL NOT NULL DEFAULT 0
  )`);

  await c.execute(`CREATE TABLE IF NOT EXISTS retenciones_aplicadas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orden_pago_id INTEGER NOT NULL,
    config_id INTEGER,
    tipo TEXT NOT NULL DEFAULT '',
    descripcion TEXT NOT NULL DEFAULT '',
    codigo_regimen TEXT DEFAULT '',
    base_calculo REAL NOT NULL DEFAULT 0,
    alicuota REAL NOT NULL DEFAULT 0,
    importe REAL NOT NULL DEFAULT 0,
    certificado_numero TEXT DEFAULT ''
  )`);

  // Fase 4 — contabilidad: plan de cuentas, asientos, períodos, detalle IVA
  await c.execute(`CREATE TABLE IF NOT EXISTS plan_cuentas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'egreso',
    subtipo TEXT DEFAULT '',
    parent_id INTEGER,
    imputable INTEGER DEFAULT 1,
    activo INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  await c.execute(`CREATE TABLE IF NOT EXISTS periodos_contables (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    anio INTEGER NOT NULL,
    mes INTEGER NOT NULL,
    cerrado INTEGER DEFAULT 0,
    fecha_cierre TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(anio, mes)
  )`);

  await c.execute(`CREATE TABLE IF NOT EXISTS asientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha TEXT NOT NULL,
    descripcion TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'manual',
    referencia_id INTEGER,
    referencia_tipo TEXT DEFAULT '',
    anio INTEGER NOT NULL,
    mes INTEGER NOT NULL,
    estado TEXT NOT NULL DEFAULT 'confirmado',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  await c.execute(`CREATE TABLE IF NOT EXISTS asientos_lineas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    asiento_id INTEGER NOT NULL,
    cuenta_id INTEGER NOT NULL,
    descripcion TEXT DEFAULT '',
    debe REAL NOT NULL DEFAULT 0,
    haber REAL NOT NULL DEFAULT 0
  )`);

  await c.execute(`CREATE TABLE IF NOT EXISTS facturas_iva_detalle (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    factura_id INTEGER NOT NULL,
    tabla TEXT NOT NULL DEFAULT 'recibidas',
    alicuota TEXT NOT NULL,
    base_imponible REAL NOT NULL DEFAULT 0,
    importe REAL NOT NULL DEFAULT 0
  )`);

  await c.execute(`CREATE TABLE IF NOT EXISTS parametros (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL,
    descripcion TEXT DEFAULT ''
  )`);

  // Seed plan de cuentas (solo si vacío)
  const countPC = await c.execute(`SELECT COUNT(*) as n FROM plan_cuentas`);
  if (Number(countPC.rows[0]?.[0] ?? 0) === 0) {
    const cuentas = [
      // tipo, codigo, nombre, imputable, parent_codigo
      ["activo",     "1",       "Activo",                           0, null],
      ["activo",     "1.1",     "Activo Corriente",                 0, "1"],
      ["activo",     "1.1.01",  "Caja",                             1, "1.1"],
      ["activo",     "1.1.02",  "Banco cuenta corriente",           1, "1.1"],
      ["activo",     "1.1.03",  "Créditos por ventas",              1, "1.1"],
      ["activo",     "1.1.04",  "IVA Crédito Fiscal",               1, "1.1"],
      ["activo",     "1.1.05",  "Anticipos a proveedores",          1, "1.1"],
      ["activo",     "1.2",     "Activo No Corriente",              0, "1"],
      ["activo",     "1.2.01",  "Bienes de Uso",                    1, "1.2"],
      ["pasivo",     "2",       "Pasivo",                           0, null],
      ["pasivo",     "2.1",     "Pasivo Corriente",                 0, "2"],
      ["pasivo",     "2.1.01",  "Proveedores",                      1, "2.1"],
      ["pasivo",     "2.1.02",  "IVA Débito Fiscal",                1, "2.1"],
      ["pasivo",     "2.1.03",  "Retenciones a depositar",          1, "2.1"],
      ["pasivo",     "2.1.04",  "Sueldos a pagar",                  1, "2.1"],
      ["pasivo",     "2.1.05",  "Cargas sociales a pagar",          1, "2.1"],
      ["patrimonio", "3",       "Patrimonio Neto",                  0, null],
      ["patrimonio", "3.1.01",  "Capital social",                   1, "3"],
      ["patrimonio", "3.1.02",  "Resultados no asignados",          1, "3"],
      ["ingreso",    "4",       "Ingresos",                         0, null],
      ["ingreso",    "4.1",     "Ingresos por ventas",              0, "4"],
      ["ingreso",    "4.1.01",  "Ventas de servicios",              1, "4.1"],
      ["ingreso",    "4.1.02",  "Ventas de bienes",                 1, "4.1"],
      ["egreso",     "5",       "Egresos",                          0, null],
      ["egreso",     "5.1",     "Gastos operativos",                0, "5"],
      ["egreso",     "5.1.01",  "Gastos generales",                 1, "5.1"],
      ["egreso",     "5.1.02",  "Servicios (luz, gas, telefonía)",  1, "5.1"],
      ["egreso",     "5.1.03",  "Honorarios",                       1, "5.1"],
      ["egreso",     "5.1.04",  "Sueldos y cargas sociales",        1, "5.1"],
      ["egreso",     "5.1.05",  "Alquileres",                       1, "5.1"],
      ["egreso",     "5.2",     "Gastos financieros",               0, "5"],
      ["egreso",     "5.2.01",  "Gastos bancarios",                 1, "5.2"],
      ["egreso",     "5.2.02",  "Intereses",                        1, "5.2"],
    ];
    // First pass: insert without parent_id
    for (const [tipo, codigo, nombre, imputable] of cuentas) {
      await c.execute({
        sql: `INSERT OR IGNORE INTO plan_cuentas (tipo,codigo,nombre,imputable) VALUES (?,?,?,?)`,
        args: [tipo, codigo, nombre, imputable],
      });
    }
    // Second pass: set parent_id
    for (const [, codigo, , , parentCodigo] of cuentas) {
      if (parentCodigo) {
        await c.execute({
          sql: `UPDATE plan_cuentas SET parent_id=(SELECT id FROM plan_cuentas WHERE codigo=?) WHERE codigo=?`,
          args: [parentCodigo, codigo],
        });
      }
    }
  }

  // Seed parametros (solo si vacío)
  const countP = await c.execute(`SELECT COUNT(*) as n FROM parametros`);
  if (Number(countP.rows[0]?.[0] ?? 0) === 0) {
    const params = [
      ["cuenta_gastos_default",    "5.1.01", "Código de cuenta para gastos generales"],
      ["cuenta_iva_credito",       "1.1.04", "Código de cuenta IVA Crédito Fiscal"],
      ["cuenta_proveedores",       "2.1.01", "Código de cuenta Proveedores"],
      ["cuenta_banco_default",     "1.1.02", "Código de cuenta banco por defecto"],
      ["cuenta_retenciones_pagar", "2.1.03", "Código de cuenta Retenciones a depositar"],
      ["cuenta_iva_debito",        "2.1.02", "Código de cuenta IVA Débito Fiscal"],
      ["cuenta_ventas_default",    "4.1.01", "Código de cuenta ventas por defecto"],
      ["cuenta_creditos_clientes", "1.1.03", "Código de cuenta Créditos por ventas"],
    ];
    for (const [clave, valor, descripcion] of params) {
      await c.execute({
        sql: `INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES (?,?,?)`,
        args: [clave, valor, descripcion],
      });
    }
  }

  // Agregar parámetro nuevo si no existe (para DBs existentes)
  await c.execute(`INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES ('cuenta_creditos_clientes','1.1.03','Código de cuenta Créditos por ventas')`);


  // Fase 5 — extractos bancarios, conciliación, reglas clasificación
  await tryAlter(`ALTER TABLE periodos_contables ADD COLUMN cerrado_por TEXT DEFAULT ''`);

  await c.execute(`CREATE TABLE IF NOT EXISTS extractos_bancarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cuenta_bancaria_id INTEGER NOT NULL,
    fecha_desde TEXT NOT NULL,
    fecha_hasta TEXT NOT NULL,
    saldo_inicial REAL NOT NULL DEFAULT 0,
    saldo_final REAL NOT NULL DEFAULT 0,
    total_debitos REAL NOT NULL DEFAULT 0,
    total_creditos REAL NOT NULL DEFAULT 0,
    cantidad_lineas INTEGER DEFAULT 0,
    nombre_archivo TEXT DEFAULT '',
    observaciones TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  await c.execute(`CREATE TABLE IF NOT EXISTS extractos_lineas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    extracto_id INTEGER NOT NULL,
    fecha TEXT NOT NULL,
    descripcion TEXT NOT NULL,
    referencia TEXT DEFAULT '',
    debito REAL DEFAULT 0,
    credito REAL DEFAULT 0,
    saldo REAL DEFAULT 0,
    categoria TEXT DEFAULT '',
    cuenta_contable_id INTEGER,
    conciliado INTEGER DEFAULT 0,
    referencia_tipo TEXT DEFAULT '',
    referencia_id INTEGER,
    observaciones TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  await c.execute(`CREATE TABLE IF NOT EXISTS reglas_clasificacion (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    patron TEXT NOT NULL,
    tipo_match TEXT DEFAULT 'contiene',
    categoria TEXT DEFAULT '',
    cuenta_contable_id INTEGER,
    descripcion_reemplazo TEXT DEFAULT '',
    activo INTEGER DEFAULT 1,
    prioridad INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  // Bloque A — columnas adicionales y tabla de auditoría
  await tryAlter(`ALTER TABLE extractos_bancarios ADD COLUMN hash_archivo TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE cuentas_bancarias ADD COLUMN config_columnas TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE ordenes_pago ADD COLUMN concepto TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE ordenes_pago ADD COLUMN es_anticipo INTEGER DEFAULT 0`);

  await c.execute(`CREATE TABLE IF NOT EXISTS auditoria (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario TEXT NOT NULL,
    fecha TEXT DEFAULT (datetime('now')),
    accion TEXT NOT NULL,
    entidad_tipo TEXT NOT NULL,
    entidad_id INTEGER,
    valor_anterior TEXT DEFAULT '',
    valor_nuevo TEXT DEFAULT '',
    ip TEXT DEFAULT ''
  )`);

  // Bloque B — desactivar usuarios con rol proveedor (portal eliminado)
  await c.execute(`UPDATE usuarios SET activo=0 WHERE rol='proveedor'`);

  // Bloque C — historial de sincronización con Google Drive
  await c.execute(`CREATE TABLE IF NOT EXISTS drive_sync_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha TEXT DEFAULT (datetime('now')),
    carpeta_id TEXT DEFAULT '',
    carpeta_nombre TEXT DEFAULT '',
    archivos_encontrados INTEGER DEFAULT 0,
    archivos_procesados INTEGER DEFAULT 0,
    archivos_duplicados INTEGER DEFAULT 0,
    archivos_error INTEGER DEFAULT 0,
    duracion_ms INTEGER DEFAULT 0,
    estado TEXT DEFAULT 'ok',
    detalle TEXT DEFAULT '',
    iniciado_por TEXT DEFAULT 'sistema'
  )`);

  // Bloque C — tabla de ingesta pendiente (procesada por el script standalone)
  await c.execute(`CREATE TABLE IF NOT EXISTS ingesta_pendiente (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drive_file_id TEXT UNIQUE,
    drive_carpeta TEXT DEFAULT '',
    archivo_nombre TEXT DEFAULT '',
    datos_json TEXT DEFAULT '{}',
    estado TEXT DEFAULT 'pendiente',
    creado_en TEXT DEFAULT (datetime('now'))
  )`);

  // ── BLOQUE A ──────────────────────────────────────────────────────────────

  // A1 — nc_imputa_id ya existe; negamos NCs en facturas_recibidas y emitidas
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN nc_imputa_id INTEGER DEFAULT NULL`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN nc_imputa_id INTEGER DEFAULT NULL`);
  // Marcar NCs como negativas si aún son positivas
  await c.execute(`UPDATE facturas_recibidas SET importe_neto = -ABS(importe_neto), importe_iva = -ABS(importe_iva), importe_total = -ABS(importe_total) WHERE tipo_comprobante LIKE 'Nota de Cr%' AND importe_total > 0`);
  await c.execute(`UPDATE facturas_emitidas SET importe_neto = -ABS(importe_neto), importe_iva = -ABS(importe_iva), importe_total = -ABS(importe_total) WHERE tipo_comprobante LIKE 'Nota de Cr%' AND importe_total > 0`);

  // A3 — proveedor_drive_carpetas (carpeta Drive por proveedor y año)
  await c.execute(`CREATE TABLE IF NOT EXISTS proveedor_drive_carpetas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proveedor_id INTEGER NOT NULL,
    anio INTEGER NOT NULL,
    link TEXT NOT NULL DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(proveedor_id, anio)
  )`);
  // Columnas adicionales en proveedores
  await tryAlter(`ALTER TABLE proveedores ADD COLUMN banco TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE proveedores ADD COLUMN categoria_arca TEXT DEFAULT ''`);
  // Etapa 10: empresas fantasía y proyectos de cada cliente (paquete 2024-2026)
  await tryAlter(`ALTER TABLE clientes ADD COLUMN empresas_fantasia TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE clientes ADD COLUMN proyectos TEXT DEFAULT ''`);

  // A4 — tabla comerciales
  await c.execute(`CREATE TABLE IF NOT EXISTS comerciales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    proveedor_id INTEGER,
    zona TEXT DEFAULT '',
    activo INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  // A6 — inversiones
  await c.execute(`CREATE TABLE IF NOT EXISTS inversiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'plazo_fijo',
    entidad TEXT DEFAULT '',
    moneda TEXT DEFAULT 'ARS',
    saldo_actual REAL DEFAULT 0,
    tasa_nominal REAL DEFAULT 0,
    fecha_inicio TEXT DEFAULT '',
    fecha_vencimiento TEXT DEFAULT '',
    estado TEXT DEFAULT 'activa',
    observaciones TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )`);
  await c.execute(`CREATE TABLE IF NOT EXISTS inversion_movimientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inversion_id INTEGER NOT NULL,
    fecha TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'deposito',
    importe REAL NOT NULL DEFAULT 0,
    descripcion TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  // A7 — productos y stock
  await c.execute(`CREATE TABLE IF NOT EXISTS productos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT UNIQUE,
    nombre TEXT NOT NULL,
    unidad TEXT DEFAULT 'unidad',
    stock_actual REAL DEFAULT 0,
    stock_minimo REAL DEFAULT 0,
    observaciones TEXT DEFAULT '',
    activo INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  )`);
  await c.execute(`CREATE TABLE IF NOT EXISTS stock_movimientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    producto_id INTEGER NOT NULL,
    fecha TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'egreso',
    cantidad REAL NOT NULL DEFAULT 0,
    stock_resultante REAL DEFAULT 0,
    destino TEXT DEFAULT '',
    observaciones TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  // A8 — fondo fijo multicaja
  await c.execute(`CREATE TABLE IF NOT EXISTS fondo_fijo_cajas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    moneda TEXT NOT NULL DEFAULT 'ARS',
    responsable TEXT DEFAULT '',
    saldo_actual REAL DEFAULT 0,
    activa INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  )`);
  // Saldo inicial de cada caja y desde qué fecha rige (lo carga el usuario desde la pantalla de Fondo Fijo)
  await tryAlter(`ALTER TABLE fondo_fijo_cajas ADD COLUMN saldo_inicial REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE fondo_fijo_cajas ADD COLUMN fecha_saldo_inicial TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE fondo_fijo_movimientos ADD COLUMN caja_id INTEGER DEFAULT NULL`);
  await tryAlter(`ALTER TABLE fondo_fijo_movimientos ADD COLUMN proyecto TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE fondo_fijo_movimientos ADD COLUMN area TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE fondo_fijo_movimientos ADD COLUMN moneda TEXT DEFAULT 'ARS'`);
  await tryAlter(`ALTER TABLE fondo_fijo_movimientos ADD COLUMN comprobante_numero TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE fondo_fijo_movimientos ADD COLUMN es_reposicion INTEGER DEFAULT 0`);
  await tryAlter(`ALTER TABLE fondo_fijo_movimientos ADD COLUMN op_id INTEGER DEFAULT NULL`);

  // ── BLOQUE B ──────────────────────────────────────────────────────────────

  // B15 — chequeras (SAP-style checkbook management)
  await c.execute(`CREATE TABLE IF NOT EXISTS chequeras (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL DEFAULT '',
    banco TEXT NOT NULL DEFAULT '',
    id_cuenta TEXT NOT NULL DEFAULT '',
    sociedad TEXT NOT NULL DEFAULT 'IT Click Video',
    activo INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  await c.execute(`CREATE TABLE IF NOT EXISTS chequera_intervalos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chequera_id INTEGER NOT NULL,
    numero_remesa INTEGER NOT NULL DEFAULT 1,
    numero_desde TEXT NOT NULL DEFAULT '',
    numero_hasta TEXT NOT NULL DEFAULT '',
    info_breve TEXT DEFAULT '',
    fecha_compra TEXT DEFAULT '',
    no_secuencial INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  await c.execute(`CREATE TABLE IF NOT EXISTS cheques_emitidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chequera_id INTEGER NOT NULL,
    intervalo_id INTEGER,
    numero TEXT NOT NULL,
    fecha_emision TEXT NOT NULL,
    fecha_vencimiento TEXT DEFAULT '',
    beneficiario TEXT DEFAULT '',
    importe REAL NOT NULL DEFAULT 0,
    moneda TEXT DEFAULT 'ARS',
    estado TEXT DEFAULT 'en_cartera',
    op_id INTEGER,
    observaciones TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  // B20 — flag prioritario en lotes_pago
  // Las instalaciones nuevas no pasan por las migraciones manuales del Bloque 1.
  await c.execute(`CREATE TABLE IF NOT EXISTS lotes_pago (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    fecha TEXT NOT NULL,
    estado TEXT DEFAULT 'borrador',
    creado_por TEXT DEFAULT '',
    total REAL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);
  await c.execute(`CREATE TABLE IF NOT EXISTS lotes_pago_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lote_id INTEGER NOT NULL,
    factura_id INTEGER,
    importe REAL DEFAULT 0,
    descripcion TEXT DEFAULT ''
  )`);
  await addColumnIfMissing("lotes_pago_items", "proveedor TEXT DEFAULT ''");
  await addColumnIfMissing("lotes_pago_items", "comprobante TEXT DEFAULT ''");
  await addColumnIfMissing("lotes_pago_items", "cbu TEXT DEFAULT ''");
  await addColumnIfMissing("lotes_pago_items", "cuit TEXT DEFAULT ''");
  await addColumnIfMissing("lotes_pago_items", "fecha_factura TEXT DEFAULT ''");
  await tryAlter(`ALTER TABLE lotes_pago ADD COLUMN prioritario INTEGER DEFAULT 0`);

  // ── BLOQUE C ──────────────────────────────────────────────────────────────

  // C.1 — columnas adicionales en acuerdos_comerciales para datos de los docs
  await tryAlter(`ALTER TABLE acuerdos_comerciales ADD COLUMN nro_oc TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE acuerdos_comerciales ADD COLUMN campania TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE acuerdos_comerciales ADD COLUMN precio_texto TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE acuerdos_comerciales ADD COLUMN modalidad TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE acuerdos_comerciales ADD COLUMN forma_pago TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE acuerdos_comerciales ADD COLUMN plazo_pago TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE acuerdos_comerciales ADD COLUMN contacto TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE acuerdos_comerciales ADD COLUMN archivo_word TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE acuerdos_comerciales ADD COLUMN importe_canje REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE acuerdos_comerciales ADD COLUMN cliente_original TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE acuerdos_comerciales ADD COLUMN comercial_id INTEGER DEFAULT NULL`);

  // C.2 — columnas adicionales en comisiones y tabla de tramos
  await tryAlter(`ALTER TABLE comisiones ADD COLUMN factura_id INTEGER DEFAULT NULL`);
  await tryAlter(`ALTER TABLE comisiones ADD COLUMN coincide_factura INTEGER DEFAULT NULL`);
  await tryAlter(`ALTER TABLE comisiones ADD COLUMN pct_cumplimiento REAL DEFAULT NULL`);
  await tryAlter(`ALTER TABLE comisiones ADD COLUMN pct_comision REAL DEFAULT NULL`);
  await c.execute(`CREATE TABLE IF NOT EXISTS comisiones_config (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    descripcion TEXT NOT NULL DEFAULT '',
    pct_comision REAL NOT NULL DEFAULT 0.10,
    reparto_igual INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  )`);
  await tryAlter(`ALTER TABLE comisiones_config ADD COLUMN vigente_desde TEXT DEFAULT NULL`); // reglas por fecha (YYYY-MM)
  await c.execute(`CREATE TABLE IF NOT EXISTS comisiones_tramos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pct_cumplimiento_min REAL NOT NULL,
    pct_cumplimiento_max REAL NOT NULL,
    pct_aplicar REAL NOT NULL,
    notas TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )`);
  await c.execute(`CREATE TABLE IF NOT EXISTS presupuesto_comercial (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER,
    cliente_nombre TEXT DEFAULT '',
    periodo TEXT NOT NULL,
    ingresos_proyectados REAL DEFAULT 0,
    ingresos_reales REAL DEFAULT 0,
    gastos_comerciales REAL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);
  await addColumnIfMissing("presupuesto_comercial", "origen TEXT NOT NULL DEFAULT ''"); // de qué carga viene (permite deshacerla)

  // C.3 — tipo retiro_prestamo en fondo_fijo (ya existe la tabla, solo verificar)
  await tryAlter(`ALTER TABLE fondo_fijo_movimientos ADD COLUMN es_retiro_prestamo INTEGER DEFAULT 0`);

  // C.5 — columnas adicionales en viaticos para rendiciones
  await tryAlter(`ALTER TABLE viaticos ADD COLUMN archivo_adjunto TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE viaticos ADD COLUMN año INTEGER DEFAULT NULL`);
  await tryAlter(`ALTER TABLE viaticos ADD COLUMN mes INTEGER DEFAULT NULL`);
  await tryAlter(`ALTER TABLE viaticos ADD COLUMN medio_pago TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE viaticos ADD COLUMN caja_mov_id INTEGER DEFAULT NULL`);
  await tryAlter(`ALTER TABLE viaticos ADD COLUMN extracto_linea_id INTEGER DEFAULT NULL`);

  // B.11 — OP ligada a la rendición (OPE para efectivo, OP normal para transferencia)
  await tryAlter(`ALTER TABLE viaticos ADD COLUMN op_rendicion_id INTEGER DEFAULT NULL`);

  // B.9 — Lote de pagos: fecha de pago separada de fecha de creación; OP por ítem al ejecutar
  await tryAlter(`ALTER TABLE lotes_pago ADD COLUMN fecha_pago TEXT DEFAULT NULL`);
  await tryAlter(`ALTER TABLE lotes_pago_items ADD COLUMN op_id INTEGER DEFAULT NULL`);

  // Impuestos: columnas adicionales de DDJJ (PDF, organismo, saldo a favor)
  await tryAlter(`ALTER TABLE declaraciones_juradas ADD COLUMN archivo_path TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE declaraciones_juradas ADD COLUMN organismo TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE declaraciones_juradas ADD COLUMN fecha_presentacion TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE declaraciones_juradas ADD COLUMN fecha_vencimiento TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE declaraciones_juradas ADD COLUMN saldo_a_favor REAL DEFAULT NULL`);
  await tryAlter(`ALTER TABLE declaraciones_juradas ADD COLUMN origen TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE declaraciones_juradas ADD COLUMN importe_determinado REAL DEFAULT NULL`);
  await tryAlter(`ALTER TABLE declaraciones_juradas ADD COLUMN adjuntos TEXT DEFAULT ''`);

  // Diferencias a conciliar contra ARCA (CxP / CxC vs Mis Comprobantes)
  await c.execute(`CREATE TABLE IF NOT EXISTS diferencias_arca (
    id INTEGER PRIMARY KEY AUTOINCREMENT, libro TEXT, tipo_diferencia TEXT, fecha TEXT, cuit TEXT, contraparte TEXT,
    comprobante TEXT, valor_sistema TEXT, valor_arca TEXT, importe_sistema REAL, importe_arca REAL, diferencia REAL,
    factura_id INTEGER, detalle TEXT, estado TEXT DEFAULT 'pendiente', resolucion TEXT, resuelto_por TEXT, resuelto_at TEXT,
    periodo TEXT DEFAULT '2025'
  )`);

  // BLOQUE A etapa 6 — cuentas no operativas del flujo de caja (configurables)
  await c.execute(`CREATE TABLE IF NOT EXISTS cuentas_excluidas_dashboard (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cuenta_tango TEXT NOT NULL UNIQUE,
    descripcion TEXT DEFAULT '',
    activa INTEGER DEFAULT 1
  )`);
  await c.execute(`INSERT OR IGNORE INTO cuentas_excluidas_dashboard (cuenta_tango, descripcion) VALUES ('11475', 'Préstamos')`);
  await c.execute(`INSERT OR IGNORE INTO cuentas_excluidas_dashboard (cuenta_tango, descripcion) VALUES ('11485', 'Cuenta particular LJ')`);
  await c.execute(`INSERT OR IGNORE INTO cuentas_excluidas_dashboard (cuenta_tango, descripcion) VALUES ('11404', 'Anticipos LJ')`);

  // Datos iniciales de retenciones_config (solo si la tabla está vacía)
  const countRet = await c.execute(`SELECT COUNT(*) as n FROM retenciones_config`);
  const n = countRet.rows[0]?.[0];
  if (!n || Number(n) === 0) {
    const semilla = [
      ["ganancias_sicore", "Ganancias - Servicios (RG 830)",           "067", 0.06,   0,       1],
      ["ganancias_sicore", "Ganancias - Locaciones y prestaciones (RG 830)", "217", 0.03, 0, 1],
      ["ganancias_sicore", "Ganancias - Compras (RG 830)",             "001", 0.03,   0,       1],
      ["iibb_agip",        "IIBB AGIP - Ciudad de Buenos Aires",       "",    0.025,  0,       0],
      ["iibb_arba",        "IIBB ARBA - Provincia de Buenos Aires",    "",    0.015,  0,       0],
    ];
    for (const [tipo, desc, cod, alic, mni, acum] of semilla) {
      await c.execute({
        sql: `INSERT INTO retenciones_config (tipo,descripcion,codigo_regimen,alicuota,minimo_no_imponible,acumula_mensual) VALUES (?,?,?,?,?,?)`,
        args: [tipo, desc, cod, alic, mni, acum],
      });
    }
  }

  // Punto 0 (etapa 6b) — Solo somos agentes de Ganancias RG 830, no de IIBB (confirmado contadora 22-11-2026)
  await c.execute(`UPDATE retenciones_config SET activo=0 WHERE tipo IN ('iibb_agip','iibb_arba')`);
  await c.execute(`UPDATE retenciones_config SET activo=0 WHERE codigo_regimen IN ('067','217','001') AND tipo='ganancias_sicore'`);
  // Régimen real: 094 Locaciones de obra y/o servicios, 2%, MNI $67.170 acumulado por proveedor y mes
  await c.execute(`INSERT OR IGNORE INTO retenciones_config
    (id,tipo,descripcion,codigo_regimen,alicuota,minimo_no_imponible,acumula_mensual,activo)
    VALUES (6,'ganancias_sicore','Ganancias - Locaciones de obra y/o servicios (RG 830 reg. 094)','094',0.02,67170,1,1)`);

  // Punto 0.5 — campos impositivos en proveedores y certificado de exclusión de Ganancias
  await tryAlter(`ALTER TABLE proveedores ADD COLUMN condicion_ganancias TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE proveedores ADD COLUMN nro_iibb TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE proveedores ADD COLUMN jurisdiccion_iibb TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE proveedores ADD COLUMN exento_ganancias INTEGER DEFAULT 0`);
  await tryAlter(`ALTER TABLE proveedores ADD COLUMN exento_iibb INTEGER DEFAULT 0`);
  await tryAlter(`ALTER TABLE proveedores ADD COLUMN exclusion_ganancias_cert TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE proveedores ADD COLUMN exclusion_ganancias_pct REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE proveedores ADD COLUMN exclusion_ganancias_desde TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE proveedores ADD COLUMN exclusion_ganancias_hasta TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE proveedores ADD COLUMN exclusion_ganancias_pdf TEXT DEFAULT ''`);

  // Punto 1.1 (etapa 7) — corregir OPs creadas por error con estado 'pagado' (debe ser 'pagada')
  await c.execute(`UPDATE ordenes_pago SET estado='pagada' WHERE estado='pagado'`);

  // Punto 2 (etapa 7) — lote de pagos: campos nuevos
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN pendiente_conciliar INTEGER DEFAULT 0`);
  await tryAlter(`ALTER TABLE lotes_pago_items ADD COLUMN proveedor_id INTEGER`);
  // Ítem que paga un saldo sobre el que ya se retuvo (p. ej. devolución de una retención de más)
  await tryAlter(`ALTER TABLE lotes_pago_items ADD COLUMN sin_retencion INTEGER DEFAULT 0`);
  await tryAlter(`ALTER TABLE lotes_pago ADD COLUMN aprobado_por TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE lotes_pago ADD COLUMN aprobado_en TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE lotes_pago ADD COLUMN enviado_a_aprobar_por TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE lotes_pago ADD COLUMN enviado_a_aprobar_en TEXT DEFAULT ''`);

  // Punto 3 (etapa 7) — tesorería: datos de cuenta bancaria y asiento de conciliación
  await tryAlter(`ALTER TABLE cuentas_bancarias ADD COLUMN numero_cuenta TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE cuentas_bancarias ADD COLUMN cbu TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE cuentas_bancarias ADD COLUMN alias TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE cuentas_bancarias ADD COLUMN cuenta_contable_id INTEGER DEFAULT NULL`);
  await tryAlter(`ALTER TABLE extractos_lineas ADD COLUMN asiento_id INTEGER DEFAULT NULL`);
  await tryAlter(`ALTER TABLE extractos_lineas ADD COLUMN creado_por TEXT DEFAULT ''`);

  // Punto 6 (etapa 7) — periodo_contable en facturas (AAAA-MM)
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN periodo_contable TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN periodo_contable TEXT DEFAULT ''`);
  // Para facturas sin periodo_contable: setear a partir de fecha_emision
  await c.execute(`UPDATE facturas_recibidas SET periodo_contable = substr(fecha_emision,1,7) WHERE periodo_contable = '' AND fecha_emision != ''`);
  await c.execute(`UPDATE facturas_emitidas SET periodo_contable = substr(fecha_emision,1,7) WHERE periodo_contable = '' AND fecha_emision != ''`);

  // Punto 6 — nro_certificado_retencion en retenciones_aplicadas (para Excel contadora)
  await tryAlter(`ALTER TABLE retenciones_aplicadas ADD COLUMN nro_certificado TEXT DEFAULT ''`);

  // Punto 7 (etapa 7) — recibos de cobro
  await c.execute(`CREATE TABLE IF NOT EXISTS recibos_cobro (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    numero TEXT NOT NULL,
    fecha TEXT NOT NULL,
    cliente_id INTEGER NOT NULL,
    importe REAL NOT NULL DEFAULT 0,
    concepto TEXT DEFAULT '',
    medio_cobro TEXT DEFAULT 'transferencia',
    cuenta_bancaria_id INTEGER DEFAULT NULL,
    asiento_id INTEGER DEFAULT NULL,
    creado_por TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);
  await c.execute(`CREATE TABLE IF NOT EXISTS recibos_cobro_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recibo_id INTEGER NOT NULL,
    factura_id INTEGER NOT NULL,
    importe REAL NOT NULL DEFAULT 0
  )`);

  // Punto 7 — tipo de cambio (Banco Nación promedio)
  await c.execute(`CREATE TABLE IF NOT EXISTS tipo_cambio (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha TEXT NOT NULL UNIQUE,
    moneda TEXT NOT NULL DEFAULT 'USD',
    compra REAL NOT NULL DEFAULT 0,
    venta REAL NOT NULL DEFAULT 0,
    promedio REAL GENERATED ALWAYS AS ((compra + venta) / 2) VIRTUAL,
    fuente TEXT DEFAULT 'manual',
    creado_por TEXT DEFAULT ''
  )`);

  // Etapa 8: una cotización por fecha y moneda, con quién la modificó (la tabla vieja era única por fecha)
  const tcSql = String((await c.execute(`SELECT sql FROM sqlite_master WHERE name='tipo_cambio'`)).rows[0]?.sql ?? '');
  const tcFilas = Number((await c.execute(`SELECT COUNT(*) AS n FROM tipo_cambio`)).rows[0].n);
  if (!tcSql.includes('UNIQUE(fecha, moneda)') && tcFilas === 0) {
    await c.execute(`DROP TABLE tipo_cambio`);
    await c.execute(`CREATE TABLE tipo_cambio (
      id INTEGER PRIMARY KEY AUTOINCREMENT, fecha TEXT NOT NULL, moneda TEXT NOT NULL DEFAULT 'USD',
      compra REAL NOT NULL DEFAULT 0, venta REAL NOT NULL DEFAULT 0,
      promedio REAL GENERATED ALWAYS AS ((compra + venta) / 2) VIRTUAL,
      fuente TEXT DEFAULT 'manual', creado_por TEXT DEFAULT '', usar TEXT DEFAULT 'venta',
      modificado_por TEXT DEFAULT '', modificado_en TEXT DEFAULT '', UNIQUE(fecha, moneda))`);
  }

  // Punto 7 — plazo de cobro por cliente (días de crédito acordados)
  await tryAlter(`ALTER TABLE clientes ADD COLUMN plazo_dias INTEGER DEFAULT 30`);

  // Punto 3 (review) — permisos granulares por usuario
  // permisos: JSON array, e.g. ["armar_lotes","aprobar_lotes"]
  // admin tiene todos los permisos automáticamente (no se almacena en la columna)
  // contador tiene solo lectura (sin permisos de lotes aunque se configuren)
  await tryAlter(`ALTER TABLE usuarios ADD COLUMN permisos TEXT DEFAULT '[]'`);

  // Apariencia de pantalla por usuario: 'claro' | 'oscuro' | 'auto' (modo claro/oscuro)
  await tryAlter(`ALTER TABLE usuarios ADD COLUMN tema TEXT DEFAULT 'claro'`);

  // Punto 5 (review) — tarjetas corporativas (modo manual)
  await c.execute(`CREATE TABLE IF NOT EXISTS tarjetas_corporativas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    titular TEXT NOT NULL,
    numero_ultimos4 TEXT DEFAULT '',
    banco_emisor TEXT DEFAULT '',
    limite_mensual REAL DEFAULT 0,
    activa INTEGER DEFAULT 1,
    notas TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);
  // Otra migración anterior ya había creado esta tabla con banco/limite/moneda: el CREATE IF NOT EXISTS de arriba
  // no la modifica y /api/tarjetas fallaba con 'no column named banco_emisor'. Se agregan las columnas que faltan.
  await tryAlter(`ALTER TABLE tarjetas_corporativas ADD COLUMN banco_emisor TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE tarjetas_corporativas ADD COLUMN limite_mensual REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE tarjetas_corporativas ADD COLUMN notas TEXT DEFAULT ''`);

  // Liquidación borrador de impuestos (IVA, SICORE, IIBB CM): copias guardadas, siempre en borrador hasta que la contadora valide
  await c.execute(`CREATE TABLE IF NOT EXISTS liquidaciones_impuestos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    impuesto TEXT NOT NULL,
    periodo TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'borrador',
    resultado REAL DEFAULT 0,
    datos TEXT DEFAULT '',
    creado_por TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);
  // Jurisdicción de cada venta (asignación directa, art. 14 CM): 'CABA' | 'BA' | '' (sin asignar)
  await tryAlter(`ALTER TABLE facturas_emitidas ADD COLUMN jurisdiccion TEXT DEFAULT ''`);
  // Alícuotas de IIBB: CABA 3% indicada por la contadora; Buenos Aires queda vacía hasta que la confirme
  await c.execute(`INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES ('iibb_alicuota_caba','0.03','Alícuota IIBB CABA (fracción: 0.03 = 3%)')`);
  await c.execute(`INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES ('iibb_alicuota_ba','','Alícuota IIBB Buenos Aires (fracción). Vacía hasta que la confirme la contadora')`);

  // ── Etapa 8: ningún asiento se borra; se corrige con un asiento de reverso ──
  await tryAlter(`ALTER TABLE asientos ADD COLUMN reversa_de INTEGER`);      // en el reverso: asiento que anula
  await tryAlter(`ALTER TABLE asientos ADD COLUMN reversado_por INTEGER`);   // en el original: su reverso
  await tryAlter(`ALTER TABLE asientos ADD COLUMN motivo_reverso TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE asientos ADD COLUMN creado_por TEXT DEFAULT ''`);
  // OPs: medio de pago, caja y rastro de edición/anulación
  await tryAlter(`ALTER TABLE ordenes_pago ADD COLUMN medio_pago TEXT DEFAULT 'transferencia'`);
  await tryAlter(`ALTER TABLE ordenes_pago ADD COLUMN caja_id INTEGER`);
  await tryAlter(`ALTER TABLE ordenes_pago ADD COLUMN editada_por TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE ordenes_pago ADD COLUMN editada_en TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE ordenes_pago ADD COLUMN motivo_edicion TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE ordenes_pago ADD COLUMN anulada_por TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE ordenes_pago ADD COLUMN anulada_en TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE ordenes_pago ADD COLUMN motivo_anulacion TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE retenciones_aplicadas ADD COLUMN anulada INTEGER DEFAULT 0`);
  // Notas internas: crédito aplicado a la factura y cuenta elegida
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN credito_interno REAL DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN nota_cuenta_id INTEGER`);
  await c.execute(`CREATE TABLE IF NOT EXISTS proveedor_documentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, proveedor_id INTEGER NOT NULL, tipo TEXT NOT NULL, descripcion TEXT DEFAULT '',
    fecha TEXT NOT NULL, vencimiento TEXT DEFAULT '', archivo TEXT NOT NULL, nombre_archivo TEXT NOT NULL,
    subido_por TEXT DEFAULT '', anulado INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))`);
  await c.execute(`CREATE TABLE IF NOT EXISTS empresa_documentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, tipo TEXT NOT NULL, descripcion TEXT DEFAULT '',
    fecha TEXT NOT NULL, vencimiento TEXT DEFAULT '', archivo TEXT NOT NULL, nombre_archivo TEXT NOT NULL,
    subido_por TEXT DEFAULT '', anulado INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))`);
  // Los recibos se anulan (con reverso de su asiento), no se borran
  await tryAlter(`ALTER TABLE recibos_cobro ADD COLUMN anulado INTEGER DEFAULT 0`);
  await c.execute(`CREATE TABLE IF NOT EXISTS servicios_recurrentes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      descripcion TEXT NOT NULL DEFAULT '',
      tipo TEXT NOT NULL DEFAULT 'debito_automatico',
      proveedor_id INTEGER,
      monto REAL DEFAULT 0,
      moneda TEXT DEFAULT 'ARS',
      periodicidad TEXT DEFAULT 'mensual',
      fecha_proximo_vto TEXT DEFAULT '',
      cbu_debito TEXT DEFAULT '',
      estado TEXT DEFAULT 'activo',
      notas TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    )`);
  await c.execute(`CREATE TABLE IF NOT EXISTS nominas_banco (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      banco TEXT NOT NULL DEFAULT '',
      fecha TEXT NOT NULL,
      archivo_pdf TEXT DEFAULT '',
      total REAL DEFAULT 0,
      empleados INTEGER DEFAULT 0,
      notas TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    )`);
  // Completar el esquema limpio con las columnas de las migraciones históricas.
  await addColumnIfMissing("plan_cuentas", "clase TEXT DEFAULT ''");
  await addColumnIfMissing("plan_cuentas", "saldo_habitual TEXT DEFAULT ''");
  await addColumnIfMissing("plan_cuentas", "habilitado INTEGER DEFAULT 1");
  await addColumnIfMissing("plan_cuentas", "ajuste_inflacion INTEGER DEFAULT 0");
  await addColumnIfMissing("plan_cuentas", "afecta_conversion INTEGER DEFAULT 0");
  await addColumnIfMissing("plan_cuentas", "resultado_tenencia INTEGER DEFAULT 0");
  await addColumnIfMissing("plan_cuentas", "unidad_adicional INTEGER DEFAULT 0");
  await addColumnIfMissing("plan_cuentas", "es_axi INTEGER DEFAULT 0");
  await addColumnIfMissing("proveedores", "nombre_en_cxp TEXT DEFAULT ''");
  await addColumnIfMissing("proveedores", "cbu TEXT DEFAULT ''");
  await addColumnIfMissing("proveedores", "servicio TEXT DEFAULT ''");
  await addColumnIfMissing("proveedores", "cuenta_contable_id INTEGER");
  await addColumnIfMissing("proveedores", "direccion TEXT DEFAULT ''");
  await addColumnIfMissing("proveedores", "contacto TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_recibidas", "iva_otras REAL DEFAULT 0");
  await addColumnIfMissing("facturas_recibidas", "importe_sin_iva_discriminado REAL DEFAULT 0");
  await addColumnIfMissing("facturas_recibidas", "periodo TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_recibidas", "proyecto TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_recibidas", "centro_costo TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_recibidas", "area TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_recibidas", "linea_negocio TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_recibidas", "estado_pago TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_emitidas", "otros_tributos REAL DEFAULT 0");
  await addColumnIfMissing("facturas_emitidas", "periodo TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_emitidas", "proyecto TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_emitidas", "linea_negocio TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_emitidas", "estado_cobro TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_emitidas", "fecha_cobro TEXT DEFAULT ''");
  await addColumnIfMissing("extractos_lineas", "nro_comprobante TEXT DEFAULT ''");
  await addColumnIfMissing("extractos_lineas", "codigo_banco TEXT DEFAULT ''");
  await addColumnIfMissing("extractos_lineas", "comentario TEXT DEFAULT ''");
  await addColumnIfMissing("extractos_lineas", "linea_negocio TEXT DEFAULT ''");
  await addColumnIfMissing("extractos_lineas", "cuenta_tango TEXT DEFAULT ''");
  await addColumnIfMissing("extractos_lineas", "comentario_ro TEXT DEFAULT ''");
  await addColumnIfMissing("extractos_lineas", "tiene_dos_cuentas INTEGER DEFAULT 0");
  // Etapa 10 (E): recibos reales del paquete 2024-2026
  await addColumnIfMissing("recibos_cobro", "numero_tango TEXT DEFAULT ''");
  await addColumnIfMissing("recibos_cobro", "origen TEXT DEFAULT ''");
  await addColumnIfMissing("recibos_cobro", "linea_extracto_id INTEGER DEFAULT NULL");
  await addColumnIfMissing("recibos_cobro", "diferencia REAL DEFAULT 0");
  await addColumnIfMissing("recibos_cobro", "motivo_diferencia TEXT DEFAULT ''");
  await c.execute(`CREATE TABLE IF NOT EXISTS retenciones_sufridas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recibo_id INTEGER NOT NULL,
    tipo TEXT NOT NULL DEFAULT '',
    certificado_numero TEXT NOT NULL DEFAULT '',
    fecha TEXT DEFAULT '',
    importe REAL NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);
  // Etapa 10 (correcciones): certificados de retenciones sufridas y lista para confirmar
  await addColumnIfMissing("retenciones_sufridas", "certificado_path TEXT DEFAULT ''");
  await addColumnIfMissing("retenciones_sufridas", "fuente TEXT DEFAULT ''");
  await addColumnIfMissing("retenciones_sufridas", "observaciones TEXT DEFAULT ''");
  await addColumnIfMissing("retenciones_sufridas", "factura_id INTEGER");
  await addColumnIfMissing("retenciones_sufridas", "cuenta_codigo TEXT DEFAULT ''");
  await addColumnIfMissing("retenciones_sufridas", "recibo_tango TEXT DEFAULT ''");
  await addColumnIfMissing("retenciones_sufridas", "cliente_texto TEXT DEFAULT ''");
  await addColumnIfMissing("retenciones_sufridas", "leyenda TEXT DEFAULT ''");
  await c.execute(`CREATE TABLE IF NOT EXISTS a_confirmar (
    id INTEGER PRIMARY KEY AUTOINCREMENT, area TEXT DEFAULT '', referencia TEXT DEFAULT '', detalle TEXT DEFAULT '',
    importe REAL DEFAULT 0, creado_por TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')), resuelto INTEGER DEFAULT 0
  )`);
  await addColumnIfMissing("extractos_bancarios", "origen TEXT DEFAULT 'historico_2025'");
  await addColumnIfMissing("extractos_lineas", "origen TEXT DEFAULT 'historico_2025'");
  await addColumnIfMissing("ordenes_pago", "op_nro_tango TEXT DEFAULT ''");
  await addColumnIfMissing("ordenes_pago", "linea_extracto_id INTEGER");
  await addColumnIfMissing("ordenes_pago", "a_revisar INTEGER DEFAULT 0");
  await addColumnIfMissing("ordenes_pago", "revisar_motivo TEXT DEFAULT ''");
  await addColumnIfMissing("ordenes_pago", "pago_a_cuenta_2024 INTEGER DEFAULT 0");
  await addColumnIfMissing("ordenes_pago", "diferencia REAL DEFAULT 0");
  await addColumnIfMissing("ordenes_pago", "comprobante_paths TEXT DEFAULT ''");
  await addColumnIfMissing("ordenes_pago", "cuit_proveedor TEXT DEFAULT ''");
  await addColumnIfMissing("ordenes_pago", "nombre_en_banco TEXT DEFAULT ''");
  await addColumnIfMissing("ordenes_pago", "origen TEXT DEFAULT 'manual'");
  await addColumnIfMissing("ordenes_pago_items", "tipo TEXT DEFAULT 'factura'");
  await addColumnIfMissing("ordenes_pago_items", "descripcion TEXT DEFAULT ''");
  await addColumnIfMissing("retenciones_aplicadas", "fecha TEXT DEFAULT ''");
  await addColumnIfMissing("retenciones_aplicadas", "cuit_retenido TEXT DEFAULT ''");
  await addColumnIfMissing("retenciones_aplicadas", "retenido TEXT DEFAULT ''");
  await addColumnIfMissing("retenciones_aplicadas", "certificado_path TEXT DEFAULT ''");
  await addColumnIfMissing("retenciones_aplicadas", "monto_comprobante REAL DEFAULT 0");
  await addColumnIfMissing("retenciones_aplicadas", "comprobante_origen TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_recibidas", "estado_31_12_2025 TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_recibidas", "pdf_extra_paths TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_emitidas", "estado_31_12_2025 TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_emitidas", "fecha_pago TEXT DEFAULT ''");
  await c.execute(`CREATE TABLE IF NOT EXISTS cashflow_planes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, anio INTEGER NOT NULL,
    moneda TEXT NOT NULL CHECK (moneda IN ('ARS','USD')),
    archivo TEXT NOT NULL, hoja TEXT NOT NULL, meses_json TEXT NOT NULL, huella TEXT NOT NULL,
    creado_por TEXT NOT NULL DEFAULT '', creado_en TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  await c.execute(`CREATE INDEX IF NOT EXISTS cashflow_planes_anio_id ON cashflow_planes(anio,id)`);
  await addColumnIfMissing("cashflow_planes", "detalle_json TEXT NOT NULL DEFAULT '[]'");
  await addColumnIfMissing("cashflow_planes", "nota TEXT NOT NULL DEFAULT ''"); // aviso de la planilla (p. ej. proyección económica sin saldos de caja)

  await migrarNumeracion(c);
  await c.execute(`CREATE TABLE IF NOT EXISTS presupuesto_cuentas (
    id INTEGER PRIMARY KEY AUTOINCREMENT, cuenta_id INTEGER NOT NULL, anio INTEGER NOT NULL, mes INTEGER NOT NULL,
    importe REAL NOT NULL DEFAULT 0, modificado_por TEXT DEFAULT '', modificado_en TEXT DEFAULT (datetime('now','localtime')),
    UNIQUE(cuenta_id, anio, mes))`);
  // Presupuesto de una línea de negocio por rubro de gestión (budget comercial y editorial), aparte del de cuentas contables
  await c.execute(`CREATE TABLE IF NOT EXISTS presupuesto_linea (
    id INTEGER PRIMARY KEY AUTOINCREMENT, linea_negocio TEXT NOT NULL, anio INTEGER NOT NULL, mes INTEGER NOT NULL,
    tipo TEXT NOT NULL, grupo TEXT NOT NULL, rubro TEXT NOT NULL, presupuesto REAL NOT NULL DEFAULT 0,
    real_planilla REAL NOT NULL DEFAULT 0, orden INTEGER NOT NULL DEFAULT 0,
    UNIQUE(linea_negocio, anio, mes, tipo, grupo, rubro))`);
  // Cambios pedidos al asistente: quedan en borrador hasta que un usuario los confirma
  await c.execute(`CREATE TABLE IF NOT EXISTS asistente_cambios (
    id INTEGER PRIMARY KEY AUTOINCREMENT, creado_en TEXT DEFAULT (datetime('now','localtime')), usuario TEXT NOT NULL,
    pedido TEXT DEFAULT '', origen TEXT NOT NULL DEFAULT 'texto', tipo TEXT NOT NULL, entidad_tipo TEXT NOT NULL, entidad_id INTEGER,
    datos TEXT NOT NULL, antes TEXT NOT NULL, detalle TEXT NOT NULL, resumen TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'borrador', resuelto_por TEXT DEFAULT '', resuelto_en TEXT DEFAULT '')`);
  // Cuentas usadas por los asientos de pago (todas existen en el plan de Tango). 11111 lleva "afecta conversión" (moneda extranjera)
  await c.execute(`INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES ('cuenta_fondo_fijo_ars','11102','Cuenta contable de Fondo Fijo en pesos (pagos y rendiciones en efectivo)')`);
  await c.execute(`INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES ('cuenta_fondo_fijo_usd','11111','Cuenta contable de Fondo Fijo en moneda extranjera')`);
  await c.execute(`INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES ('cuenta_ret_iibb','21411','Cuenta de retenciones de IIBB a pagar')`);
  await c.execute(`INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES ('cuenta_anticipo_proveedores','11412','Cuenta de anticipos a proveedores')`);

  await c.execute(`CREATE TABLE IF NOT EXISTS tarjetas_gastos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tarjeta_id INTEGER NOT NULL,
    fecha TEXT NOT NULL,
    descripcion TEXT NOT NULL,
    importe REAL NOT NULL DEFAULT 0,
    categoria TEXT DEFAULT '',
    comprobante_path TEXT DEFAULT '',
    sin_comprobante INTEGER DEFAULT 0,
    factura_id INTEGER DEFAULT NULL,
    proveedor_id INTEGER DEFAULT NULL,
    mes TEXT NOT NULL DEFAULT '',
    creado_por TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);

  // ── Etapa 11: ContaFlow se alimenta solo y reemplaza las tareas de n8n ─────────────────────────
  // Cada tarea automática tiene un interruptor que arranca APAGADO: Ro lo prende cuando apaga el flujo equivalente de n8n.
  await c.execute(`CREATE TABLE IF NOT EXISTS automatizaciones (
    clave TEXT PRIMARY KEY, nombre TEXT NOT NULL, descripcion TEXT DEFAULT '', n8n_flujo TEXT DEFAULT '',
    activa INTEGER NOT NULL DEFAULT 0, modo TEXT NOT NULL DEFAULT 'borrador',
    actualizada_por TEXT DEFAULT '', actualizada_en TEXT DEFAULT '')`);
  const AUTO: [string, string, string, string, string][] = [
    ["drive_facturas", "Facturas de proveedores desde el Drive (00:00)", "Lee las carpetas de proveedores, carga las facturas y las renombra con el prefijo de cargada.", "Facturas Proveedores Drive → CxP Claude", "borrador"],
    ["drive_comprobantes", "Comprobantes de pago de los lotes ejecutados (00:00)", "Busca en Comprobantes → mes los comprobantes de las OP de cada lote ejecutado hasta completarlos, los renombra y prepara el aviso de pago.", "Comprobantes de Pago → CxP + Aviso", "borrador"],
    ["drive_documentos", "Facturas emitidas, impuestos y legal desde el Drive (00:00)", "Lee Facturación y Ventas, Impuestos y Legal de la carpeta del año: vincula cada PDF a su factura emitida por número y propone vincular el resto (Bandeja para confirmar).", "(sin equivalente en n8n)", "borrador"],
  ];
  // Ro decidió (29/12/2026) que Sole ve las retenciones en el sistema y que solicitud de factura, reclamos y colaborador de Sofi siguen en n8n
  await c.execute(`DELETE FROM automatizaciones WHERE clave IN ('mail_retenciones_sole','mail_solicitud_factura','mail_reclamos','colaborador_sofi')`);
  await c.execute(`UPDATE automatizaciones SET nombre='Comprobantes de pago de los lotes ejecutados (00:00)', descripcion='Busca en Comprobantes → mes los comprobantes de las OP de cada lote ejecutado hasta completarlos, los renombra y prepara el aviso de pago.' WHERE clave='drive_comprobantes'`);
  for (const [clave, nombre, desc, flujo, modo] of AUTO) {
    await c.execute({ sql: `INSERT OR IGNORE INTO automatizaciones (clave,nombre,descripcion,n8n_flujo,activa,modo) VALUES (?,?,?,?,0,?)`, args: [clave, nombre, desc, flujo, modo] });
  }
  await c.execute(`CREATE TABLE IF NOT EXISTS corridas_automaticas (
    id INTEGER PRIMARY KEY AUTOINCREMENT, clave TEXT NOT NULL, inicio TEXT DEFAULT (datetime('now','localtime')), fin TEXT DEFAULT '',
    disparo TEXT NOT NULL DEFAULT 'manual', iniciado_por TEXT DEFAULT '', estado TEXT NOT NULL DEFAULT 'en_curso',
    archivos INTEGER DEFAULT 0, cargadas INTEGER DEFAULT 0, a_bandeja INTEGER DEFAULT 0, duplicados INTEGER DEFAULT 0,
    ignorados INTEGER DEFAULT 0, errores INTEGER DEFAULT 0, resumen TEXT DEFAULT '', detalle TEXT DEFAULT '[]', avisado INTEGER DEFAULT 0)`);
  await c.execute(`CREATE TABLE IF NOT EXISTS mails_a_enviar (
    id INTEGER PRIMARY KEY AUTOINCREMENT, creado_en TEXT DEFAULT (datetime('now','localtime')), tipo TEXT NOT NULL,
    clave_unica TEXT DEFAULT '', destinatario TEXT DEFAULT '', cc TEXT DEFAULT '', asunto TEXT NOT NULL, cuerpo_html TEXT NOT NULL,
    adjuntos TEXT DEFAULT '[]', modo TEXT NOT NULL DEFAULT 'borrador', estado TEXT NOT NULL DEFAULT 'pendiente', detalle TEXT DEFAULT '',
    referencia_tipo TEXT DEFAULT '', referencia_id INTEGER, proveedor_id INTEGER, actualizado_en TEXT DEFAULT '', creado_por TEXT DEFAULT '')`);
  await c.execute(`CREATE UNIQUE INDEX IF NOT EXISTS ux_mails_clave_unica ON mails_a_enviar(clave_unica) WHERE clave_unica <> ''`);
  await c.execute(`CREATE TABLE IF NOT EXISTS comprobantes_pago_drive (
    id INTEGER PRIMARY KEY AUTOINCREMENT, drive_file_id TEXT UNIQUE, nombre_original TEXT DEFAULT '', nombre_nuevo TEXT DEFAULT '',
    carpeta_mes TEXT DEFAULT '', tipo TEXT DEFAULT 'comprobante', estado TEXT NOT NULL DEFAULT 'sin_vincular',
    op_id INTEGER, lote_id INTEGER, proveedor_id INTEGER, monto REAL, fecha TEXT DEFAULT '', cbu TEXT DEFAULT '',
    facturas TEXT DEFAULT '', motivo TEXT DEFAULT '', archivo_local TEXT DEFAULT '', corrida_id INTEGER, lectura_json TEXT DEFAULT '', carpeta_ruta TEXT DEFAULT '',
    procesado_en TEXT DEFAULT (datetime('now','localtime')), resuelto_por TEXT DEFAULT '')`);
  // Facturas cargadas solas desde el Drive: quedan "sin revisar" hasta que alguien las mire
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN carga_auto INTEGER DEFAULT 0`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN revision_auto TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN corrida_id INTEGER`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN archivo_drive_original TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN lectura_json TEXT DEFAULT ''`);
  await tryAlter(`ALTER TABLE facturas_recibidas ADD COLUMN vencimiento_calculado INTEGER DEFAULT 0`);
  // Archivos del Drive ya vistos por la corrida diaria (para no volver a leerlos ni gastar la API de Claude)
  await c.execute(`CREATE TABLE IF NOT EXISTS drive_archivos_vistos (
    drive_file_id TEXT PRIMARY KEY, nombre TEXT DEFAULT '', carpeta TEXT DEFAULT '', resultado TEXT NOT NULL DEFAULT '',
    factura_id INTEGER, intentos INTEGER DEFAULT 1, ultimo_error TEXT DEFAULT '', corrida_id INTEGER,
    actualizado_en TEXT DEFAULT (datetime('now','localtime')))`);
  await addColumnIfMissing("drive_archivos_vistos", "modificado TEXT DEFAULT ''");   // fecha de modificación del archivo en el Drive cuando se procesó
  // Carpeta madre: lo que no es una factura de proveedor (ventas, impuestos, legal) se propone acá y una persona lo confirma en la Bandeja
  await c.execute(`CREATE TABLE IF NOT EXISTS drive_documentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, drive_file_id TEXT NOT NULL UNIQUE, categoria TEXT NOT NULL, anio INTEGER, nombre TEXT DEFAULT '', carpeta TEXT DEFAULT '',
    drive_url TEXT DEFAULT '', mime TEXT DEFAULT '', modificado TEXT DEFAULT '', estado TEXT NOT NULL DEFAULT 'pendiente', motivo TEXT DEFAULT '',
    propuesta TEXT DEFAULT '', destino_tipo TEXT DEFAULT '', destino_id INTEGER, archivo_local TEXT DEFAULT '', corrida_id INTEGER,
    resuelto_por TEXT DEFAULT '', resuelto_en TEXT DEFAULT '', creado_en TEXT DEFAULT (datetime('now','localtime')))`);
  await addColumnIfMissing("vencimientos_fiscales", "archivo_path TEXT DEFAULT ''");
  const PARAMS: [string, string, string][] = [
    ["drive_madre_id", "", "Carpeta madre de la empresa en el Drive: adentro está «00. Año AAAA» con las subcarpetas de facturas, pagos, ventas, impuestos y legal"],
    ["drive_madre_nombre", "", "Nombre de la carpeta madre (solo para mostrar)"],
    ["drive_madre_ajustes", "{}", "Correcciones a mano de qué subcarpeta es cada cosa, por año (JSON)"],
    ["drive_estructura_detectada", "", "Última estructura detectada en el Drive (la actualiza el sistema en cada corrida)"],
    ["drive_aviso_anio", "", "Aviso para el dashboard si falta la carpeta del año en curso (lo actualiza el sistema)"],
    ["drive_fecha_prueba", "", "Solo para probar con la carpeta local: fecha AAAA-MM-DD que se usa en vez de la de hoy"],
    ["drive_raiz_proveedores_id", "", "Carpeta raíz del Drive donde cada proveedor sube sus facturas en su propia subcarpeta"],
    ["drive_raiz_proveedores_nombre", "", "Nombre de la carpeta raíz de proveedores (solo para mostrar)"],
    ["drive_raiz_comprobantes_id", "", "Carpeta raíz del Drive con los comprobantes de pago (contiene una carpeta por mes)"],
    ["drive_raiz_comprobantes_nombre", "", "Nombre de la carpeta raíz de comprobantes (solo para mostrar)"],
    ["drive_prefijo_cargado", "CXP - ", "Prefijo con el que se renombra una factura ya cargada. Se saltean los archivos que empiezan con CXP- o CXP -"],
    ["claude_modelo_extraccion", "claude-sonnet-5-5", "Modelo de la API de Claude que lee las facturas (se puede cambiar acá sin tocar el código)"],
    ["claude_confianza_minima", "0.85", "Debajo de esta confianza la factura va a la Bandeja de revisión"],
    ["drive_modo_prueba_ruta", "", "Solo para probar: si tiene una ruta de carpeta local, el sync usa esa carpeta en vez del Drive"],
    ["automatico_ultima_corrida", "", "Última corrida automática (la actualiza el sistema)"],
    ["automatico_hora", "00:00", "Hora (Argentina) a la que corre la sincronización diaria"],
    ["comprobantes_nombres_fijos", JSON.stringify({ "AMOEDO ALFREDO ALEJANDRO": "Amoedo Alfredo", "ZADOROZNE NICOLAS ANDRES": "Zadorozne Nicolas", "PACHECO ROMERA BIANCA": "Pacheco Bianca", "PELLEGRINO ANDREA (Guido Corsini)": "Corsini Guido", "PADULA MARIA PILAR": "Padula Maria Pilar", "ERA CONSULTORES LEGALES": "ERA Consultores Legales", "SCI SOLUTIONS SRL": "SCI Solutions", "POCLAVA JAVIER DOMINGO": "Poclava Javier", "DE JUANO GUILLERMO TOMAS": "De Juano Guillermo", "ALI NESTOR ANDRES": "Ali Nestor", "AZAR MATARRESE GERARDO": "Azar Gerardo", "ROLON SOLEDAD": "Rolon Soledad" }), "Nombres que se usan en el archivo del comprobante de pago (razón social → nombre). Los toma del flujo de n8n de Ro"],
  ];
  for (const [k, v, d] of PARAMS) await c.execute({ sql: `INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES (?,?,?)`, args: [k, v, d] });

  await c.execute(`DELETE FROM parametros WHERE clave IN ('retenciones_sole_carpeta','mail_sole_destinatario','mail_sole_cc','mail_instructivo_ruta','automatico_mails_fecha')`);

  // Comprobantes de pago atados al lote: se buscan desde que el lote se ejecuta hasta encontrar todos
  await addColumnIfMissing("lotes_pago", "ejecutado_en TEXT");
  await addColumnIfMissing("lotes_pago", "comprobantes_completos_en TEXT");
  // Etapa 11 bloque 2: de dónde sale el vencimiento de una factura emitida ('documento' = factura/PDF/ARCA, 'calculado' = plazo del acuerdo o del cliente)
  await addColumnIfMissing("facturas_emitidas", "vencimiento_origen TEXT DEFAULT ''");

  // Quién queda afuera de los lotes de pago desde una fecha (regla de Ro)
  await addColumnIfMissing("proveedores", "excluir_lote_desde TEXT DEFAULT ''");  // desde esta fecha no entra en los lotes de pago
  const sembrado = await c.execute(`SELECT valor FROM parametros WHERE clave='seed_reglas_proveedores_v1'`);
  if (!sembrado.rows.length) {
    await c.execute(`UPDATE proveedores SET excluir_lote_desde='2027-01-01' WHERE razon_social IN ('CASAMIQUELA SHEILA EDITH','ALI NESTOR ANDRES') AND COALESCE(excluir_lote_desde,'')=''`);
    await c.execute({ sql: `INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES ('seed_reglas_proveedores_v1','1','Marca interna: ya se cargaron las exclusiones iniciales de lotes')`, args: [] });
  }

  // Etapa 11 bloque 5: maestro de centros de costo. Se carga UNA vez con los que ya existen en las facturas recibidas (sin inventar ninguno).
  await c.execute(`CREATE TABLE IF NOT EXISTS centros_costo (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE COLLATE NOCASE,
    activo INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);
  await addColumnIfMissing("proveedores", "centro_costo_defecto TEXT DEFAULT ''");
  // Pendientes etapa 11, punto 2: nombres viejos de un centro unificado (siguen valiendo al cargar o importar) y registro de cada cambio de centro (permite deshacer).
  await c.execute(`CREATE TABLE IF NOT EXISTS centros_costo_alias (
    id INTEGER PRIMARY KEY AUTOINCREMENT, alias TEXT NOT NULL UNIQUE COLLATE NOCASE, centro_id INTEGER NOT NULL,
    created_at TEXT DEFAULT (datetime('now','localtime')))`);
  await c.execute(`CREATE TABLE IF NOT EXISTS centros_costo_cambios (
    id INTEGER PRIMARY KEY AUTOINCREMENT, lote TEXT NOT NULL, tabla TEXT NOT NULL, registro_id INTEGER NOT NULL, campo TEXT NOT NULL,
    valor_anterior TEXT, valor_nuevo TEXT, motivo TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')))`);
  await c.execute(`CREATE INDEX IF NOT EXISTS centros_costo_cambios_lote ON centros_costo_cambios(lote)`);
  // De dónde salió el centro de la factura: '' (cargado a mano o con el centro del proveedor), 'historial' (asignado por historial del proveedor) o 'a_revisar' (sin centro: el proveedor usa varios o nunca tuvo).
  await addColumnIfMissing("facturas_recibidas", "centro_origen TEXT DEFAULT ''");
  await addColumnIfMissing("facturas_recibidas", "centro_nota TEXT DEFAULT ''");
  const sembradoCC = await c.execute(`SELECT valor FROM parametros WHERE clave='seed_centros_costo_v1'`);
  if (!sembradoCC.rows.length) {
    // Variantes que solo cambian en mayúsculas/minúsculas son el mismo centro: se toma la forma más usada.
    const usados = await c.execute(`SELECT TRIM(centro_costo) AS nombre, COUNT(*) AS n FROM facturas_recibidas WHERE TRIM(COALESCE(centro_costo,''))<>'' GROUP BY TRIM(centro_costo) ORDER BY n DESC, nombre`);
    for (const r of usados.rows) {
      await c.execute({ sql: `INSERT OR IGNORE INTO centros_costo (nombre) VALUES (?)`, args: [String(r.nombre)] });
    }
    await c.execute({ sql: `INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES ('seed_centros_costo_v1','1','Marca interna: ya se cargó el maestro de centros de costo con los de las facturas')`, args: [] });
  }

  // Etapa 11 bloque 8: concepto del vencimiento (Proveedor / Impuesto / Seguro / Servicio / Otro) y, si es de un proveedor, cuál.
  await addColumnIfMissing("vencimientos_fiscales", "concepto TEXT DEFAULT ''");
  await addColumnIfMissing("vencimientos_fiscales", "proveedor_id INTEGER");
  const sembradoVto = await c.execute(`SELECT valor FROM parametros WHERE clave='seed_vencimientos_concepto_v1'`);
  if (!sembradoVto.rows.length) {
    // Los vencimientos ya cargados son planes y cuotas de AFIP/ARCA/ARBA (IVA, SICORE, Ganancias, DDJJ, Bs. Personales, Ingresos Brutos): son impuestos.
    // Cualquier otro texto queda como "Otro" para que Ro lo clasifique.
    await c.execute(`UPDATE vencimientos_fiscales SET concepto='Impuesto' WHERE COALESCE(concepto,'')='' AND (
      descripcion LIKE 'SICORE%' OR descripcion LIKE 'Ganancias%' OR descripcion LIKE 'IVA%' OR descripcion LIKE 'BS. Pers%' OR descripcion LIKE 'DDJJ%' OR descripcion LIKE 'Ingresos Brutos%')`);
    await c.execute(`UPDATE vencimientos_fiscales SET concepto='Otro' WHERE COALESCE(concepto,'')=''`);
    await c.execute({ sql: `INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES ('seed_vencimientos_concepto_v1','1','Marca interna: ya se asignó el concepto a los vencimientos existentes')`, args: [] });
  // Etapa 11 (cierre): cheques de terceros recibidos en un cobro. Quedan "en cartera" hasta que el extracto muestre el depósito.
  await c.execute(`CREATE TABLE IF NOT EXISTS cheques (
    id INTEGER PRIMARY KEY AUTOINCREMENT, banco TEXT NOT NULL DEFAULT '', numero TEXT NOT NULL DEFAULT '', fecha_emision TEXT NOT NULL DEFAULT '',
    fecha_cobro TEXT DEFAULT '', beneficiario TEXT NOT NULL DEFAULT '', importe REAL NOT NULL DEFAULT 0, estado TEXT DEFAULT 'en_cartera',
    orden_pago_id INTEGER, moneda TEXT DEFAULT 'ARS', notas TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now')))`);
  await addColumnIfMissing("cheques", "tipo TEXT DEFAULT 'emitido'");            // 'recibido' = cheque de tercero recibido de un cliente
  await addColumnIfMissing("cheques", "recibo_id INTEGER");
  await addColumnIfMissing("cheques", "cliente_id INTEGER");
  await addColumnIfMissing("cheques", "fecha_recepcion TEXT DEFAULT ''");
  await addColumnIfMissing("cheques", "fecha_deposito TEXT DEFAULT ''");
  await addColumnIfMissing("cheques", "linea_extracto_id INTEGER");
  await addColumnIfMissing("cheques", "asiento_deposito_id INTEGER");
  await c.execute(`INSERT OR IGNORE INTO parametros (clave,valor,descripcion) VALUES ('cuenta_valores_a_depositar','11121','Cuenta contable de Valores a depositar (cheques de terceros en cartera)')`);
  }
}

export default db;
