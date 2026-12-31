/**
 * Carpeta madre del Drive: UNA sola carpeta configurada por empresa. ContaFlow encuentra solo la carpeta del año
 * y reconoce cada subcarpeta por su nombre (sin depender del número de adelante, de mayúsculas ni de tildes):
 *
 *   <Carpeta madre>
 *   └── 00. Año 2027
 *       ├── 01. Facturas de Proveedores - 2027   → una subcarpeta por proveedor
 *       ├── 02. Pago de Proveedores - 2027       → una subcarpeta por mes
 *       ├── 03. Facturación y Ventas             → una subcarpeta por cliente o proyecto
 *       ├── 04. Impuestos y Contabilidad
 *       └── 05. Legal y Societario
 *
 * Reglas (pedido de Ro, 31/12/2026):
 *  - En cada corrida se busca la carpeta del año en curso; del 1 al 31 de enero también la del año anterior.
 *  - Si no aparece la del año en curso no es un error: se sigue con la del año anterior y se avisa en el dashboard.
 *  - Una subcarpeta que no coincide con ninguna palabra clave se ignora y se muestra como «no reconocida»; en Configuración
 *    se puede asignar a mano qué carpeta es cada cosa (la corrección se guarda por año).
 *  - Mientras no se confirme la carpeta madre se siguen usando las dos carpetas viejas (raíz de proveedores y de comprobantes).
 */
import { getBackend, type DriveBackend, type DriveItem } from "@/lib/drive-service";
import { ahoraAR, param, setParam } from "@/lib/automatizaciones";

export type ClaveSubcarpeta = "facturas" | "pagos" | "ventas" | "impuestos" | "legal";
export const CLAVES: ClaveSubcarpeta[] = ["facturas", "pagos", "ventas", "impuestos", "legal"];
export const NOMBRE_CLAVE: Record<ClaveSubcarpeta, string> = {
  facturas: "Facturas de proveedores", pagos: "Pagos a proveedores (comprobantes)", ventas: "Facturación y ventas", impuestos: "Impuestos y contabilidad", legal: "Legal y societario",
};

/** Palabras clave (ya sin tildes ni mayúsculas) con las que se reconoce cada subcarpeta. El orden importa: la primera que coincide gana. */
export const PALABRAS_CLAVE: [ClaveSubcarpeta, string[]][] = [
  ["pagos", ["pago de proveedores", "pagos de proveedores", "pago a proveedores", "pagos a proveedores", "comprobantes"]],
  ["facturas", ["facturas de proveedores", "factura de proveedores", "facturas proveedores", "facturas de proveedor"]],
  ["ventas", ["facturacion", "ventas"]],
  ["impuestos", ["impuestos"]],
  ["legal", ["legal", "societario"]],
];

