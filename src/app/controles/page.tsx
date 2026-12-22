"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { AppLayout } from "@/components/AppLayout";
import { RefreshCw, CheckCircle2, XCircle, Circle } from "lucide-react";

interface Control {
  id: string;
  titulo: string;
  estado: "verde" | "rojo" | "gris";
  detalle: string;
  mes?: string;
}

const fmtFecha = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

export default function ControlesPage() {
  const { data: session } = useSession();
  const role = (session?.user as any)?.role;

  const [controles, setControles] = useState<Control[]>([]);
  const [generado, setGenerado] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const cargar = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/controles");
      const data = await res.json();
      setControles(data.controles || []);
      setGenerado(data.generado || "");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { cargar(); }, []);

  const verdes = controles.filter(c => c.estado === "verde").length;
  const rojos = controles.filter(c => c.estado === "rojo").length;
  const grises = controles.filter(c => c.estado === "gris").length;

  return (
    <AppLayout>
      <div style={{ padding: "28px 32px", maxWidth: 860 }}>

        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 700, color: "var(--color-text)" }}>Controles de cuadre</h1>
            {generado && (
              <div style={{ fontSize: "11px", color: "var(--color-text-secondary)", marginTop: 4 }}>
                Calculado el {fmtFecha(generado)}
              </div>
            )}
          </div>
          <button
            onClick={cargar}
            disabled={loading}
            style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--color-primary)", color: "#fff", border: "none", borderRadius: 8, padding: "8px 16px", cursor: loading ? "not-allowed" : "pointer", fontSize: 13, fontWeight: 600, fontFamily: "inherit", opacity: loading ? 0.6 : 1 }}
          >
            <RefreshCw size={14} style={{ animation: loading ? "spin 1s linear infinite" : "none" }} />
            Recalcular
          </button>
        </div>

        {/* Resumen */}
        {controles.length > 0 && (
          <div style={{ display: "flex", gap: 12, marginBottom: 24 }}>
            {[
              { n: verdes, label: "verde", bg: "var(--tint-green)", color: "var(--color-positive-text)", border: "var(--c-positive-border)" },
              { n: rojos, label: "rojo", bg: "var(--tint-red)", color: "var(--color-negative-text)", border: "var(--c-negative-border)" },
              { n: grises, label: "sin datos", bg: "var(--c-surface)", color: "var(--color-text-secondary)", border: "var(--c-line)" },
            ].map(({ n, label, bg, color, border }) => (
              <div key={label} style={{ flex: 1, background: bg, border: `1px solid ${border}`, borderRadius: 10, padding: "12px 16px", textAlign: "center" }}>
                <div style={{ fontSize: 24, fontWeight: 700, color }}>{n}</div>
                <div style={{ fontSize: 11, color, marginTop: 2 }}>{label === "verde" ? "✓ OK" : label === "rojo" ? "✗ Alertas" : "— Sin datos"}</div>
              </div>
            ))}
          </div>
        )}

        {/* Lista de controles */}
        {loading && controles.length === 0 ? (
          <div style={{ textAlign: "center", color: "var(--color-text-secondary)", padding: "48px 0" }}>Calculando...</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {controles.map(c => (
              <div
                key={c.id}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 12,
                  background: c.estado === "verde" ? "var(--tint-green)" : c.estado === "rojo" ? "var(--tint-red)" : "var(--c-surface)",
                  border: `1px solid ${c.estado === "verde" ? "var(--c-positive-border)" : c.estado === "rojo" ? "var(--c-negative-border)" : "var(--c-line)"}`,
                  borderRadius: 10,
                  padding: "14px 16px",
                }}
              >
                <div style={{ marginTop: 2, flexShrink: 0 }}>
                  {c.estado === "verde" && <CheckCircle2 size={18} color="var(--color-positive-text)" />}
                  {c.estado === "rojo" && <XCircle size={18} color="var(--color-negative-text)" />}
                  {c.estado === "gris" && <Circle size={18} color="var(--c-text-muted)" />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: c.estado === "verde" ? "var(--color-positive-text)" : c.estado === "rojo" ? "var(--color-negative-text)" : "var(--c-text-2)" }}>
                    {c.titulo}
                  </div>
                  <div style={{ fontSize: 12, color: c.estado === "verde" ? "var(--color-positive-text)" : c.estado === "rojo" ? "var(--color-negative-text)" : "var(--color-text-secondary)", marginTop: 3 }}>
                    {c.detalle}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && controles.length === 0 && (
          <div style={{ textAlign: "center", color: "var(--color-text-secondary)", padding: "48px 0" }}>Sin controles cargados</div>
        )}

        <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    </AppLayout>
  );
}
