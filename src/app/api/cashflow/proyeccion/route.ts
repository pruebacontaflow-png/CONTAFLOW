import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { valorAplicado } from "@/lib/cotizacion";
import { hoyAR } from "@/lib/cotizacion";
import { mesesDelRango } from "@/lib/cashflow-proyeccion";
import { reportesDelSistema } from "@/lib/cashflow-diseno";
import type { MesPlan, DetallePlan } from "@/lib/cashflow-plantilla";

type PlanVista = { anio:number; moneda:string; archivo:string; meses:MesPlan[]; detalle:DetallePlan[]; borrador:boolean };
export const runtime="nodejs";

export async function GET(req:NextRequest) {
  try {
    if (!(await getServerSession(authOptions))) return NextResponse.json({error:"No autorizado."},{status:401});
    const q=req.nextUrl.searchParams, desde=q.get("desde")??"", hasta=q.get("hasta")??"";
    const rango=mesesDelRango(desde,hasta), moneda=q.get("moneda")??"ARS", tc=q.has("tc")?Number(q.get("tc")):undefined;
    if (!rango||(moneda!=="ARS"&&moneda!=="USD")||(tc!==undefined&&(!Number.isFinite(tc)||tc<0.000001||tc>1e9))) {
      return NextResponse.json({error:"Filtros inválidos."},{status:400});
    }
    const a=Number(desde.slice(0,4)), b=Number(hasta.slice(0,4));
    const rows=await db.all(
      "SELECT p.anio,p.moneda,p.archivo,p.meses_json,p.detalle_json FROM cashflow_planes p WHERE p.anio BETWEEN ? AND ? " +
      "AND p.id=(SELECT MAX(x.id) FROM cashflow_planes x WHERE x.anio=p.anio) ORDER BY p.anio", [a,b]);
    const planes:PlanVista[]=rows.map(r=>({anio:Number(r.anio),moneda:String(r.moneda),archivo:String(r.archivo),
      meses:JSON.parse(String(r.meses_json)),detalle:JSON.parse(String(r.detalle_json||"[]")),borrador:false}));
    const ultima=cierreMes(rango[rango.length-1].id);
    const tasas=tc===undefined&&planes.some(p=>p.moneda!==moneda)?
      (await db.all("SELECT fecha,compra,venta,usar FROM tipo_cambio WHERE moneda='USD' AND fecha<=? ORDER BY fecha DESC",[ultima]))
        .map(r=>({fecha:String(r.fecha),v:valorAplicado(r)})).filter(r=>Number.isFinite(r.v)&&r.v>0):[];
    const reportes=planes.sort((x,y)=>x.anio-y.anio).map(p=>{
      const meses=rango.filter(m=>m.id.startsWith(String(p.anio)+"-")).map(r=>{
        const original=p.meses.find(m=>m.mes===r.id);
        const tasa=tc??tasas.find(t=>t.fecha<=cierreMes(r.id))?.v;
        const f=p.moneda===moneda?1:tasa?(moneda==="ARS"?tasa:1/tasa):null;
        const mes=f===null||!original?null:{inicio:original.inicio*f,ingresos:original.ingresos*f,egresos:original.egresos*f,
          neto:(original.ingresos-original.egresos)*f,cierre:original.cierre*f};
        return {id:r.id,mes:r.mes,cifras:mes,sinCotizacion:f===null,parcial:desde>r.id+"-01"||hasta<cierreMes(r.id),f};
      });
      return {origen:"excel" as const,anio:p.anio,archivo:p.archivo,monedaOrigen:p.moneda,borrador:p.borrador,
        meses:meses.map(({f,...m})=>m),
        detalle:p.detalle.map(r=>({fila:r.fila,concepto:r.concepto,valores:meses.map(m=>{
          const v=r.valores[Number(m.id.slice(5))-1];
          return v===null||v===undefined||m.f===null?null:v*m.f;
        })})),
      };
    });
    // Los años sin Excel cargado se arman con los datos del sistema, con la misma estructura de la plantilla.
    const conExcel=new Set(planes.map(p=>p.anio));
    const sinExcel:number[]=[];
    for(let y=a;y<=b;y++) if(!conExcel.has(y)) sinExcel.push(y);
    let delSistema:Awaited<ReturnType<typeof reportesDelSistema>>=[];
    if(sinExcel.length){
      delSistema=await reportesDelSistema(db,{desde,hasta,moneda,tc,hoy:hoyAR(),anios:sinExcel,
        nombresMes:Object.fromEntries(rango.map(m=>[m.id,m.mes]))});
    }
    const todos=[...reportes,...delSistema].sort((x,y)=>x.anio-y.anio);
    return NextResponse.json({reportes:todos,moneda});
  }catch(error){console.error("Annual cash flow:",error);return NextResponse.json({error:"No se pudo mostrar la proyección del Excel."},{status:500});}
}
function cierreMes(id:string){const [y,m]=id.split("-").map(Number);return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);}
