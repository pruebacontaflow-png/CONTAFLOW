"use client";
import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, ReferenceLine } from "recharts";
import { agruparFilasPlan, type RefDetalle } from "@/lib/cashflow-grupos";
import type { MonedaFlujo } from "@/lib/cashflow-proyeccion";

type Filtros={desde:string;hasta:string;moneda:MonedaFlujo;tc:string};
type Cifras={inicio:number;ingresos:number;egresos:number;neto:number;cierre:number};
type Mes={id:string;mes:string;cifras:Cifras|null;sinCotizacion:boolean;parcial:boolean;ajuste?:number;tipo?:"cerrado"|"actual"|"futuro"};
type Reporte={anio:number;archivo:string;monedaOrigen:string;borrador:boolean;origen?:"excel"|"sistema";avisos?:string[];meses:Mes[];detalle:Array<{fila:number;concepto:string;valores:Array<number|null>;ref?:RefDetalle}>};
type Item={fecha:string;rubro:string;sub:string;flujo:"real"|"proyectado";estado:string;importe:number;moneda:string;importeOrigen:number;aproximado:boolean;texto:string;extra?:string;href?:string};
type Seleccion={mes:string;ref:RefDetalle;titulo:string};
const etiquetaEstado:Record<string,string>={conciliado:"Conciliado",sin_conciliar:"Sin conciliar",sin_comprobante:"Sin comprobante",caja:"Caja",pendiente:"Pendiente",vencido:"Vencido",esperado:"Esperado",estimado:"Estimado"};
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
  const [sel,setSel]=useState<Seleccion|null>(null);
  const [detalle,setDetalle]=useState<{items:Item[];total:number}|null>(null);
  const [errorDetalle,setErrorDetalle]=useState("");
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
    const abort=new AbortController();setData(null);setError("");setExportError("");setHuella("");setSel(null);
    const q=new URLSearchParams({desde:filtros.desde,hasta:filtros.hasta,moneda:filtros.moneda});
    if(filtros.tc)q.set("tc",filtros.tc);
    fetch("/api/cashflow/proyeccion?"+q,{cache:"no-store",signal:abort.signal}).then(async r=>{
      const v=await r.json();
      if(!r.ok||!Array.isArray(v.reportes))throw new Error(v.error||"No se pudo leer la proyección.");
      if(!abort.signal.aborted){setData(v.reportes);setHuella(JSON.stringify(filtros));}
    }).catch(e=>{if(!abort.signal.aborted)setError(e.message);});
    return ()=>abort.abort();
  },[filtros,revision]);
  useEffect(()=>{
    if(!sel){setDetalle(null);return;}
    const abort=new AbortController();setDetalle(null);setErrorDetalle("");
    const q=new URLSearchParams({desde:filtros.desde,hasta:filtros.hasta,moneda:filtros.moneda,detalle:"1",mes:sel.mes,ref:JSON.stringify(sel.ref)});
    if(filtros.tc)q.set("tc",filtros.tc);
    fetch("/api/cashflow/sistema?"+q,{cache:"no-store",signal:abort.signal}).then(async r=>{
      const v=await r.json();
      if(!r.ok||!Array.isArray(v.items))throw new Error(v.error||"No se pudo leer el detalle.");
      if(!abort.signal.aborted)setDetalle(v);
    }).catch(e=>{if(!abort.signal.aborted)setErrorDetalle(e.message);});
    return ()=>abort.abort();
  },[sel,filtros]);
  const fmt=new Intl.NumberFormat("es-AR",{style:"currency",currency:filtros.moneda,currencyDisplay:"code"});
  const money=(v:number|null|undefined)=>v==null?"—":fmt.format(v);
  return <><section aria-label="Cash Flow: Proyección Vs. Real">
    {error&&<p role="alert" style={card}>{error}</p>}
    {!error&&!data&&<p role="status" style={card}>Leyendo el Cash Flow…</p>}
    {data?.length===0&&<div style={card}><h2>Proyección del Excel</h2><p>No hay una proyección para ese período. Elegí el año de la plantilla o cargá el archivo arriba.</p></div>}
    {data?.map(r=>{
      const falta=r.meses.some(m=>m.sinCotizacion);
      const primero=r.meses[0]?.cifras,ultimo=r.meses[r.meses.length-1]?.cifras;
      const total=(k:keyof Cifras)=>k==="inicio"?primero?.inicio:k==="cierre"?ultimo?.cierre:falta?null:r.meses.reduce((a,m)=>a+(m.cifras?.[k]??0),0);
      const tabla=r.meses.map(m=>({label:monthLabels[Number(m.id.slice(5))-1],ingresos:m.cifras?.ingresos??null,egresos:m.cifras?.egresos??null}));
      const anual=r.meses.length===12;
      const delSistema=r.origen==="sistema";
      // Como en el diseño de Mari: arranca abierto el primer grupo de ingresos y cerrados los demás.
      const filasVisuales=agruparFilasPlan(r.detalle);
      const primerGrupo=r.anio+"-"+(filasVisuales.find(f=>f.tipo==="rubro"&&f.seccion==="ingresos"&&f.rol==="grupo") as {id:string}|undefined)?.id;
      const cerrado=(id:string,abierto:string)=>cerrados[id]===undefined?id!==abierto:cerrados[id];
      const hayAjuste=r.meses.some(m=>Math.abs(m.ajuste??0)>=1);
      return <article key={r.anio}>
        <div style={card}>
          <h2 style={{fontSize:16,fontWeight:700,margin:0}} title={r.origen==="sistema"?"Armado con los datos cargados en ContaFlow (extractos, órdenes de pago, recibos, facturas, vencimientos y cajas): meses cerrados = real; mes actual = real más pendiente; meses que vienen = proyección. Hacé clic en un importe para ver los comprobantes.":undefined}>Cash Flow: Proyección Vs. Real</h2>
        </div>
          {delSistema&&r.meses.some(m=>Math.abs(m.ajuste??0)>=1)&&r.meses.filter(m=>Math.abs(m.ajuste??0)>=1).map(m=><p key={m.id} role="status" style={{fontSize:12,margin:"6px 0 0",color:"var(--color-warning-text)"}}>{m.mes}: el saldo real de los extractos al cierre difiere en {money(m.ajuste)} de lo que da el movimiento cargado; faltan movimientos entre extractos. El saldo se reajustó al real.</p>)}
          {delSistema&&(r.avisos??[]).map(a=><p key={a} role="status" style={{fontSize:12,margin:"6px 0 0",color:"var(--color-warning-text)"}}>{a}</p>)}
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
              {def.map(d=><Fragment key={d.key}>
                {d.key==="cierre"&&hayAjuste&&<tr className="cashflow-destacado plan-neto plan-resumen-normal" style={{fontWeight:400}}><th scope="row" style={name}>Ajuste por extractos faltantes</th>{r.meses.map(m=><td key={m.id} style={col}>{Math.abs(m.ajuste??0)>=1?money(m.ajuste):""}</td>)}<td style={col}>{money(r.meses.reduce((a,m)=>a+(m.ajuste??0),0))}</td></tr>}
                <tr className={"cashflow-destacado "+tonos[d.key]+(resumenNormal(d.key)?" plan-resumen-normal":"")} style={{fontWeight:resumenNormal(d.key)?400:700}}><th scope="row" style={name}>{d.label}</th>
                {r.meses.map(m=><td key={m.id} style={{...col,color:d.color}}>{money(m.cifras?.[d.key])}</td>)}<td style={{...col,color:d.color}}>{money(total(d.key))}</td></tr>
              </Fragment>)}
              {r.detalle.length>0&&<tr className="cashflow-destacado"><th scope="row" colSpan={r.meses.length+2} style={{background:"var(--c-surface-2)",textAlign:"left"}}>Detalle de rubros de la plantilla</th></tr>}
              {filasVisuales.map(row=>{
                if(row.tipo==="separador")return <tr key={row.id} className="plan-separador" aria-hidden="true"><td colSpan={r.meses.length+2} /></tr>;
                const {fila,rol,seccion}=row, id=r.anio+"-"+row.id, esGrupo=rol==="grupo";
                if(row.grupoId&&cerrado(r.anio+"-"+row.grupoId,primerGrupo))return null;
                const destacado=rol!=="detalle";
                const clase="plan-"+rol+" plan-bloque-"+seccion+(destacado?" cashflow-destacado":"")+(row.grupoId?" plan-hijo":"");
                return <tr key={id} className={clase} style={destacado?{fontWeight:700}:undefined}>
                  <th scope="row" style={{...name,paddingLeft:row.grupoId?34:esGrupo?18:destacado?10:24,fontWeight:destacado?700:400}}>
                    {esGrupo?<button type="button" className="plan-grupo-control" aria-expanded={!cerrado(id,primerGrupo)} onClick={()=>setCerrados(prev=>({...prev,[id]:!cerrado(id,primerGrupo)}))}>
                      <span className="plan-grupo-flecha" aria-hidden="true">{cerrado(id,primerGrupo)?"▸":"▾"}</span>{row.etiqueta}
                    </button>:row.etiqueta}
                  </th>
                  {fila.valores.map((v,i)=><td key={r.meses[i].id} style={col}>{fila.ref&&v!==null&&Math.abs(v)>=0.005?
                    <button type="button" className="plan-importe-link" title="Ver los comprobantes que forman este importe"
                      onClick={()=>setSel({mes:r.meses[i].id,ref:fila.ref!,titulo:row.etiqueta+" — "+r.meses[i].mes})}>{money(v)}</button>:money(v)}</td>)}
                  <td style={col}>{money(fila.valores.some(v=>v===null)?null:fila.valores.reduce<number>((a,v)=>a+(v??0),0))}</td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      </article>;
    })}
  </section>
    {sel&&<div style={card} role="region" aria-label="Detalle del importe">
      <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}>
        <h3 style={{margin:0,fontSize:14}}>{sel.titulo}</h3>
        <button type="button" className="plan-exportar" onClick={()=>setSel(null)}>Cerrar detalle</button>
      </div>
      {errorDetalle&&<p role="alert" style={{color:"var(--color-negative-text)"}}>{errorDetalle}</p>}
      {!detalle&&!errorDetalle&&<p role="status">Buscando los comprobantes…</p>}
      {detalle&&<div style={{overflowX:"auto",marginTop:8}}>
        <table className="data-table"><thead><tr><th>Fecha</th><th>Comprobante</th><th>Origen</th><th>Estado</th><th style={col}>Importe</th></tr></thead>
          <tbody>{detalle.items.map((i,k)=><tr key={k}>
            <td style={{whiteSpace:"nowrap"}}>{i.fecha.split("-").reverse().join("/")}</td>
            <td>{i.href?<a href={i.href} style={{color:"var(--color-primary-text)"}}>{i.texto}</a>:i.texto}</td>
            <td style={{fontSize:12,color:"var(--c-text-2)"}}>{i.flujo==="real"?"Real":"Proyectado"}{i.extra?" · "+i.extra:""}</td>
            <td><span className={"badge "+(["sin_conciliar","sin_comprobante","vencido"].includes(i.estado)?"badge-yellow":"badge-blue")}>{etiquetaEstado[i.estado]??i.estado}</span></td>
            <td style={col}>{money(i.importe)}{i.moneda!==filtros.moneda&&<small style={{display:"block",color:"var(--c-text-2)"}}>{i.moneda} {new Intl.NumberFormat("es-AR").format(i.importeOrigen)}{i.aproximado?" · cotización aproximada":""}</small>}</td>
          </tr>)}</tbody>
          <tfoot><tr><th colSpan={4} style={{textAlign:"right"}}>Total ({detalle.items.length} comprobantes)</th><th style={col}>{money(detalle.total)}</th></tr></tfoot></table>
      </div>}
    </div>}
    {data?.some(r=>r.origen!=="sistema")&&children}
    {data && data.length>0 && <footer aria-label="Exportar Cash Flow" style={{...card,display:"flex",flexWrap:"wrap",alignItems:"center",gap:8,marginTop:12}}>
      <span style={{fontWeight:600,marginRight:"auto"}}>Exportar Cash Flow</span>
      <button className="plan-exportar" type="button" disabled={descargando||!vigente} onClick={()=>void exportar("xls")}>Descargar XLS</button>
      <button className="plan-exportar" type="button" disabled={descargando||!vigente} onClick={()=>void exportar("xlsx")}>Descargar XLSX</button>
      {exportError&&<p role="alert" style={{color:"var(--color-negative-text)",width:"100%",margin:0}}>{exportError}</p>}
    </footer>}
  </>;
}
