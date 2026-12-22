"use client";

import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "next-auth/react";
import { Play, Database, ChevronDown, AlertCircle } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { TarjetaCambio } from "@/components/TarjetaCambio";

const TIPO_ICONS: Record<string, string> = {
  tabla:    "📊",
  resumen:  "📋",
  lista:    "📝",
};

function formatValue(val: any): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "number") {
    if (Math.abs(val) > 100) return new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val);
    return String(val);
  }
  if (typeof val === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return formatDate(val);
    return val;
  }
  return String(val);
}

export default function ConsultasIAPage() {
  const { data: session } = useSession();
  const [consultas, setConsultas] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState<number | null>(null);
  const [results, setResults] = useState<Record<number, { rows: any[]; error?: string }>>({});

  const [cambios, setCambios] = useState<any[]>([]);

  useEffect(() => {
    fetch("/api/asistente/cambios").then(r => (r.ok ? r.json() : [])).then(setCambios);
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setConsultas(await (await fetch("/api/consultas-ia")).json());
      setLoading(false);
    })();
  }, []);

  const runConsulta = async (id: number) => {
    setRunning(id);
    setResults(r => ({ ...r, [id]: { rows: [] } }));
    const res = await fetch("/api/consultas-ia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ consulta_id: id }) });
    const data = await res.json();
    if (!res.ok) {
      setResults(r => ({ ...r, [id]: { rows: [], error: data.error || "Error al ejecutar" } }));
    } else {
      setResults(r => ({ ...r, [id]: { rows: data.rows || [] } }));
    }
    setRunning(null);
  };

  return (
    <AppLayout>
      <div style={{ background: "var(--color-card)", borderBottom: "0.5px solid var(--color-border)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", gap: "12px", flexShrink: 0 }}>
        <Database size={16} color="var(--color-primary-text)" />
        <div style={{ fontSize: "16px", fontWeight: "600" }}>Consultas de análisis</div>
        <div style={{ fontSize: "13px", color: "var(--c-text-muted)" }}>Informes predefinidos · solo lectura</div>
      </div>

      <div style={{ padding: "24px 28px", flex: 1, overflowY: "auto" }}>
        {cambios.length > 0 && (
          <div style={{ marginBottom: "24px" }}>
            <div style={{ fontSize: "14px", fontWeight: 600, marginBottom: "10px" }}>Cambios pedidos al asistente</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "10px" }}>
              {cambios.map(c => (
                <div key={c.id}>
                  <div style={{ fontSize: "11px", color: "var(--color-text-secondary)", marginBottom: "4px" }}>{c.creado_en} · pidió {c.usuario} por {c.origen}: <span title={c.pedido}>“{c.pedido.length > 140 ? c.pedido.slice(0, 140) + "…" : c.pedido}”</span></div>
                  <TarjetaCambio cambio={c} onResuelto={n => setCambios(l => l.map(x => (x.id === n.id ? n : x)))} />
                </div>
              ))}
            </div>
          </div>
        )}
        {loading ? <div style={{ textAlign: "center", padding: "40px", color: "var(--color-text-secondary)" }}>Cargando...</div> : (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {consultas.map(c => {
              const res = results[c.id];
              const isRunning = running === c.id;
              const cols = res?.rows?.length ? Object.keys(res.rows[0]) : [];

              return (
                <div key={c.id} style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflow: "hidden" }}>
                  <div style={{ padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                        <span style={{ fontSize: "16px" }}>{TIPO_ICONS[c.tipo_resultado] || "📊"}</span>
                        <div style={{ fontSize: "14px", fontWeight: "600" }}>{c.titulo}</div>
                      </div>
                      {c.descripcion && <div style={{ fontSize: "13px", color: "var(--color-text-secondary)" }}>{c.descripcion}</div>}
                    </div>
                    <button
                      onClick={() => runConsulta(c.id)}
                      disabled={isRunning}
                      style={{ display: "flex", alignItems: "center", gap: "7px", background: isRunning ? "var(--c-surface-2)" : "var(--color-primary)", color: isRunning ? "var(--c-text-muted)" : "white", border: "none", borderRadius: "8px", padding: "8px 16px", fontSize: "13px", fontWeight: "600", cursor: isRunning ? "not-allowed" : "pointer", flexShrink: 0, fontFamily: "inherit" }}
                    >
                      <Play size={13} />
                      {isRunning ? "Ejecutando..." : "Ejecutar"}
                    </button>
                  </div>

                  {res && (
                    <div style={{ borderTop: "0.5px solid var(--color-border)" }}>
                      {res.error ? (
                        <div style={{ padding: "14px 20px", display: "flex", gap: "8px", alignItems: "center", color: "var(--color-negative-text)", fontSize: "13px", background: "var(--tint-red)" }}>
                          <AlertCircle size={14} />
                          {res.error}
                        </div>
                      ) : res.rows.length === 0 ? (
                        <div style={{ padding: "14px 20px", color: "var(--c-text-muted)", fontSize: "13px" }}>Sin resultados</div>
                      ) : (
                        <div style={{ overflowX: "auto" }}>
                          <table className="data-table" style={{ margin: 0, borderRadius: 0 }}>
                            <thead>
                              <tr>
                                {cols.map(col => (
                                  <th key={col} style={{ whiteSpace: "nowrap" }}>
                                    {col.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase())}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {res.rows.slice(0, 100).map((row, i) => (
                                <tr key={i}>
                                  {cols.map(col => (
                                    <td key={col} style={{ whiteSpace: "nowrap" }}>
                                      {formatValue(row[col])}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {res.rows.length > 100 && (
                            <div style={{ padding: "10px 20px", fontSize: "12px", color: "var(--c-text-muted)", borderTop: "0.5px solid var(--c-line-soft)" }}>
                              Mostrando 100 de {res.rows.length} resultados
                            </div>
                          )}
                          <div style={{ padding: "8px 20px", fontSize: "12px", color: "var(--c-text-muted)", background: "var(--c-surface)", borderTop: "0.5px solid var(--c-line-soft)" }}>
                            {res.rows.length} {res.rows.length === 1 ? "fila" : "filas"}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
