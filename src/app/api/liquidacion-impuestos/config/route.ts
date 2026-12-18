/** GET/PUT de las alícuotas de IIBB usadas por la liquidación borrador (fracciones: 0.03 = 3%). Vacío = sin confirmar. */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { getAlicuotasIIBB } from "@/lib/liquidacion-impuestos";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  return NextResponse.json(await getAlicuotasIIBB());
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const body = await req.json();
  for (const [campo, clave] of [["caba", "iibb_alicuota_caba"], ["ba", "iibb_alicuota_ba"]] as const) {
    if (!(campo in body)) continue;
    const raw = body[campo];
    if (raw === null || raw === "") { await db.run(`UPDATE parametros SET valor='' WHERE clave=?`, [clave]); continue; }
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 1) {
      return NextResponse.json({ error: `Alícuota ${campo === "caba" ? "CABA" : "Buenos Aires"} inválida (debe estar entre 0% y 100%)` }, { status: 400 });
    }
    await db.run(`UPDATE parametros SET valor=? WHERE clave=?`, [String(n), clave]);
  }
  return NextResponse.json(await getAlicuotasIIBB());
}
