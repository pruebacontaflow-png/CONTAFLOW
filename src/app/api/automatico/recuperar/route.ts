/**
 * POST /api/automatico/recuperar — se llama al abrir ContaFlow.
 * Si la corrida de las 00:00 de hoy no se hizo (PC apagada), la lanza en segundo plano y procesa todo lo pendiente.
 */
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { recuperarSiHaceFalta } from "@/lib/automatico";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) return NextResponse.json({ iniciada: false });
  return NextResponse.json(await recuperarSiHaceFalta("recuperación al abrir ContaFlow"));
}
