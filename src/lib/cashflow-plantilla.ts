import * as XLSX from "xlsx";

const meses = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const norm = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
export type MesPlan = { mes: string; inicio: number; ingresos: number; egresos: number; cierre: number };
export type DetallePlan = { fila:number; concepto:string; valores:Array<number|null> };
export type PlanImportado = { anio: number; hoja: string; meses: MesPlan[]; detalle: DetallePlan[] };
export const maxPlanBytes = 2 * 1024 * 1024;

export function leerPlantilla(bytes: Uint8Array, nombre: string, anioIngresado?: number): PlanImportado {
  const ext = nombre.toLowerCase().match(/\.(xls|xlsx)$/)?.[1];
  const ole = [208,207,17,224,161,177,26,225].every((n,i) => bytes[i] === n);
  const zip = bytes[0] === 80 && bytes[1] === 75 && bytes[2] === 3 && bytes[3] === 4;
  if (!ext || (ext === "xls" && !ole) || (ext === "xlsx" && !zip) || bytes.length > maxPlanBytes) {
    throw new Error("Elegí un archivo Excel .xls o .xlsx válido de hasta 2 MB.");
  }
  if (zip) {
    // Acotar el tamaño descomprimido antes de leer el archivo de la plantilla.
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let e = bytes.length - 22;
    for (; e >= Math.max(0, bytes.length - 65557); e--) {
      if (v.getUint32(e, true) === 0x06054b50 && e + 22 + v.getUint16(e + 20, true) === bytes.length) break;
    }
    if (e < Math.max(0, bytes.length - 65557)) throw new Error("El archivo XLSX está incompleto.");
    const count = v.getUint16(e + 10, true);
    let item = v.getUint32(e + 16, true), sum = 0;
    if (count > 300) throw new Error("El archivo tiene demasiados elementos.");
    for (let n = 0; n < count; n++) {
      if (item + 46 > e || v.getUint32(item, true) !== 0x02014b50) throw new Error("No se pudo verificar la estructura del XLSX.");
      sum += v.getUint32(item + 24, true);
      if (sum > 12 * 1024 * 1024) throw new Error("El archivo Excel descomprimido supera el límite.");
      item += 46 + v.getUint16(item + 28, true) + v.getUint16(item + 30, true) + v.getUint16(item + 32, true);
    }
  }
  const libro = XLSX.read(bytes, { type: "array", sheetRows: 75, cellHTML: false, cellFormula: false, bookVBA: false });
  const candidatas: Array<{ hoja:string; filas:unknown[][]; inicio:number; columnas:number[] }> = [];
  for (const hoja of libro.SheetNames.slice(0, 20)) {
    const sheet = libro.Sheets[hoja];
    const filas = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null, range: "A1:AZ75" });
    for (let i = 0; i < Math.min(20, filas.length); i++) {
      const columnas = meses.map(m => filas[i].findIndex(v => norm(v) === m));
      if (columnas.every((x,j) => x >= 0 && (j === 0 || x === columnas[j - 1] + 1))) {
        candidatas.push({ hoja, filas, inicio: i, columnas }); break;
      }
    }
  }
  if (candidatas.length !== 1) throw new Error(candidatas.length ? "El archivo tiene más de una hoja con los doce meses. Dejá solo la hoja a importar en una copia." : "No encontré una fila con los doce meses de enero a diciembre.");
  const { hoja, filas, inicio, columnas } = candidatas[0];
  const años = Array.from(new Set((hoja + " " + nombre).match(/\b20[0-9]{2}\b/g)?.map(Number) ?? []));
  const anio = anioIngresado ?? (años.length === 1 ? años[0] : 0);
  if (!Number.isInteger(anio) || anio < 2000 || anio > 2099) throw new Error("Indicá el año de la proyección.");
  if (años.length === 1 && anio !== años[0]) throw new Error("El año indicado no coincide con el año de la hoja o del archivo.");
  const buscar = (pred: (s:string)=>boolean, desde: number, hasta: number) =>
    filas.findIndex((row,i) => i >= desde && i <= hasta && row.slice(0,columnas[0]).map(norm).some(pred));
  const abre = buscar(s => s.startsWith("saldo al inicio") || s === "saldo inicial", inicio+1, inicio+12);
  const cierra = buscar(s => s.startsWith("saldo al cierre") || s === "saldo final", abre+1, inicio+14);
  const ing = buscar(s => s === "ingresos" || s === "total ingresos", abre+1, cierra-1);
  const eg = buscar(s => s === "egresos" || s === "total egresos", abre+1, cierra-1);
  if ([abre,cierra,ing,eg].some(n=>n<0)) throw new Error("No encontré el resumen de saldo inicial, ingresos, egresos y saldo al cierre en el encabezado de la plantilla.");
  const valor = (row:number,col:number,mes:string) => {
    const n = filas[row]?.[col];
    if (typeof n !== "number" || !Number.isFinite(n) || Math.abs(n)>1e15) throw new Error("Falta un importe numérico en " + mes + ", fila " + (row+1) + ". Guardá el Excel después de recalcular las fórmulas.");
    return n;
  };
  const datos = columnas.map((col,i) => ({
    mes: anio + "-" + String(i+1).padStart(2,"0"), inicio: valor(abre,col,meses[i]),
    ingresos: valor(ing,col,meses[i]), egresos: valor(eg,col,meses[i]), cierre: valor(cierra,col,meses[i]),
  }));
  const signo = datos.find(p=>p.egresos!==0)?.egresos ?? 0;
  const factor = signo<0?-1:1;
  datos.forEach((p,i)=>{
    p.egresos *= factor;
    if (Math.abs(p.inicio + p.ingresos - p.egresos - p.cierre) > 0.05 ||
      (i>0 && Math.abs(p.inicio-datos[i-1].cierre)>0.05)) {
      throw new Error("El saldo de " + meses[i] + " no cierra con los ingresos y egresos o no coincide con el mes anterior.");
    }
  });
  const detalle: DetallePlan[] = filas.slice(cierra + 1).flatMap((row,i) => {
    const concepto = row.slice(0,columnas[0]).map(x=>typeof x==="string"?x.trim():"").filter(Boolean).join(" ");
    if (!concepto) return [];
    const valores = columnas.map(c => {
      const v=row[c];
      if (v===null||v===undefined||v==="") return null;
      if (typeof v!=="number"||!Number.isFinite(v)) throw new Error("Hay un importe sin recalcular en el detalle de "+concepto+".");
      return v;
    });
    return [ { fila:cierra+i+2, concepto, valores } ];
  });
  return { anio, hoja, meses: datos, detalle };
}
