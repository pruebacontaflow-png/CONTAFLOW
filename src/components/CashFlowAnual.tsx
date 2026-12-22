"use client";
import { useEffect, useState, type CSSProperties } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ReferenceLine } from "recharts";
import type { MonedaFlujo } from "@/lib/cashflow-proyeccion";
import type { MesPlan } from "@/lib/cashflow-plantilla";
import { useSession } from "next-auth/react";

type Preview = {
  anio:number; hoja:string; moneda:MonedaFlujo; archivo:string; meses:MesPlan[];
  huella:string; version:string; anterior:string|null; guardado:boolean;
};
type Fila = {
  id:string; mes:string; plan:(Pick<MesPlan,"inicio"|"ingresos"|"egresos"|"cierre">&{neto:number})|null;
  real:{ingresos:number;egresos:number;neto:number;omitidos:number;cantidad:number;parcial:boolean}|null;
  planSinCotizacion:boolean; mesCompleto:boolean; diferencia:number|null;
};
type Resumen = { rows:Fila[]; moneda:MonedaFlujo; planes:Array<{ id:number; archivo:string; anio:number; moneda:string }> };
type Filtro = { desde:string; hasta:string; moneda:MonedaFlujo; tc:string };
const box:CSSProperties={border:"1px solid var(--color-border)",borderRadius:12,background:"var(--color-card)",padding:16,marginBottom:16};
const btn:CSSProperties={padding:"8px 12px",border:"1px solid var(--c-line-2)",borderRadius:6,background:"var(--color-card)",cursor:"pointer"};
const primary:CSSProperties={...btn,color:"white",background:"var(--color-positive)",borderColor:"var(--color-positive)"};
const right:CSSProperties={textAlign:"right",whiteSpace:"nowrap"};

