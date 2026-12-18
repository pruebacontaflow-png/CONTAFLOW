"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";

/** Borrador de un cambio pedido al asistente: antes → después, con confirmar y descartar. */
export function TarjetaCambio({ cambio, onResuelto }: { cambio: any; onResuelto: (c: any) => void }) {
  const { data: session } = useSession();
  const admin = (session?.user as any)?.role === "admin";
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");

  const resolver = async (accion: "confirmar" | "descartar") => {
    setOcupado(true); setError("");
    const r = await fetch(`/api/asistente/cambios/${cambio.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) onResuelto(d); else setError(d.error || "No se pudo completar");
    setOcupado(false);
  };

  const borrador = cambio.estado === "borrador";
  return (
    <div style={{ border: `1px solid ${borrador ? "#f59e0b" : "#e5e7eb"}`, background: borrador ? "#fffbeb" : "#f9fafb", borderRadius: "10px", padding: "10px 12px", fontSize: "12px", color: "#1f2937" }}>
      <div style={{ fontWeight: 700, marginBottom: "6px" }}>{borrador ? "Borrador — todavía no se grabó" : cambio.estado === "confirmado" ? "Cambio grabado" : "Borrador descartado"}</div>
      <div style={{ marginBottom: "4px" }}>{cambio.resumen}</div>
      {cambio.detalle.map((l: any) => (
        <div key={l.campo} style={{ color: "#4b5563" }}>
          {l.campo}: {l.antes && <><span style={{ textDecoration: "line-through" }}>{l.antes}</span> → </>}<strong>{l.despues}</strong>
        </div>
      ))}
      {!borrador && <div style={{ color: "#6b7280", marginTop: "6px" }}>{cambio.estado === "confirmado" ? "Confirmó" : "Descartó"}: {cambio.resuelto_por} · {cambio.resuelto_en}</div>}
      {error && <div style={{ color: "#993C1D", marginTop: "6px" }}>{error}</div>}
      {borrador && admin && (
        <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
          <button onClick={() => resolver("confirmar")} disabled={ocupado} style={{ background: "#185fa5", color: "white", border: "none", borderRadius: "7px", padding: "6px 12px", fontSize: "12px", fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>Confirmar y grabar</button>
          <button onClick={() => resolver("descartar")} disabled={ocupado} style={{ background: "white", color: "#374151", border: "1px solid #d1d5db", borderRadius: "7px", padding: "6px 12px", fontSize: "12px", cursor: "pointer", fontFamily: "inherit" }}>Descartar</button>
        </div>
      )}
    </div>
  );
}
