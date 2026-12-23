import { db, hoja, iso, cuitSolo, tipoPaq, pvNum, norm } from "./comun.mjs";
const fr = hoja("03_Facturas_Recibidas_2024-2026.xlsx", "Facturas recibidas");
const cf = await db.all("select f.*, p.cuit pcuit, p.razon_social rs from facturas_recibidas f join proveedores p on p.id=f.proveedor_id");
const k3 = new Map(cf.map(f => [[cuitSolo(f.cuit_emisor||f.pcuit), Number(f.punto_venta), Number(f.numero)].join("|"), f]));
const k4 = new Map(cf.map(f => [[f.proveedor_id, f.fecha_emision, Math.abs(f.importe_total)].join("|"), f]));
let sospechas = [];
const k = (c,t,pv,n)=>[cuitSolo(c),t,Number(pv),Number(n)].join("|");
const m = new Set(cf.map(f=>k(f.cuit_emisor||f.pcuit,f.tipo_comprobante,f.punto_venta,f.numero)));
const provs = await db.all("select id,cuit,razon_social from proveedores"); const pc = new Map(provs.map(p=>[cuitSolo(p.cuit),p]));
for (const r of fr) { const t=tipoPaq(r.Tipo); const [pv,n]=pvNum(r.Numero); if (t==="Invoice (exterior)"||m.has(k(r.CUIT,t,pv,n))) continue;
  const a = k3.get([cuitSolo(r.CUIT),Number(pv),Number(n)].join("|")); const p=pc.get(cuitSolo(r.CUIT)); const b = p && k4.get([p.id,iso(r.Fecha),Math.abs(r.Total)].join("|"));
  if (a||b) sospechas.push([r.Numero,r.Proveedor,t,r.Total,a?("mismo nro: "+a.tipo_comprobante+" "+a.importe_total):"",b?("misma fecha+importe: "+b.tipo_comprobante+" "+b.punto_venta+"-"+b.numero):""]); }
console.log(sospechas.length); sospechas.slice(0,30).forEach(s=>console.log(JSON.stringify(s)));
console.log("---- clasificación");
const kpaq = new Set(fr.map(r=>{const [pv,n]=pvNum(r.Numero);return k(r.CUIT,tipoPaq(r.Tipo),pv,n)}));
const usados = new Map(); const out=[];
for (const r of fr) { const t=tipoPaq(r.Tipo); const [pv,n]=pvNum(r.Numero); if (t==="Invoice (exterior)"||m.has(k(r.CUIT,t,pv,n))) continue;
  const p=pc.get(cuitSolo(r.CUIT)); if(!p) continue;
  const cands = cf.filter(f=>f.proveedor_id===p.id && f.fecha_emision===iso(r.Fecha) && Math.abs(f.importe_total)===Math.abs(r.Total) && !kpaq.has(k(f.cuit_emisor||f.pcuit,f.tipo_comprobante,f.punto_venta,f.numero)));
  if (cands.length) out.push([r.Numero,r.Proveedor,t,r.Total,r.Estado,"→ CF "+cands.map(c=>c.id+":"+c.tipo_comprobante+" "+c.punto_venta+"-"+c.numero+" "+c.estado).join(", ")]); }
console.log(out.length); out.forEach(s=>console.log(JSON.stringify(s)));
console.log("CF sin respaldo exacto en paquete:", cf.filter(f=>!kpaq.has(k(f.cuit_emisor||f.pcuit,f.tipo_comprobante,f.punto_venta,f.numero)) && f.tipo_comprobante!=="Invoice (exterior)").length);
