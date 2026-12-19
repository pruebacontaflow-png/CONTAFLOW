import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { comisionPorCobrado, reglasPorCobrado } from "@/lib/comisiones";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const reglas = await reglasPorCobrado();
  const calculos = [];
  if (reglas.length) {
    const hoy = new Date().toISOString().slice(0, 7);
    for (let p: string = reglas[0].vigente_desde; p <= hoy; ) {
      calculos.push(await comisionPorCobrado(p));
      const [a, m] = p.split("-").map(Number);
      p = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
    }
  }
  return NextResponse.json({ reglas, calculos });
}
