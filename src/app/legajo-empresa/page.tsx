"use client";

import { useSession } from "next-auth/react";
import { AppLayout } from "@/components/AppLayout";
import { LegajoProveedor } from "@/components/LegajoProveedor";
import { TIPOS_DOCUMENTO_EMPRESA } from "@/lib/legajo-empresa";

export default function LegajoEmpresaPage() {
  const { data: session } = useSession();
  return (
    <AppLayout>
      <div style={{ background: "var(--color-card)", borderBottom: "0.5px solid var(--color-border)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", flexShrink: 0 }}>
        <div style={{ fontSize: "16px", fontWeight: 600 }}>Legajo de la empresa</div>
      </div>
      <div style={{ padding: "24px 28px", overflow: "auto" }}>
        <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", padding: "18px", maxWidth: "860px" }}>
          <LegajoProveedor ruta="/api/empresa/documentos" tipos={TIPOS_DOCUMENTO_EMPRESA} admin={(session?.user as any)?.role === "admin"} />
        </div>
      </div>
    </AppLayout>
  );
}
