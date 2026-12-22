"use client";

import { useEffect, useState } from "react";
import { X, Trash2 } from "lucide-react";
import { formatDate } from "@/lib/utils";

const TIPOS = ["Llamado", "Email", "WhatsApp", "Carta documento", "Visita", "Otro"];
const RESULTADOS = ["Sin contacto", "Prometió pago", "Pago parcial", "Niega deuda", "Acordó plan", "Pagó total"];
const lbl: React.CSSProperties = { display: "block", fontSize: "12px", fontWeight: 500, color: "var(--c-text-2)", marginBottom: "4px" };

/** Gestiones de cobranza de una factura emitida: historial y alta. */
export function Gestiones({ factura, titulo, admin, onClose }: { factura: any; titulo: string; admin: boolean; onClose: () => void }) {
  const vacio = () => ({ fecha: new Date().toISOString().slice(0, 10), tipo: "Email", resultado: "", notas: "", proxima_accion: "", fecha_proxima: "" });
  const [lista, setLista] = useState<any[]>([]);
  const [form, setForm] = useState(vacio);
  const [error, setError] = useState("");
  const set = (c: Partial<ReturnType<typeof vacio>>) => setForm(f => ({ ...f, ...c }));

  const cargar = async () => {
    const r = await fetch(`/api/gestiones-cobranza?factura_id=${factura.id}`);
    if (r.ok) setLista(await r.json());
  };
  useEffect(() => { cargar(); }, [factura.id]);

  const guardar = async () => {
    setError("");
    const r = await fetch("/api/gestiones-cobranza", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, factura_id: factura.id }) });
    if (!r.ok) { const d = await r.json().catch(() => ({})); setError(d.error || "No se pudo guardar"); return; }
    setForm(vacio()); cargar();
  };

  const borrar = async (id: number) => {
    if (!confirm("¿Eliminar esta gestión?")) return;
    await fetch(`/api/gestiones-cobranza/${id}`, { method: "DELETE" });
    cargar();
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
      <div style={{ position: "relative", background: "var(--color-card)", borderRadius: "14px", padding: "22px", width: "560px", maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "14px" }}>
          <div style={{ fontSize: "15px", fontWeight: 700 }}>Gestiones de cobranza — {titulo}</div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-secondary)" }}><X size={18} /></button>
        </div>
        {lista.length === 0 ? <div style={{ fontSize: "13px", color: "var(--c-text-muted)", marginBottom: "14px" }}>Sin gestiones registradas</div> : lista.map(g => (
          <div key={g.id} style={{ border: "0.5px solid var(--color-border)", borderRadius: "8px", padding: "10px 12px", marginBottom: "8px" }}>
            <div style={{ display: "flex", gap: "8px", alignItems: "center", fontSize: "12px", color: "var(--color-text-secondary)" }}>
              <span className="badge badge-blue">{g.tipo}</span>
              {g.resultado && <span className="badge badge-gray">{g.resultado}</span>}
              <span>{formatDate(g.fecha)}</span><span style={{ flex: 1 }}>{g.usuario}</span>
              {admin && <button onClick={() => borrar(g.id)} title="Eliminar" style={{ background: "none", border: "none", cursor: "pointer", color: "var(--c-text-muted)" }}><Trash2 size={12} /></button>}
            </div>
            <div style={{ fontSize: "13px", marginTop: "6px" }}>{g.notas}</div>
            {g.proxima_accion && <div style={{ fontSize: "12px", color: "var(--color-primary-text)", marginTop: "4px" }}>Próxima: {g.proxima_accion}{g.fecha_proxima ? ` (${formatDate(g.fecha_proxima)})` : ""}</div>}
          </div>
        ))}
        {admin && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", borderTop: "0.5px solid var(--c-line)", paddingTop: "14px" }}>
            <div><label style={lbl}>Fecha *</label><input type="date" value={form.fecha} onChange={e => set({ fecha: e.target.value })} /></div>
            <div><label style={lbl}>Tipo *</label><select value={form.tipo} onChange={e => set({ tipo: e.target.value })}>{TIPOS.map(t => <option key={t}>{t}</option>)}</select></div>
            <div style={{ gridColumn: "span 2" }}><label style={lbl}>Resultado</label><select value={form.resultado} onChange={e => set({ resultado: e.target.value })}><option value="">— sin resultado —</option>{RESULTADOS.map(t => <option key={t}>{t}</option>)}</select></div>
            <div style={{ gridColumn: "span 2" }}><label style={lbl}>Notas *</label><input value={form.notas} onChange={e => set({ notas: e.target.value })} /></div>
            <div><label style={lbl}>Próxima acción</label><input value={form.proxima_accion} onChange={e => set({ proxima_accion: e.target.value })} /></div>
            <div><label style={lbl}>Fecha próxima acción</label><input type="date" value={form.fecha_proxima} onChange={e => set({ fecha_proxima: e.target.value })} /></div>
            {error && <div style={{ gridColumn: "span 2", color: "var(--color-negative-text)", fontSize: "13px" }}>{error}</div>}
            <div style={{ gridColumn: "span 2", textAlign: "right" }}>
              <button onClick={guardar} disabled={!form.notas.trim()} style={{ background: "var(--color-primary)", color: "white", border: "none", borderRadius: "8px", padding: "8px 16px", fontSize: "13px", fontWeight: 600, cursor: "pointer", opacity: form.notas.trim() ? 1 : 0.5 }}>Guardar gestión</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
