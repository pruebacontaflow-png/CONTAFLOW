/** Qué comprobantes forman una fila armada con el sistema (para abrir el detalle al hacer clic en un importe). */
export type RefDetalle = { sentido:"ingreso"|"egreso"; rubros:string[]; sub?:string; medio?:string };
/** valores = proyección del mes; reales = lo que efectivamente pasó (solo meses terminados; null si el mes no terminó). */
export type FilaPlan = { fila:number; concepto:string; valores:Array<number|null>; reales?:Array<number|null>; ref?:RefDetalle };
export type FilaVisual = { tipo:"separador"; id:string } | {
  tipo:"rubro"; id:string; fila:FilaPlan; etiqueta:string;
  seccion:"ingresos"|"egresos"|"general"; rol:"seccion"|"subtitulo"|"grupo"|"detalle"; grupoId:string|null;
};

function normalizar(t:string) {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
}

export function agruparFilasPlan(filas:FilaPlan[]):FilaVisual[]{
  const salida:FilaVisual[]=[];
  let seccion:"ingresos"|"egresos"|"general"="general", grupoId:string|null=null, huboIngresos=false;
  for(const fila of filas){
    const id=String(fila.fila), etiqueta=fila.concepto.trim().replace(/^\.\s*/,""), n=normalizar(etiqueta);
    if(n==="ingresos"||n==="egresos"){
      if(n==="egresos"&&huboIngresos&&seccion==="ingresos")salida.push({tipo:"separador",id:"separar-"+id});
      seccion=n;grupoId=null;huboIngresos=huboIngresos||n==="ingresos";
      salida.push({tipo:"rubro",id,fila,etiqueta,seccion,rol:"seccion",grupoId:null});
    } else if(seccion==="egresos" && /^(egresos operativos|egresos financieros)$/.test(n)){
      grupoId=id;
      salida.push({tipo:"rubro",id,fila,etiqueta,seccion,rol:"grupo",grupoId:null});
    } else if (/^(cobranzas por ventas|egresos operativos|egresos financieros)$/.test(n)){
      grupoId=null;salida.push({tipo:"rubro",id,fila,etiqueta,seccion,rol:"subtitulo",grupoId:null});
    } else if (seccion==="ingresos" && (/^\s*\./.test(fila.concepto)||/^caja(?:\s|$)|^banco(?:\s|$)/.test(n))){
      grupoId=id;
      const nombre=/^caja(?:\s|$)/.test(n)?"Caja":etiqueta;
      salida.push({tipo:"rubro",id,fila,etiqueta:nombre,seccion,rol:"grupo",grupoId:null});
    } else {
      salida.push({tipo:"rubro",id,fila,etiqueta,seccion,rol:"detalle",grupoId});
    }
  }
  return salida;
}
