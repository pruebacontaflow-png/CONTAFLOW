import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { leerPlantilla, maxPlanBytes } from "@/lib/cashflow-plantilla";
import { createHash } from "node:crypto";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user?.role !== "admin") return NextResponse.json({error:"Solo Administración puede cargar una proyección."},{status:403});
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) {
    return NextResponse.json({error:"Origen no permitido."},{status:403});
  }
  const length = Number(req.headers.get("content-length"));
  if (length > maxPlanBytes+65536) return NextResponse.json({error:"El archivo supera el límite de 2 MB."},{status:413});

  let form: FormData;
  try { form = await req.formData(); } catch {
    return NextResponse.json({error:"No se pudo leer el formulario."},{status:400});
  }
  const f = form.get("archivo");
  const moneda = form.get("moneda");
  const a = form.get("anio");
  const modo = form.get("modo");
  if (!f || typeof f === "string" || (moneda !== "ARS" && moneda !== "USD") || (modo !== "previsualizar" && modo !== "guardar")) {
    return NextResponse.json({error:"Elegí el archivo y su moneda de origen."},{status:400});
  }
  if (f.size > maxPlanBytes) return NextResponse.json({error:"El archivo supera el límite de 2 MB."},{status:413});
  let plan;
  let hash: string;
  try {
    const bytes = new Uint8Array(await f.arrayBuffer());
    plan = leerPlantilla(bytes,f.name,a ? Number(a) : undefined);
    hash = createHash("sha256").update(JSON.stringify([moneda, plan.anio, plan.meses,plan.detalle])).digest("hex");
  } catch (err) {
    const message = err instanceof Error ? err.message : "No se pudo leer la plantilla.";
    return NextResponse.json({error:message},{status:422});
  }
  try {
    const anterior = await db.get("SELECT id, archivo, huella FROM cashflow_planes WHERE anio=? ORDER BY id DESC LIMIT 1",[plan.anio]);
    if (modo === "guardar") {
      if (form.get("huella") !== hash || String(anterior?.id ?? "") !== String(form.get("version") ?? "")) {
        return NextResponse.json({error:"Cambió el archivo, los filtros o la versión activa. Revisá otra vez la vista previa."},{status:409});
      }
      if (anterior?.huella !== hash) {
        const r = await db.run(
          "INSERT INTO cashflow_planes(anio,moneda,archivo,hoja,meses_json,detalle_json,huella,creado_por,nota) " +
          "SELECT ?,?,?,?,?,?,?,?,? WHERE COALESCE((SELECT MAX(id) FROM cashflow_planes WHERE anio=?),0)=?",
          [plan.anio,moneda,f.name,plan.hoja,JSON.stringify(plan.meses),JSON.stringify(plan.detalle),hash,session.user?.name ?? "",plan.nota ?? "",plan.anio,Number(anterior?.id ?? 0)]
        );
        if (r.rowsAffected !== 1) return NextResponse.json({error:"La versión activa cambió. Volvé a revisar la vista previa."},{status:409});
      }
    }
    return NextResponse.json({ ...plan, moneda, archivo:f.name, huella:hash, version:String(anterior?.id ?? ""),
      anterior:anterior?.archivo ?? null, guardado:modo==="guardar" });
  } catch(err) {
    console.error("Cash flow template:",err);
    return NextResponse.json({error:"No se pudo consultar o guardar la proyección."},{status:500});
  }
}
