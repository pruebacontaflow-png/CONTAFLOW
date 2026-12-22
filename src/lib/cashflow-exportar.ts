import * as XLSX from "xlsx";
import { agruparFilasPlan, type FilaPlan } from "@/lib/cashflow-grupos";

export type FormatoCashFlow = "xls" | "xlsx";
type Cifras = { inicio:number; ingresos:number; egresos:number; neto:number; cierre:number };
export type VistaExportable = {
  anio:number; archivo:string; monedaOrigen:string; borrador:boolean;
  origen?:"excel"|"sistema";
  meses:Array<{id:string;mes:string;cifras:Cifras|null;sinCotizacion:boolean;parcial:boolean;ajuste?:number}>;
  detalle:FilaPlan[];
};
type FiltrosExportacion={desde:string;hasta:string;moneda:"ARS"|"USD";tc:string};
const conceptos:Array<[keyof Cifras,string]>=[
  ["inicio","Saldo inicial"],["ingresos","Ingresos"],["egresos","Egresos"],
  ["neto","Flujo de caja neto"],["cierre","Saldo al cierre"],
];

export function armarExcelCashFlow(reportes:VistaExportable[],filtros:FiltrosExportacion) {
  const libro=XLSX.utils.book_new();
  for(const r of reportes){
    const falta=r.meses.some(m=>m.sinCotizacion);
    const total=(k:keyof Cifras)=>k==="inicio"?r.meses[0]?.cifras?.inicio:
      k==="cierre"?r.meses[r.meses.length-1]?.cifras?.cierre:
      falta?null:r.meses.reduce((a,m)=>a+(m.cifras?.[k]??0),0);
    const filas:Array<Array<string|number|null|undefined>>=[
      ["Cash Flow: Proyección Vs. Real "+r.anio],
      ["Moneda de visualización",filtros.moneda,"Moneda de origen",r.monedaOrigen],
      ["Fecha desde",filtros.desde,"Fecha hasta",filtros.hasta],
      ["Archivo de origen",r.archivo,"Estado",r.borrador?"Vista previa local":r.origen==="sistema"?"Datos del sistema (real + proyección)":"Proyección del Excel"],
      ["Conversión",filtros.tc?"Tipo de cambio de prueba: "+filtros.tc+" ARS/USD":"Cotización registrada al cierre del mes, si aplica"],
    ];
    if(r.meses.some(m=>m.parcial))filas.push(["Los meses se muestran completos, sin prorrateo por días."]);
    if(falta)filas.push(["Algunos meses no tienen cotización. Las celdas vacías no significan cero."]);
    filas.push([],["Concepto",...r.meses.map(m=>m.mes),r.meses.length===12?"Anual":"Período"]);
    const primera=filas.length;
    const hayAjuste=r.meses.some(m=>Math.abs(m.ajuste??0)>=1);
    for(const [k,label] of conceptos){
      if(k==="cierre"&&hayAjuste)filas.push(["Ajuste por extractos faltantes",...r.meses.map(m=>Math.abs(m.ajuste??0)>=1?m.ajuste:null),r.meses.reduce((a,m)=>a+(m.ajuste??0),0)]);
      filas.push([label,...r.meses.map(m=>m.cifras?.[k]??null),total(k)]);
    }
    if(r.detalle.length)filas.push([],["Detalle de rubros de la plantilla"]);
    for(const row of agruparFilasPlan(r.detalle)){
      if(row.tipo==="separador"){filas.push([]);continue;}
      const vals=row.fila.valores;
      const suma=vals.some(v=>v===null)?null:vals.reduce<number>((acc,v)=>acc+(v??0),0);
      filas.push([(row.grupoId?"    ":"")+row.etiqueta,...vals,suma]);
    }
    const sh=XLSX.utils.aoa_to_sheet(filas);
    sh["!cols"]=[{wch:43},...r.meses.map(()=>({wch:19})),{wch:21}];
    const numFmt='#,##0.00;[Red](#,##0.00)';
    for(let i=primera;i<filas.length;i++)for(let j=1;j<r.meses.length+2;j++){
      const celda=sh[XLSX.utils.encode_cell({r:i,c:j})];
      if(celda?.t==="n")celda.z=numFmt;
    }
    XLSX.utils.book_append_sheet(libro,sh,String(r.anio));
  }
  return libro;
}

export function descargarExcelCashFlow(reportes:VistaExportable[], filtros:FiltrosExportacion, formato:FormatoCashFlow) {
  if(!reportes.length) return;
  const libro=armarExcelCashFlow(reportes,filtros);
  const nombre="ContaFlow_CashFlow_"+filtros.desde+"_al_"+filtros.hasta+"_"+filtros.moneda+"."+formato;
  XLSX.writeFile(libro,nombre,{bookType:formato==="xls"?"biff8":"xlsx",compression:formato==="xlsx"});
}