export function CargarProyeccion({onSaved}:{onSaved:(year:number)=>void}) {
  const {data:session}=useSession();
  const [archivo,setArchivo]=useState<File|null>(null);
  const [moneda,setMoneda]=useState<MonedaFlujo>("ARS");
  const [anio,setAnio]=useState("");
  const [prev,setPrev]=useState<Preview|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [mensaje,setMensaje]=useState("");
  const esAdmin=session?.user?.role==="admin";
  function reset(){setPrev(null);setError("");setMensaje("");}
  async function enviar(guardar:boolean) {
    if(!archivo||busy||!esAdmin||(guardar&&!prev))return;
    setError("");setMensaje("");setBusy(true);
    try {
      const form=new FormData();
      form.set("archivo",archivo);
      form.set("moneda",moneda);
      form.set("anio",anio);
      form.set("modo",guardar?"guardar":"previsualizar");
      if(guardar&&prev){form.set("huella",prev.huella);form.set("version",prev.version);}
      const res=await fetch("/api/cashflow/plantilla",{method:"POST",body:form});
      const data=await res.json().catch(()=>null);
      if(!res.ok||!data?.meses)throw new Error(data?.error||"No se pudo leer la proyección.");
      setAnio(String(data.anio));
      if(guardar){setPrev(null);setMensaje("Proyección guardada para "+data.anio+".");onSaved(data.anio);}
      else setPrev(data);
    } catch(e) {
      if(guardar) setPrev(null);
      setError(e instanceof Error ? e.message : "No se pudo cargar el archivo.");
    } finally {setBusy(false);}
  }
  const fmt=prev?new Intl.NumberFormat("es-AR",{style:"currency",currency:prev.moneda,currencyDisplay:"code"}):null;
  return <section className="cashflow-carga" aria-label="Cargar proyección anual">
    {!esAdmin ? <p style={{fontSize:12}}>Solo Administración puede cargar una proyección.</p> : <>
      <fieldset disabled={busy} style={{border:0,padding:0,display:"flex",alignItems:"end",flexWrap:"wrap",gap:12}}>
        <label style={{display:"grid",gap:4,fontSize:12}}>Plantilla (.xls o .xlsx)
          <input type="file" accept=".xls,.xlsx" onChange={e=>{setArchivo(e.target.files?.[0]??null);setAnio("");reset();}} />
        </label>
        <label style={{display:"grid",gap:4,fontSize:12}}>Moneda del archivo
          <select value={moneda} onChange={e=>{setMoneda(e.target.value as MonedaFlujo);reset();}} style={btn}><option value="ARS">ARS</option><option value="USD">USD</option></select>
        </label>
        <label style={{display:"grid",gap:4,fontSize:12}}>Año de la proyección
          <input type="number" value={anio} min={2000} max={2099} placeholder="Automático" onChange={e=>{setAnio(e.target.value);reset();}} style={{...btn,width:115}} />
        </label>
        <button type="button" disabled={!archivo||busy} onClick={()=>void enviar(false)} style={primary}>Vista previa</button>
      </fieldset>
      {busy&&<div role="status">Procesando plantilla…</div>}
      {error&&<p role="alert" style={{color:"var(--color-negative-text)"}}>{error}</p>}
      {mensaje&&<p role="status" style={{color:"var(--color-positive-text)"}}>{mensaje}</p>}
      {prev&&fmt&&<div style={{marginTop:12}}>
        <strong>{prev.hoja} · {prev.anio} · {prev.moneda}</strong>
        {prev.anterior&&<p style={{fontSize:12}}>La versión anterior queda guardada; esta pasará a ser la activa para ese año.</p>}
        <dl style={{display:"flex",gap:24,flexWrap:"wrap",fontSize:13,margin:"10px 0"}}>
          <div><dt>Saldo inicial</dt><dd>{fmt.format(prev.meses[0].inicio)}</dd></div>
          <div><dt>Ingresos anuales</dt><dd>{fmt.format(prev.meses.reduce((a,m)=>a+m.ingresos,0))}</dd></div>
          <div><dt>Egresos anuales</dt><dd>{fmt.format(prev.meses.reduce((a,m)=>a+m.egresos,0))}</dd></div>
          <div><dt>Saldo al cierre</dt><dd>{fmt.format(prev.meses[11].cierre)}</dd></div>
        </dl>
        <details style={{marginBottom:10}}><summary>Revisar los doce meses</summary><div style={{overflowX:"auto"}}>
          <table className="data-table"><thead><tr><th>Mes</th><th>Saldo inicial</th><th>Ingresos</th><th>Egresos</th><th>Saldo al cierre</th></tr></thead><tbody>
          {prev.meses.map(m=><tr key={m.mes}><td>{m.mes}</td>{[m.inicio,m.ingresos,m.egresos,m.cierre].map((v,i)=><td key={i} style={right}>{fmt.format(v)}</td>)}</tr>)}
          </tbody></table></div></details>
        <button type="button" disabled={busy} onClick={()=>void enviar(true)} style={primary}>Guardar proyección</button>
      </div>}
    </>}
  </section>;
}

