"use client";
import { useCallback, useEffect, useState } from "react";

type Propuesta = { tipo: "recibo" | "lote" | "deposito_cheque"; linea_id: number; fecha: string; importe: number; descripcion: string; texto: string; factura_id?: number; lote_id?: number; cheque_id?: number };

/** Propuestas del sistema al conciliar: generar el recibo de un cobro o ejecutar un lote aprobado. Siempre con confirmación. */
export function PropuestasExtracto({ extractoId, onCambio }: { extractoId: number; onCambio: () => void }) {
  const [lista, setLista] = useState<Propuesta[]>([]);
  const [trabajando, setTrabajando] = useState<number | null>(null);
  const [mensaje, setMensaje] = useState("");
  const cargar = useCallback(() => {
    fetch(`/api/extractos/${extractoId}/propuestas`, { cache: "no-store" }).then(r => r.ok ? r.json() : []).then(v => setLista(Array.isArray(v) ? v : [])).catch(() => setLista([]));
  }, [extractoId]);
  useEffect(() => { cargar(); }, [cargar]);

  async function confirmar(p: Propuesta) {
    if (!window.confirm(p.texto)) return;
    setTrabajando(p.linea_id); setMensaje("");
    const res = await fetch(`/api/extractos/${extractoId}/propuestas`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: p.tipo, linea_id: p.linea_id, factura_id: p.factura_id, lote_id: p.lote_id, cheque_id: p.cheque_id }),
    });
    const d = await res.json().catch(() => ({}));
    setTrabajando(null);
    if (!res.ok) { setMensaje(d.error || "No se pudo completar"); return; }
    setMensaje(p.tipo === "recibo" ? "Recibo generado: la factura quedó cobrada y la línea conciliada." : p.tipo === "deposito_cheque" ? "Depósito registrado: el cheque pasó de cartera al banco y la línea quedó conciliada." : `Lote ejecutado: ${d.ops} orden(es) de pago generadas, ${d.conciliadas} conciliadas con este extracto.`);
    cargar(); onCambio();
  }

  if (!lista.length && !mensaje) return null;
  const fmt = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
  return (
    <section aria-label="Propuestas del sistema" style={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 12, padding: 16, marginBottom: 16 }}>
      <h2 style={{ fontSize: 14, fontWeight: 700, margin: "0 0 4px" }}>El sistema propone ({lista.length})</h2>
      <p style={{ fontSize: 12, color: "var(--c-text-2)", margin: "0 0 10px" }}>Nada se hace solo: cada propuesta pide tu confirmación.</p>
      {mensaje && <p role="status" style={{ fontSize: 12, color: "var(--color-positive-text)" }}>{mensaje}</p>}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
        {lista.map(p => (
          <li key={p.tipo + p.linea_id} style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", fontSize: 13, borderTop: "1px solid var(--c-line)", paddingTop: 8 }}>
            <span style={{ flex: "1 1 320px", minWidth: 0 }}>{p.texto} <strong>{fmt.format(p.importe)}</strong></span>
            <button type="button" disabled={trabajando === p.linea_id} style={{ minHeight: 34, padding: "6px 14px", borderRadius: 8, border: 0, background: "var(--color-primary)", color: "#fff", fontWeight: 600, fontSize: 13, cursor: trabajando === p.linea_id ? "wait" : "pointer", opacity: trabajando === p.linea_id ? 0.6 : 1 }} onClick={() => void confirmar(p)}>
              {p.tipo === "recibo" ? "Generar recibo" : p.tipo === "deposito_cheque" ? "Registrar depósito" : "Ejecutar lote"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
