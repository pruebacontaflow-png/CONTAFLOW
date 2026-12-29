"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Sidebar } from "./Sidebar";
import { ChatBot } from "./ChatBot";
import { Breadcrumb } from "./Breadcrumb";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
    }
  }, [status, router]);

  // Si la corrida de las 00:00 no se hizo (PC apagada), al abrir ContaFlow se pone al día sola, una vez por sesión del navegador
  useEffect(() => {
    const rol = (session?.user as any)?.role;
    if (status !== "authenticated" || !["admin", "contador"].includes(rol)) return;
    if (sessionStorage.getItem("cf_recuperar")) return;
    sessionStorage.setItem("cf_recuperar", "1");
    fetch("/api/automatico/recuperar", { method: "POST" }).catch(() => {});
  }, [status, session]);

  if (status === "loading") {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center',
        justifyContent: 'center', background: 'var(--color-bg)',
      }}>
        <div style={{ color: 'var(--color-text-secondary)', fontSize: '14px' }}>Cargando...</div>
      </div>
    );
  }

  if (!session) return null;

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
      <main style={{
        marginLeft: '220px',
        flex: 1,
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--color-bg)',
        overflow: 'auto',
      }}>
        <Breadcrumb />
        {children}
      </main>
      <ChatBot />
    </div>
  );
}