export function CompararFlujo({filtros,revision}:{filtros:Filtro;revision:number}) {
  const [res,setRes]=useState<Resumen|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    const abort=new AbortController();
    setRes(null);setError("");
    const q=new URLSearchParams({desde:filtros.desde,hasta:filtros.hasta,moneda:filtros.moneda});
    if(filtros.tc)q.set("tc",filtros.tc);
    fetch("/api/cashflow/comparacion?"+q,{signal:abort.signal,cache:"no-store"}).then(async r=>{
      const body=await r.json();
      if(!r.ok||!Array.isArray(body?.rows))throw new Error(body?.error||"No se pudo cargar la comparación.");
      if(!abort.signal.aborted)setRes(body);
    }).catch(e=>{if(!abort.signal.aborted)setError(e.message);});
    return ()=>abort.abort();
  },[filtros,revision]);
  const fmt=new Intl.NumberFormat("es-AR",{style:"currency",currency:filtros.moneda,currencyDisplay:"code"});
  const money=(v?:number|null)=>v===undefined||v===null?"—":fmt.format(v);
  const omitidos=res?.rows.reduce((a,r)=>a+(r.real?.omitidos??0),0)??0;
  const tabla=res?.rows.map(r=>({id:r.id,mes:r.mes,proyectado:r.plan?.neto??null,real:r.real&&(r.real.cantidad===0||r.real.omitidos<r.real.cantidad)?r.real.neto:null}))??[];
  return <section style={box} aria-label="Proyección y real mensual">
    <h2 style={{fontSize:15,fontWeight:650,margin:"0 0 5px"}}>2. Proyección del Excel vs. real bancario</h2>
    <p style={{fontSize:12,color:"var(--c-text-2)",margin:"0 0 8px"}}>El Excel se compara por mes completo. El real toma créditos y débitos por fecha en los extractos cargados, no facturas pendientes ni efectivo fuera del banco. Las transferencias entre cuentas incluidas se ven en los importes brutos; no se presume conciliación completa. El plan se convierte al último tipo de cambio registrado al cierre de cada mes; el real, por fecha del movimiento.</p>
    {error&&<p role="alert" style={{color:"var(--color-negative-text)"}}>{error}</p>}
    {!error&&!res&&<p role="status">Calculando real bancario…</p>}
    {res&&<>
      <p style={{fontSize:12}}>{res.planes.length?res.planes.map(p=>p.anio+": "+p.archivo+" ("+p.moneda+")").join(" · "):"No hay una proyección de Excel guardada para el período."}</p>
      {res.rows.some(r=>r.planSinCotizacion)&&<p role="status" style={{color:"var(--color-warning-text)"}}>Hay meses del plan sin cotización. Para verlos en otra moneda, aplicá un tipo de cambio de prueba.</p>}
      {omitidos>0&&<p role="status" style={{color:"var(--color-warning-text)"}}>Real parcial: {omitidos} movimientos sin conversión a {res.moneda}.</p>}
      {tabla.some(p=>p.proyectado!==null||p.real!==null)&&<ResponsiveContainer width="100%" height={220}>
        <BarChart data={tabla}><XAxis dataKey="id" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}} tickFormatter={v=>new Intl.NumberFormat("es-AR",{notation:"compact"}).format(v)}/>
        <Tooltip formatter={v=>money(Number(v))} labelFormatter={v=>tabla.find(x=>x.id===v)?.mes??v}/><Legend/><ReferenceLine y={0} stroke="var(--c-line-2)"/>
        <Bar dataKey="proyectado" name="Flujo neto proyectado" fill="var(--chart-primary)"/><Bar dataKey="real" name="Flujo neto bancario" fill="var(--chart-positive)"/></BarChart>
      </ResponsiveContainer>}
      <div style={{overflowX:"auto"}}><table className="data-table">
        <thead><tr><th>Mes</th>{["Saldo inicial plan","Ingresos plan","Egresos plan","Saldo cierre plan","Ingresos real","Egresos real","Neto real","Desvío neto"].map(x=><th key={x} style={right}>{x}</th>)}<th>Cobertura real</th></tr></thead>
        <tbody>{res.rows.map(r=>{
          const valido=r.real&&(r.real.cantidad===0||r.real.omitidos<r.real.cantidad)?r.real:null;
          return <tr key={r.id}><td>{r.mes}{!r.mesCompleto&&<small style={{display:"block"}}>Filtro parcial</small>}</td>
            {[r.plan?.inicio,r.plan?.ingresos,r.plan?.egresos,r.plan?.cierre,valido?.ingresos,valido?.egresos,valido?.neto,r.diferencia].map((v,i)=><td key={i} style={right}>{money(v)}</td>)}
            <td>{r.real?(r.real.parcial?"Parcial":"Extractos cargados"):"Sin extractos en el período"}</td></tr>;
        })}</tbody>
      </table></div>
    </>}
  </section>;
}