export const sinTildes = (s: string) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const normNombre = (s: string) => sinTildes(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function clasificarSubcarpeta(nombre: string): ClaveSubcarpeta | null {
  const n = " " + normNombre(nombre) + " ";
  for (const [clave, palabras] of PALABRAS_CLAVE) if (palabras.some(p => n.includes(" " + p + " ") || n.includes(" " + p))) return clave;
  return null;
}

export interface SubcarpetaDetectada { clave: ClaveSubcarpeta; id: string; nombre: string; origen: "nombre" | "manual" }
export interface AnioDetectado {
  anio: number; carpeta: { id: string; nombre: string };
  subcarpetas: Partial<Record<ClaveSubcarpeta, SubcarpetaDetectada>>;
  noReconocidas: { id: string; nombre: string }[];
}
export interface EstructuraDrive {
  madre: { id: string; nombre: string } | null;
  /** "madre" si se usa la carpeta madre; "carpetas-viejas" si todavía rigen las dos carpetas de antes; "" si no hay nada configurado */
  modo: "madre" | "carpetas-viejas" | "";
  hoy: { anio: number; mes: number; fecha: string };
  aniosBuscados: number[];
  anios: AnioDetectado[];
  avisos: string[];
  /** Año en curso cuya carpeta no está (para el aviso del dashboard) */
  anioFaltante: number | null;
}

/** Fecha de hoy. Solo en la carpeta local de prueba se puede fijar otra con el parámetro drive_fecha_prueba (AAAA-MM-DD) para probar enero. */
export async function hoyDrive(): Promise<{ anio: number; mes: number; fecha: string }> {
  const prueba = (await param("drive_modo_prueba_ruta")).trim();
  const f = (await param("drive_fecha_prueba")).trim();
  if (prueba && /^\d{4}-\d{2}-\d{2}$/.test(f)) return { anio: Number(f.slice(0, 4)), mes: Number(f.slice(5, 7)), fecha: f };
  const h = ahoraAR();
  return { anio: h.anio, mes: h.mes, fecha: h.fecha };
}

/** Años que hay que revisar: el actual y, durante enero, también el anterior (facturas y comprobantes de diciembre que se suben tarde). */
export const aniosARevisar = (hoy: { anio: number; mes: number }) => (hoy.mes === 1 ? [hoy.anio, hoy.anio - 1] : [hoy.anio]);

/** Carpetas hijas de la madre cuyo nombre trae el año de 4 dígitos ("00. Año 2027", "2027"). Si hay varias se prefiere la que dice "año". */
export function carpetaDelAnio(hijas: DriveItem[], anio: number): DriveItem | null {
  const re = new RegExp(`(^|[^0-9])${anio}([^0-9]|$)`);
  const c = hijas.filter(h => re.test(h.name));
  if (!c.length) return null;
  c.sort((a, b) => Number(/a[nñ]o/i.test(sinTildes(b.name))) - Number(/a[nñ]o/i.test(sinTildes(a.name))) || a.name.localeCompare(b.name));
  return c[0];
}

async function ajustesGuardados(): Promise<Record<string, Partial<Record<ClaveSubcarpeta, string>>>> {
  try { return JSON.parse(await param("drive_madre_ajustes", "{}")) || {}; } catch { return {}; }
}

export async function guardarAjuste(anio: number, clave: ClaveSubcarpeta, carpetaId: string | null): Promise<void> {
  const a = await ajustesGuardados();
  const del = { ...(a[String(anio)] || {}) };
  if (carpetaId) del[clave] = carpetaId; else delete del[clave];
  if (Object.keys(del).length) a[String(anio)] = del; else delete a[String(anio)];
  await setParam("drive_madre_ajustes", JSON.stringify(a));
}

/** Lee la carpeta de un año: reconoce cada subcarpeta por su nombre, aplica las correcciones manuales y lista las no reconocidas. */
export async function leerCarpetaAnio(b: DriveBackend, anio: number, carpeta: DriveItem, ajustes: Partial<Record<ClaveSubcarpeta, string>>): Promise<AnioDetectado> {
  const hijas = await b.listarCarpetas(carpeta.id);
  const out: AnioDetectado = { anio, carpeta: { id: carpeta.id, nombre: carpeta.name }, subcarpetas: {}, noReconocidas: [] };
  const asignadas = new Set<string>();
  for (const clave of CLAVES) {                         // primero lo que se corrigió a mano
    const id = ajustes[clave];
    const h = id ? hijas.find(x => x.id === id) : undefined;
    if (h) { out.subcarpetas[clave] = { clave, id: h.id, nombre: h.name, origen: "manual" }; asignadas.add(h.id); }
  }
  for (const h of hijas) {
    if (asignadas.has(h.id)) continue;
    const clave = clasificarSubcarpeta(h.name);
    if (clave && !out.subcarpetas[clave]) { out.subcarpetas[clave] = { clave, id: h.id, nombre: h.name, origen: "nombre" }; asignadas.add(h.id); }
    else out.noReconocidas.push({ id: h.id, nombre: h.name });
  }
  return out;
}

export async function carpetaMadre(): Promise<{ id: string; nombre: string } | null> {
  const id = (await param("drive_madre_id")).trim();
  return id ? { id, nombre: (await param("drive_madre_nombre")) || id } : null;
}

/**
 * Detecta la estructura que hay que procesar hoy. `guardar` deja el resultado (para mostrarlo en Configuración) y el aviso del dashboard.
 * Si todavía no hay carpeta madre confirmada devuelve el modo "carpetas-viejas" con las dos raíces de antes.
 */
export async function detectarEstructura(b?: DriveBackend, opts: { guardar?: boolean } = {}): Promise<EstructuraDrive> {
  const hoy = await hoyDrive();
  const est: EstructuraDrive = { madre: await carpetaMadre(), modo: "", hoy, aniosBuscados: aniosARevisar(hoy), anios: [], avisos: [], anioFaltante: null };

  if (!est.madre) {
    const [prov, comp] = await Promise.all([param("drive_raiz_proveedores_id"), param("drive_raiz_comprobantes_id")]);
    if (prov || comp) {
      est.modo = "carpetas-viejas";
      const subs: Partial<Record<ClaveSubcarpeta, SubcarpetaDetectada>> = {};
      if (prov) subs.facturas = { clave: "facturas", id: prov, nombre: (await param("drive_raiz_proveedores_nombre")) || prov, origen: "manual" };
      if (comp) subs.pagos = { clave: "pagos", id: comp, nombre: (await param("drive_raiz_comprobantes_nombre")) || comp, origen: "manual" };
      est.anios = [{ anio: hoy.anio, carpeta: { id: "", nombre: "(carpetas configuradas una por una)" }, subcarpetas: subs, noReconocidas: [] }];
      est.avisos.push("Todavía se usan las dos carpetas viejas. Elegí la carpeta madre de la empresa en Configuración → Google Drive.");
    }
    if (opts.guardar) await guardarDetectada(est);
    return est;
  }

  est.modo = "madre";
  const backend = b ?? await getBackend();
  const hijas = await backend.listarCarpetas(est.madre.id);
  const ajustes = await ajustesGuardados();
  const hallados = new Map<number, AnioDetectado>();
  const buscar = async (anio: number) => {
    const c = carpetaDelAnio(hijas, anio);
    if (c) hallados.set(anio, await leerCarpetaAnio(backend, anio, c, ajustes[String(anio)] || {}));
    return !!c;
  };
  for (const anio of est.aniosBuscados) await buscar(anio);

  if (!hallados.has(hoy.anio)) {
    est.anioFaltante = hoy.anio;
    est.avisos.push(`No se encontró la carpeta ${hoy.anio} en el Drive`);
    // Sigue con la del año anterior (en enero ya estaba en la lista)
    if (!hallados.has(hoy.anio - 1) && await buscar(hoy.anio - 1)) est.avisos.push(`Mientras tanto se procesa la carpeta ${hoy.anio - 1}.`);
    if (!hallados.size) est.avisos.push(`Tampoco está la carpeta ${hoy.anio - 1}: no hay nada para procesar.`);
  }
  est.anios = Array.from(hallados.values()).sort((a, c) => c.anio - a.anio);
  for (const a of est.anios) for (const clave of ["facturas", "pagos"] as ClaveSubcarpeta[])
    if (!a.subcarpetas[clave]) est.avisos.push(`En la carpeta ${a.anio} no se reconoció la subcarpeta de «${NOMBRE_CLAVE[clave]}».`);
  if (opts.guardar) await guardarDetectada(est);
  return est;
}

async function guardarDetectada(est: EstructuraDrive) {
  await setParam("drive_estructura_detectada", JSON.stringify({ ...est, detectada_en: new Date().toISOString() }));
  await setParam("drive_aviso_anio", est.anioFaltante ? `No se encontró la carpeta ${est.anioFaltante} en el Drive` : "");
}

export const subcarpetasDe = (est: EstructuraDrive, clave: ClaveSubcarpeta): { anio: number; id: string; nombre: string }[] =>
  est.anios.flatMap(a => a.subcarpetas[clave] ? [{ anio: a.anio, id: a.subcarpetas[clave]!.id, nombre: a.subcarpetas[clave]!.nombre }] : []);

/**
 * Migración: a partir de la carpeta de proveedores (o de comprobantes) que ya estaba configurada, propone la carpeta madre
 * que la contiene (la que está arriba de «00. Año 2026»). No cambia nada: la persona confirma en pantalla.
 */
export async function proponerMadre(b?: DriveBackend): Promise<{ id: string; nombre: string; desde: string } | null> {
  const origenes = [
    { id: (await param("drive_raiz_proveedores_id")).trim(), etiqueta: "la raíz de proveedores" },
    { id: (await param("drive_raiz_comprobantes_id")).trim(), etiqueta: "la raíz de comprobantes" },
  ].filter(x => x.id);
  if (!origenes.length) return null;
  const backend = b ?? await getBackend();
  for (const o of origenes) {
    try {
      let actual = await backend.info(o.id);
      for (let i = 0; i < 4 && actual.parentId; i++) {
        const padre = await backend.info(actual.parentId);
        // el primer ancestro con un año (…2026…) es la carpeta del año; su padre es la madre
        if (/(^|[^0-9])20\d{2}([^0-9]|$)/.test(actual.name) && !/(^|[^0-9])20\d{2}([^0-9]|$)/.test(padre.name)) return { id: padre.id, nombre: padre.name, desde: o.etiqueta };
        actual = padre;
      }
    } catch { /* si no se puede subir desde ahí, se prueba con la otra */ }
  }
  return null;
}
