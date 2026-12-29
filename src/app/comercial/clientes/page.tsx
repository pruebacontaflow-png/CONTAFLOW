"use client";

import { AppLayout } from "@/components/AppLayout";
import { ClientesComercial } from "@/components/ClientesComercial";

export default function ClientesComercialesPage() {
  return (
    <AppLayout>
      <div style={{ padding: "24px 28px", flex: 1, overflowY: "auto" }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Clientes comerciales</h1>
        <p style={{ fontSize: 13, color: "var(--color-text-secondary)", margin: "4px 0 16px" }}>
          Cada cliente con sus acuerdos, comercial asignado, facturación, cobranza, saldo y lo proyectado contra lo real.
        </p>
        <ClientesComercial />
      </div>
    </AppLayout>
  );
}
