"use client";

import { useState } from "react";
import { CheckCircle2, FileText } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";

interface Item { id: number; nombre_original: string; carpeta_mes: string; tipo: string; motivo: string; monto: number; fecha: string; cbu: string; proveedor: string | null }

const btn: React.CSSProperties = { padding: "6px 12px", borderRadius: 8, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", fontSize: 12, cursor: "pointer" };
const btnP: React.CSSProperties = { ...btn, background: "var(--color-primary)", color: "#fff", border: "none" };
const TIPO: Record<string, string> = { comprobante: "Comprobante bancario", op: "Orden de pago", certificado: "Certificado de retención" };

/** Comprobantes de pago del Drive que no se pudieron vincular solos. Nunca marcan pagada una factura: solo se adjuntan a una OP. */
export function ComprobantesSinVincular({ items, onChange, onAviso }: { items: Item[]; onChange: () => void; onAviso: (m: string) => void }) {
  const [abierto, setAbierto] = useState<number | null>(null);
  const [cands, setCands] = useState<any[]>([]);
  const [opSel, setOpSel] = useState("");
  const [descartando, setDescartando] = useState<number | null>(null);
  const [motivo, setMotivo] = useState("");
  const [busy, setBusy] = useState(false);

  const abrir = async (id: number) => {
    if (abierto === id) { setAbierto(null); return; }
    setAbierto(id); setCands([]); setOpSel("");
    const r = await fetch(`/api/comprobantes-drive?candidatas=${id}`); const d = await r.json();
    setCands(Array.isArray(d) ? d : []);
  };
  const vincular = async (id: number) => {
    setBusy(true);
    const r = await fetch("/api/comprobantes-drive", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, accion: "vincular", op_id: Number(opSel) }) });
    const d = await r.json().catch(() => ({})); setBusy(false);
    if (!r.ok) { onAviso(d.error || "No se pudo vincular"); return; }
    onAviso(d.aviso || ""); setAbierto(null); onChange();
  };
  const descartar = async (id: number) => {
    setBusy(true);
    const r = await fetch("/api/comprobantes-drive", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, accion: "descartar", motivo }) });
    const d = await r.json().catch(() => ({})); setBusy(false);
    if (!r.ok) { onAviso(d.error || "No se pudo descartar"); return; }
    setDescartando(null); setMotivo(""); onChange();
  };

  if (items.length === 0) return (
    <div style={{ textAlign: "center", padding: 60, color: "var(--color-text-secondary)" }}>
      <CheckCircle2 size={36} style={{ margin: "0 auto 12px", display: "block", color: "var(--color-positive-text)" }} />
      No hay comprobantes de pago sin vincular
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ fontSize: 12.5, color: "var(--color-text-secondary)" }}>
        Estos archivos del Drive no coinciden con ninguna orden de pago. No se renombraron y no se marcó nada como pagado. Elegí la OP que corresponde o descartalos con un motivo.
      </div>
      {items.map(c => (
        <div key={c.id} style={{ background: "var(--color-card)", border: "0.5px solid var(--color-border)", borderRadius: 10, padding: "14px 16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
            <div style={{ display: "flex", gap: 10 }}>
              <FileText size={18} style={{ marginTop: 2 }} />
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{c.nombre_original} <span style={{ fontWeight: 400, color: "var(--color-text-secondary)" }}>· {TIPO[c.tipo] || c.tipo} · carpeta {c.carpeta_mes}</span></div>
                <div style={{ fontSize: 12.5, color: "var(--color-text-secondary)", marginTop: 2 }}>
                  {c.monto > 0 ? formatCurrency(c.monto) : "sin importe"}{c.fecha ? ` · ${formatDate(c.fecha)}` : ""}{c.proveedor ? ` · ${c.proveedor}` : ""}
                </div>
                <div style={{ fontSize: 12.5, marginTop: 4, color: "var(--color-warning-text)" }}>{c.motivo}</div>
              </div>
            </div>
            {c.tipo === "comprobante" && (
              <div style={{ display: "flex", gap: 8 }}>
                <button style={btn} onClick={() => abrir(c.id)}>{abierto === c.id ? "Cerrar" : "Vincular con una OP"}</button>
                <button style={btn} onClick={() => { setDescartando(c.id); setMotivo(""); }}>Descartar</button>
              </div>
            )}
          </div>
          {abierto === c.id && (
            <div style={{ marginTop: 12, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {cands.length === 0 ? <span style={{ fontSize: 12.5 }}>No hay órdenes de pago sin comprobante cerca de esa fecha. Primero hay que generar la OP o ejecutar el lote.</span> : (
                <>
                  <select value={opSel} onChange={e => setOpSel(e.target.value)} aria-label="Orden de pago" style={{ padding: "6px 8px", borderRadius: 8, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", fontSize: 12.5, minWidth: 380 }}>
                    <option value="">— Elegí la orden de pago —</option>
                    {cands.map(o => <option key={o.id} value={o.id}>{o.numero} · {o.proveedor} · {formatDate(o.fecha)} · neto {formatCurrency(o.importe_neto)}</option>)}
                  </select>
                  <button style={btnP} disabled={!opSel || busy} onClick={() => vincular(c.id)}>Vincular, renombrar y preparar el aviso</button>
                </>
              )}
            </div>
          )}
          {descartando === c.id && (
            <div style={{ marginTop: 12, display: "flex", gap: 8, alignItems: "center" }}>
              <input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Motivo (obligatorio)" aria-label="Motivo del descarte" style={{ padding: "6px 10px", borderRadius: 8, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", fontSize: 12.5, width: 340 }} />
              <button style={btnP} disabled={!motivo.trim() || busy} onClick={() => descartar(c.id)}>Confirmar descarte</button>
              <button style={btn} onClick={() => setDescartando(null)}>Cancelar</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
