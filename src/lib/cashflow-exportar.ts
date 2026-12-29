import * as XLSX from "xlsx";
import { agruparFilasPlan, type FilaPlan } from "@/lib/cashflow-grupos";

export type FormatoCashFlow = "xls" | "xlsx";
type Cifras = { inicio:number; ingresos:number; egresos:number; neto:number; cierre:number };
export type VistaExportable = {
  anio:number; archivo:string; monedaOrigen:string; borrador:boolean;
  origen?:"excel"|"sistema";
  meses:Array<{id:string;mes:string;cifras:Cifras|null;real?:(Cifras&{ajuste:number})|null;sinCotizacion:boolean;parcial:boolean;ajuste?:number}>;
  detalle:FilaPlan[];
  detalleReal?:FilaPlan[];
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
      ["Archivo de origen",r.archivo,"Estado",r.borrador?"Vista previa local":r.origen==="sistema"?"Sin proyección cargada: proyección del sistema + real":"Proyección del Excel"],
      ["Conversión",filtros.tc?"Tipo de cambio de prueba: "+filtros.tc+" ARS/USD":"Cotización registrada al cierre del mes, si aplica"],
    ];
    if(r.meses.some(m=>m.parcial))filas.push(["Los meses se muestran completos, sin prorrateo por días."]);
    if(falta)filas.push(["Algunos meses no tienen cotización. Las celdas vacías no significan cero."]);
    // Una columna de proyección por mes y, en los meses terminados, una de real al lado.
    const hayReal=r.meses.some(m=>m.real);
    const encabezado=["Concepto",...r.meses.flatMap(m=>m.real?[m.mes+" Proy.",m.mes+" Real"]:[hayReal?m.mes+" Proy.":m.mes]),(r.meses.length===12?"Anual":"Período")+(hayReal?" Proy.":"")];
    if(hayReal)encabezado.push((r.meses.length===12?"Anual":"Período")+" Real");
    filas.push([],encabezado);
    const primera=filas.length;
    const hayAjuste=r.meses.some(m=>Math.abs(m.real?.ajuste??0)>=1);
    const fila=(label:string,proy:Array<number|null|undefined>,real:Array<number|null|undefined>|null,totProy:number|null|undefined,totReal:number|null|undefined)=>{
      const celdas:Array<string|number|null|undefined>=[label];
      r.meses.forEach((m,i)=>{celdas.push(proy[i]);if(m.real)celdas.push(real?real[i]:null);});
      celdas.push(totProy);if(hayReal)celdas.push(totReal);
      filas.push(celdas);
    };
    const ultimoReal=[...r.meses].reverse().find(m=>m.real)?.real;
    const primerReal=r.meses.find(m=>m.real)?.real;
    for(const [k,label] of conceptos){
      if(k==="cierre"&&hayAjuste)fila("Ajuste por extractos faltantes (real)",r.meses.map(()=>null),r.meses.map(m=>m.real&&Math.abs(m.real.ajuste)>=1?m.real.ajuste:null),null,r.meses.reduce((a,m)=>a+(m.real?.ajuste??0),0));
      fila(label,r.meses.map(m=>m.cifras?.[k]??null),r.meses.map(m=>m.real?.[k]??null),total(k)??null,
        k==="inicio"?primerReal?.inicio:k==="cierre"?ultimoReal?.cierre:r.meses.reduce((a,m)=>a+(m.real?.[k]??0),0));
    }
    if(r.detalle.length)filas.push([],[r.origen==="sistema"?"Detalle por rubro (proyección y real)":"Detalle de rubros de la plantilla (proyección)"]);
    for(const row of agruparFilasPlan(r.detalle)){
      if(row.tipo==="separador"){filas.push([]);continue;}
      const vals=row.fila.valores, reales=row.fila.reales;
      const suma=vals.some(v=>v===null)?null:vals.reduce<number>((acc,v)=>acc+(v??0),0);
      const sumaR=reales&&reales.some(v=>v!==null)?reales.reduce<number>((acc,v)=>acc+(v??0),0):null;
      fila((row.grupoId?"    ":"")+row.etiqueta,vals,reales??null,suma,sumaR);
    }
    if(r.detalleReal?.length){
      filas.push([],["Real por rubro (datos del sistema, meses terminados)"]);
      for(const f of r.detalleReal){
        const reales=f.reales??[];
        fila(f.concepto.trim().replace(/^\.\s*/,""),r.meses.map(()=>null),reales,null,reales.some(v=>v!==null)?reales.reduce<number>((a,v)=>a+(v??0),0):null);
      }
    }
    const sh=XLSX.utils.aoa_to_sheet(filas);
    const ncols=1+r.meses.reduce((a,m)=>a+(m.real?2:1),0)+(hayReal?2:1);
    sh["!cols"]=[{wch:43},...Array.from({length:ncols-1},()=>({wch:19}))];
    const numFmt='#,##0.00;[Red](#,##0.00)';
    for(let i=primera;i<filas.length;i++)for(let j=1;j<ncols;j++){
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
