/**
 * Banco de cada cuenta según los tres primeros dígitos del CBU (el código de la entidad financiera).
 *
 * FUENTE OFICIAL: Banco Central de la República Argentina, Comunicación "B" 13179 del 21/05/2026 (actualización al 15/05/2026 de la nómina de cuentas
 * corrientes en el BCRA y de los códigos de entidades): Cuadro I (bancos; el «Nro. Cta.» es el código de la entidad) y Cuadro III (códigos de tres dígitos de las
 * compañías financieras y la Caja de Valores). https://www.bcra.gob.ar/archivos/Pdfs/comytexord/B13179.pdf
 * Los nombres son la denominación del BCRA, sin la forma societaria (S.A., S.A.U.). Para actualizar la tabla se reemplaza por la comunicación más nueva del BCRA.
 * Este archivo no tiene dependencias del servidor: lo usan la API y también las pantallas del navegador.
 */
export const FUENTE_BANCOS_BCRA = "BCRA, Comunicación «B» 13179 (21/05/2026), Cuadros I y III";

export const BANCOS_BCRA: Record<string, string> = {
  "007": "Banco de Galicia y Buenos Aires",
  "011": "Banco de la Nación Argentina",
  "014": "Banco de la Provincia de Buenos Aires",
  "015": "Industrial and Commercial Bank of China (Argentina)",
  "016": "Citibank N.A.",
  "017": "Banco BBVA Argentina",
  "020": "Banco de la Provincia de Córdoba",
  "027": "Banco Supervielle",
  "029": "Banco de la Ciudad de Buenos Aires",
  "034": "Banco Patagonia",
  "044": "Banco Hipotecario",
  "045": "Banco de San Juan",
  "065": "Banco Municipal de Rosario",
  "072": "Banco Santander Argentina",
  "083": "Banco del Chubut",
  "086": "Banco de Santa Cruz",
  "093": "Banco de la Pampa",
  "094": "Banco de Corrientes",
  "097": "Banco Provincia del Neuquén",
  "131": "Bank of China Limited, Sucursal Buenos Aires",
  "143": "Brubank",
  "147": "Bibank",
  "165": "J P Morgan Chase Bank, National Association (Sucursal Buenos Aires)",
  "191": "Banco Credicoop Cooperativo Limitado",
  "198": "Banco de Valores",
  "247": "Banco Roela",
  "254": "Banco Mariva",
  "266": "BNP Paribas",
  "268": "Banco Provincia de Tierra del Fuego",
  "269": "Banco de la República Oriental del Uruguay",
  "277": "Banco Saenz",
  "281": "Banco Meridian",
  "285": "Banco Macro",
  "299": "Banco Comafi",
  "300": "Banco de Inversión y Comercio Exterior",
  "301": "Banco Piano",
  "305": "Banco Julio",
  "309": "Banco Rioja",
  "310": "Banco del Sol",
  "311": "Nuevo Banco del Chaco",
  "312": "Banco Voii",
  "315": "Banco de Formosa",
  "319": "Banco CMF",
  "321": "Banco de Santiago del Estero",
  "322": "Banco Industrial",
  "330": "Nuevo Banco de Santa Fe",
  "331": "Banco Cetelem Argentina",
  "332": "Banco de Servicios Financieros Carrefour",
  "338": "Banco de Servicios y Transacciones",
  "339": "RCI Banque",
  "340": "BACS Banco de Credito y Securitizacion",
  "341": "Banco Masventas",
  "384": "Ualá Bank",
  "386": "Nuevo Banco de Entre Ríos",
  "389": "Banco Columbia",
  "408": "Compañía Financiera Argentina",
  "413": "Montemar Compañía Financiera",
  "415": "Reba Compañía Financiera",
  "426": "Banco BICA",
  "431": "Banco Coinag",
  "432": "Banco de Comercio",
  "434": "Crédito Regional Compañía Financiera",
  "435": "Banco Sucrédito Regional",
  "437": "Volkswagen Financial Services Compañía Financiera",
  "440": "FCA Compañía Financiera",
  "441": "GPAT Compañía Financiera",
  "442": "Mercedes-Benz Compañía Financiera Argentina",
  "443": "Rombo Compañía Financiera",
  "444": "John Deere Credit Compañía Financiera",
  "445": "PSA Finance Argentina Compañía Financiera",
  "446": "Toyota Compañía Financiera de Argentina",
  "448": "Banco Dino",
  "449": "Caja de Valores",
  "453": "Naranja Digital Compañía Financiera",
};

export const BANCO_BILLETERA_VIRTUAL = "Billetera virtual (CVU)";
export const BANCO_ALIAS_SIN_CBU = "Alias (sin CBU)";

/**
 * Nombre del banco a partir de un CBU o de lo que haya en el campo CBU:
 *  - 22 dígitos que empiezan con 000 → «Billetera virtual (CVU)» (las cuentas virtuales no pertenecen a un banco);
 *  - 22 dígitos con un código que está en la tabla del BCRA → el banco;
 *  - un alias (texto con letras, sin CBU) → «Alias (sin CBU)»;
 *  - cualquier otro caso (código que no figura en la tabla, número incompleto, vacío) → "": no se completa a mano.
 */
export function bancoPorCbu(valor: string | null | undefined): string {
  const t = String(valor ?? "").trim();
  if (!t) return "";
  const digitos = t.replace(/[\s.-]/g, "");
  if (/^\d{22}$/.test(digitos)) {
    const cod = digitos.slice(0, 3);
    return cod === "000" ? BANCO_BILLETERA_VIRTUAL : BANCOS_BCRA[cod] ?? "";
  }
  if (/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(t) && !/^\d+$/.test(digitos)) return BANCO_ALIAS_SIN_CBU;
  return "";
}
