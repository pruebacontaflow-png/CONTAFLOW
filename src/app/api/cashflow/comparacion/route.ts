import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { hoyAR, valorAplicado } from "@/lib/cotizacion";
import { mesesDelRango } from "@/lib/cashflow-proyeccion";
import type { MesPlan } from "@/lib/cashflow-plantilla";
import { calcularSistema } from "@/lib/cashflow-sistema";
import { rangoDeMeses } from "@/lib/cashflow-diseno";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    if (!(await getServerSession(authOptions))) return NextResponse.json({error:"No autorizado."},{status:401});
    const q = req.nextUrl.searchParams, desde = q.get("desde") ?? "", hasta = q.get("hasta") ?? "";
    const rango = mesesDelRango(desde,hasta), moneda = q.get("moneda") ?? "ARS", tc = q.has("tc") ? Number(q.get("tc")) : undefined;
    if (!rango || (moneda !== "ARS" && moneda !== "USD") || (tc !== undefined && (!Number.isFinite(tc) || tc < 0.000001 || tc > 1e9))) {
      return NextResponse.json({error:"Filtros inválidos."},{status:400});
    }
    const planes = await db.all(
      "SELECT p.id,p.anio,p.moneda,p.archivo,p.creado_en,p.meses_json FROM cashflow_planes p " +
      "WHERE p.anio BETWEEN ? AND ? AND p.id=(SELECT MAX(b.id) FROM cashflow_planes b WHERE b.anio=p.anio) ORDER BY p.anio",
      [Number(desde.slice(0,4)),Number(hasta.slice(0,4))]
    );
    const forecast = new Map<string,{plan:MesPlan; moneda:string}>();
    for (const x of planes) for(const plan of JSON.parse(String(x.meses_json)) as MesPlan[]) forecast.set(plan.mes,{plan,moneda:String(x.moneda)});

    const hoy = hoyAR();
    const fechaReal = hasta < hoy ? hasta : hoy;
    const extractos = fechaReal < desde ? [] : await db.all(
      "SELECT e.cuenta_bancaria_id,e.fecha_desde,e.fecha_hasta FROM extractos_bancarios e " +
      "JOIN cuentas_bancarias c ON c.id=e.cuenta_bancaria_id WHERE e.fecha_desde<=? AND e.fecha_hasta>=?",
      [fechaReal,desde]
    );
    // El real sale del Cash Flow del sistema (extractos + comprobantes aún sin extracto + cajas), el mismo que la pantalla.
    const sistema = fechaReal < desde ? null : await calcularSistema(db, { ...rangoDeMeses(desde, fechaReal), moneda: moneda as "ARS" | "USD", tc, hoy });
    const movimientos = (sistema?.items ?? []).filter(i => i.flujo === "real" && i.fecha >= desde && i.fecha <= fechaReal);
    const ultimoMes = rango[rango.length-1].id;
    const cierreUltimo = finMes(ultimoMes);
    const tasas = tc !== undefined ? [] : (await db.all(
      "SELECT fecha,compra,venta,usar FROM tipo_cambio WHERE moneda='USD' AND fecha<=? ORDER BY fecha DESC",[cierreUltimo]
    )).map(r=>({fecha:String(r.fecha),valor:valorAplicado(r)})).filter(r=>Number.isFinite(r.valor)&&r.valor>0);

    const factor = (origen:string,fecha:string):number|null => {
      const m=origen.trim().toUpperCase();
      if(m===moneda)return 1;
      if(m!=="ARS"&&m!=="USD")return null;
      const t=tc ?? tasas.find(r=>r.fecha<=fecha)?.valor;
      return t ? (m==="USD" ? t : 1/t) : null;
    };

    const grupos = new Map<string,typeof movimientos>();
    for(const m of movimientos){
      const key=m.mes;
      const items=grupos.get(key)??[];
      items.push(m); grupos.set(key,items);
    }
    const rows = rango.map(({id,mes})=>{
      const ultimo=finMes(id), primero=id+"-01";
      const ini=desde>primero?desde:primero, fin=hasta<ultimo?hasta:ultimo;
      const finVisibleReal=fechaReal<fin?fechaReal:fin;
      const docs=grupos.get(id)??[];
      const intervalos=extractos.filter(e=>finVisibleReal>=ini && String(e.fecha_desde)<=finVisibleReal && String(e.fecha_hasta)>=ini);
      const cuentaIds=Array.from(new Set(intervalos.map(e=>Number(e.cuenta_bancaria_id))));
      const cobertura=cuentaIds.length>0 && cuentaIds.every(cuenta=>
        cubre(intervalos.filter(e=>Number(e.cuenta_bancaria_id)===cuenta).map(e=>[String(e.fecha_desde),String(e.fecha_hasta)]),ini,finVisibleReal)
      );
      let ingresos=0,egresos=0;
      const omitidos=0; // el sistema ya convirtió cada importe a la moneda pedida
      for(const mov of docs){
        if(mov.sentido==="ingreso")ingresos+=mov.importe;else egresos+=mov.importe;
      }
      const datosReales=docs.length>0||cuentaIds.length>0;
      const real=datosReales?{ingresos,egresos,neto:ingresos-egresos,omitidos,cantidad:docs.length,
        parcial:!cobertura||finVisibleReal<fin||omitidos>0}:null;
      const p=forecast.get(id), f=p ? factor(p.moneda,ultimo):null;
      const plan=p&&f!==null ? {
        inicio:p.plan.inicio*f, ingresos:p.plan.ingresos*f,egresos:p.plan.egresos*f,cierre:p.plan.cierre*f,
        neto:(p.plan.ingresos-p.plan.egresos)*f,
      }:null;
      const completo=ini===primero&&fin===ultimo&&real&&!real.parcial&&ultimo<hoy;
      return { id,mes,plan,real,planSinCotizacion:!!p&&f===null,mesCompleto:ini===primero&&fin===ultimo,
        diferencia:completo&&plan&&real ? real.neto-plan.neto:null };
    });
    return NextResponse.json({rows,moneda,planes:planes.map(({meses_json,...p})=>p)});
  } catch(err) {
    console.error("Cash flow comparison:",err);
    return NextResponse.json({error:"No se pudo calcular la comparación."},{status:500});
  }
}
function finMes(id:string) {
  const [a,m]=id.split("-").map(Number);
  return new Date(Date.UTC(a,m,0)).toISOString().slice(0,10);
}
function cubre(intervalos:string[][],desde:string,hasta:string) {
  let siguiente=desde;
  for(const [d,h] of intervalos.sort((x,y)=>x[0].localeCompare(y[0]))) {
    if(h<siguiente)continue;
    if(d>siguiente)return false;
    if(h>=hasta)return true;
    const fecha=new Date(h+"T00:00:00Z");
    fecha.setUTCDate(fecha.getUTCDate()+1);
    siguiente=fecha.toISOString().slice(0,10);
  }
  return false;
}
