"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, ReferenceLine } from "recharts";
import { agruparFilasPlan } from "@/lib/cashflow-grupos";
import type { MonedaFlujo } from "@/lib/cashflow-proyeccion";

type Filtros={desde:string;hasta:string;moneda:MonedaFlujo;tc:string};
type Cifras={inicio:number;ingresos:number;egresos:number;neto:number;cierre:number};
type Mes={id:string;mes:string;cifras:Cifras|null;sinCotizacion:boolean;parcial:boolean};
type Reporte={anio:number;archivo:string;monedaOrigen:string;borrador:boolean;meses:Mes[];detalle:Array<{fila:number;concepto:string;valores:Array<number|null>}>};
const card:CSSProperties={background:"var(--color-card)",borderRadius:12,border:"1px solid var(--color-border)",padding:16,marginBottom:16,minWidth:0};
const col:CSSProperties={textAlign:"right",whiteSpace:"nowrap",fontVariantNumeric:"tabular-nums"};
const name:CSSProperties={position:"sticky",left:0,minWidth:178,zIndex:1,boxShadow:"2px 0 0 var(--c-line)"};
const monthLabels=["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
const def:Array<{key:keyof Cifras;label:string;color?:string}>=[
  {key:"inicio",label:"Saldo inicial"},{key:"ingresos",label:"Ingresos",color:"var(--color-positive-text)"},
  {key:"egresos",label:"Egresos",color:"var(--color-negative-text)"},{key:"neto",label:"Flujo de caja neto"},{key:"cierre",label:"Saldo al cierre",color:"var(--color-positive-text)"}
];
const resumenNormal=(k:keyof Cifras)=>k==="ingresos"||k==="egresos"||k==="neto";
const tonos:Record<keyof Cifras,string>={inicio:"plan-saldo",ingresos:"plan-ingreso",egresos:"plan-egreso",neto:"plan-neto",cierre:"plan-saldo"};
export function ProyeccionExcel({filtros,revision,children}:{filtros:Filtros;revision:number;children?:ReactNode}){
  const [data,setData]=useState<Reporte[]|null>(null), [error,setError]=useState("");
  const [cerrados,setCerrados]=useState<Record<string,boolean>>({});
  const [huella,setHuella]=useState("");
  const [descargando,setDescargando]=useState(false);
  const [exportError,setExportError]=useState("");
  const vigente=huella===JSON.stringify(filtros);
  async function exportar(formato:"xls"|"xlsx"){
    if(!data?.length||!vigente||descargando)return;
    setDescargando(true);setExportError("");
    try{
      const {descargarExcelCashFlow}=await import("@/lib/cashflow-exportar");
      descargarExcelCashFlow(data,filtros,formato);
    }catch{
      setExportError("No se pudo generar la descarga. Volvé a intentar.");
    }finally{setDescargando(false);}
  }
  useEffect(()=>{
    const abort=new AbortController();setData(null);setError("");setExportError("");setHuella("");
    const q=new URLSearchParams({desde:filtros.desde,hasta:filtros.hasta,moneda:filtros.moneda});
    if(filtros.tc)q.set("tc",filtros.tc);
    fetch("/api/cashflow/proyeccion?"+q,{cache:"no-store",signal:abort.signal}).then(async r=>{
      const v=await r.json();
      if(!r.ok||!Array.isArray(v.reportes))throw new Error(v.error||"No se pudo leer la proyección.");
      if(!abort.signal.aborted){setData(v.reportes);setHuella(JSON.stringify(filtros));}
    }).catch(e=>{if(!abort.signal.aborted)setError(e.message);});
    return ()=>abort.abort();
  },[filtros,revision]);
  const fmt=new Intl.NumberFormat("es-AR",{style:"currency",currency:filtros.moneda,currencyDisplay:"code"});
  const money=(v:number|null|undefined)=>v==null?"—":fmt.format(v);
  return <><section aria-label="Cash Flow Proyectado del Excel">
    {error&&<p role="alert" style={card}>{error}</p>}
    {!error&&!data&&<p role="status" style={card}>Leyendo el Excel proyectado…</p>}
    {data?.length===0&&<div style={card}><h2>Proyección del Excel</h2><p>No hay una proyección para ese período. Elegí el año de la plantilla o cargá el archivo arriba.</p></div>}
    {data?.map(r=>{
      const falta=r.meses.some(m=>m.sinCotizacion);
      const primero=r.meses[0]?.cifras,ultimo=r.meses[r.meses.length-1]?.cifras;
      const total=(k:keyof Cifras)=>k==="inicio"?primero?.inicio:k==="cierre"?ultimo?.cierre:falta?null:r.meses.reduce((a,m)=>a+(m.cifras?.[k]??0),0);
      const tabla=r.meses.map(m=>({label:monthLabels[Number(m.id.slice(5))-1],ingresos:m.cifras?.ingresos??null,egresos:m.cifras?.egresos??null}));
      const anual=r.meses.length===12;
      return <article key={r.anio}>
        <div style={card}>
          <h2 style={{fontSize:16,fontWeight:700,margin:0}}>Cash Flow: Proyección Vs. Real</h2>
        </div>
          {r.meses.some(m=>m.parcial)&&<p style={{fontSize:12,margin:"6px 0 0"}}>La plantilla proyecta por mes completo; los meses parciales del filtro se muestran completos, sin prorratear.</p>}
          {falta&&<p role="status" style={{fontSize:13,color:"var(--color-warning-text)"}}>Hay meses sin cotización. Podés ingresar arriba un tipo de cambio de prueba.</p>}
        <div role="group" aria-label="Ingresos y egresos proyectados por mes" style={{...card,padding:"7px 10px",marginBottom:10}}>
          <div style={{display:"flex",justifyContent:"flex-end",alignItems:"center",gap:4,flexWrap:"wrap"}}>
            <div style={{fontSize:9}}><span style={{color:"var(--color-positive-text)"}}>● Ingresos</span>{"  "}<span style={{color:"var(--color-negative-text)"}}>● Egresos</span></div>
          </div>
          <ResponsiveContainer width="100%" height={88}>
            <BarChart data={tabla} margin={{top:4,right:6,bottom:0,left:0}}><XAxis dataKey="label" height={16} tick={{fontSize:9}}/><YAxis width={34} tickCount={3} tick={{fontSize:9}} tickFormatter={v=>new Intl.NumberFormat("es-AR",{notation:"compact"}).format(v)}/>
              <Tooltip formatter={v=>money(Number(v))}/><ReferenceLine y={0} stroke="var(--c-line-2)"/>
              <Bar dataKey="ingresos" name="Ingresos" fill="var(--chart-positive)"/><Bar dataKey="egresos" name="Egresos" fill="var(--chart-negative)"/>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div style={{...card,overflowX:"auto",padding:0}}>
          <table className="data-table plan-tabla" aria-label="Plan por mes y rubro">
            <thead><tr><th scope="col" style={name}>Concepto</th>{r.meses.map(m=><th key={m.id} title={m.mes} scope="col" style={{...col,textAlign:"center"}}>{monthLabels[Number(m.id.slice(5))-1]}</th>)}<th scope="col" style={col}>{anual?"Anual":"Período"}</th></tr></thead>
            <tbody>
              {def.map(d=><tr key={d.key} className={"cashflow-destacado "+tonos[d.key]+(resumenNormal(d.key)?" plan-resumen-normal":"")} style={{fontWeight:resumenNormal(d.key)?400:700}}><th scope="row" style={name}>{d.label}</th>
                {r.meses.map(m=><td key={m.id} style={{...col,color:d.color}}>{money(m.cifras?.[d.key])}</td>)}<td style={{...col,color:d.color}}>{money(total(d.key))}</td></tr>)}
              {r.detalle.length>0&&<tr className="cashflow-destacado"><th scope="row" colSpan={r.meses.length+2} style={{background:"var(--c-surface-2)",textAlign:"left"}}>Detalle de rubros de la plantilla</th></tr>}
              {agruparFilasPlan(r.detalle).map(row=>{
                if(row.tipo==="separador")return <tr key={row.id} className="plan-separador" aria-hidden="true"><td colSpan={r.meses.length+2} /></tr>;
                const {fila,rol,seccion}=row, id=r.anio+"-"+row.id, esGrupo=rol==="grupo";
                if(row.grupoId&&cerrados[r.anio+"-"+row.grupoId])return null;
                const destacado=rol!=="detalle";
                const clase="plan-"+rol+" plan-bloque-"+seccion+(destacado?" cashflow-destacado":"")+(row.grupoId?" plan-hijo":"");
                return <tr key={id} className={clase} style={destacado?{fontWeight:700}:undefined}>
                  <th scope="row" style={{...name,paddingLeft:row.grupoId?34:esGrupo?18:destacado?10:24,fontWeight:destacado?700:400}}>
                    {esGrupo?<button type="button" className="plan-grupo-control" aria-expanded={!cerrados[id]} onClick={()=>setCerrados(prev=>({...prev,[id]:!prev[id]}))}>
                      <span className="plan-grupo-flecha" aria-hidden="true">{cerrados[id]?"▸":"▾"}</span>{row.etiqueta}
                    </button>:row.etiqueta}
                  </th>
                  {fila.valores.map((v,i)=><td key={r.meses[i].id} style={col}>{money(v)}</td>)}
                  <td style={col}>{money(fila.valores.some(v=>v===null)?null:fila.valores.reduce<number>((a,v)=>a+(v??0),0))}</td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      </article>;
    })}
  </section>
    {children}
    {data && data.length>0 && <footer aria-label="Exportar Cash Flow" style={{...card,display:"flex",flexWrap:"wrap",alignItems:"center",gap:8,marginTop:12}}>
      <span style={{fontWeight:600,marginRight:"auto"}}>Exportar Cash Flow</span>
      <button className="plan-exportar" type="button" disabled={descargando||!vigente} onClick={()=>void exportar("xls")}>Descargar XLS</button>
      <button className="plan-exportar" type="button" disabled={descargando||!vigente} onClick={()=>void exportar("xlsx")}>Descargar XLSX</button>
      {exportError&&<p role="alert" style={{color:"var(--color-negative-text)",width:"100%",margin:0}}>{exportError}</p>}
    </footer>}
  </>;
}
