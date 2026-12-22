"use client";

import { useEffect, useState } from "react";
import { X, Loader2 } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";

const labelSt: React.CSSProperties = { display: "block", fontSize: "12px", fontWeight: 500, color: "var(--c-text-2)", marginBottom: "5px" };

/** Alta de una nota de débito (ndi) o de crédito (nci) interna. Queda en borrador hasta que se aprueba. */
export function NotaInterna({ clase, proveedores, onClose, onSaved }: {
  clase: "ndi" | "nci"; proveedores: any[]; onClose: () => void; onSaved: () => void;
}) {
  const credito = clase === "nci";
  const [form, setForm] = useState({ proveedor_id: "", factura_id: "", cuenta_id: "", fecha_emision: new Date().toISOString().slice(0, 10), fecha_vencimiento: "", importe: "", motivo: "", numero: "" });
  const [cuentas, setCuentas] = useState<any[]>([]);
  const [facturas, setFacturas] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (cambios: Partial<typeof form>) => setForm(f => ({ ...f, ...cambios }));

  useEffect(() => { fetch("/api/plan-cuentas?tipo=gasto").then(r => (r.ok ? r.json() : [])).then(setCuentas); }, []);
  useEffect(() => {
    setFacturas([]);
    if (!credito || !form.proveedor_id) return;
    let vivo = true;
    fetch(`/api/facturas-recibidas?proveedor_id=${form.proveedor_id}&estado=pendiente_pago`).then(r => r.json()).then(d => {
      if (vivo && Array.isArray(d)) setFacturas(d.filter((f: any) => !String(f.tipo_comprobante).startsWith("Nota de Cr")));
    });
    return () => { vivo = false; };
  }, [credito, form.proveedor_id]);

  const guardar = async () => {
    setSaving(true); setError("");
    const r = await fetch("/api/notas-internas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clase, ...form }) });
    const d = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) { setError(d.error || "No se pudo guardar"); return; }
    onSaved();
  };

  const listo = form.motivo.trim() && form.importe && form.cuenta_id && form.fecha_emision && (!credito || form.factura_id);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)" }} />
      <div style={{ position: "relative", background: "var(--color-card)", borderRadius: "12px", padding: "28px", width: "520px", maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
          <div style={{ fontSize: "16px", fontWeight: 700 }}>Nueva nota de {credito ? "crédito" : "débito"} interna</div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-secondary)" }}><X size={18} /></button>
        </div>
        <div style={{ background: "var(--color-warning-light)", borderRadius: "8px", padding: "10px 14px", marginBottom: "16px", fontSize: "12px", color: "var(--color-warning-text)" }}>
          Ajuste sin valor fiscal. Queda en borrador; al aprobarla genera el asiento{credito ? " y descuenta el saldo de la factura" : " y la obligación de pago"}.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
          <div style={{ gridColumn: "span 2" }}>
            <label style={labelSt}>Proveedor {credito ? "*" : "(opcional)"}</label>
            <select value={form.proveedor_id} onChange={e => set({ proveedor_id: e.target.value, factura_id: "" })}>
              <option value="">{credito ? "— Elegir proveedor —" : "— Interno (sin proveedor) —"}</option>
              {proveedores.map(p => <option key={p.id} value={p.id}>{p.razon_social} ({p.cuit})</option>)}
            </select>
          </div>
          {credito && (
            <div style={{ gridColumn: "span 2" }}>
              <label style={labelSt}>Factura a la que se imputa *</label>
              <select value={form.factura_id} onChange={e => set({ factura_id: e.target.value })} disabled={!form.proveedor_id}>
                <option value="">{form.proveedor_id && facturas.length === 0 ? "Sin facturas pendientes" : "— Elegir factura —"}</option>
                {facturas.map(f => <option key={f.id} value={f.id}>{f.tipo_comprobante} {f.numero} · {formatDate(f.fecha_emision)} · saldo {formatCurrency(Number(f.importe_total) - Number(f.credito_interno || 0))}</option>)}
              </select>
            </div>
          )}
          <div style={{ gridColumn: "span 2" }}>
            <label style={labelSt}>Motivo *</label>
            <input value={form.motivo} onChange={e => set({ motivo: e.target.value })} />
          </div>
          <div style={{ gridColumn: "span 2" }}>
            <label style={labelSt}>Cuenta contable *</label>
            <select value={form.cuenta_id} onChange={e => set({ cuenta_id: e.target.value })}>
              <option value="">— Elegir cuenta —</option>
              {cuentas.map(c => <option key={c.id} value={c.id}>{c.codigo} · {c.nombre}</option>)}
            </select>
          </div>
          <div><label style={labelSt}>Fecha *</label><input type="date" value={form.fecha_emision} onChange={e => set({ fecha_emision: e.target.value })} /></div>
          {!credito && <div><label style={labelSt}>Vencimiento</label><input type="date" value={form.fecha_vencimiento} onChange={e => set({ fecha_vencimiento: e.target.value })} /></div>}
          <div><label style={labelSt}>Importe *</label><input type="number" step="0.01" min="0" value={form.importe} onChange={e => set({ importe: e.target.value })} /></div>
          <div><label style={labelSt}>Número (opcional)</label><input value={form.numero} onChange={e => set({ numero: e.target.value })} placeholder="Automático" /></div>
        </div>
        {error && <div style={{ color: "var(--color-negative-text)", background: "var(--color-negative-light)", borderRadius: "8px", padding: "10px", fontSize: "13px", marginTop: "12px" }}>{error}</div>}
        <div style={{ display: "flex", gap: "10px", marginTop: "20px", justifyContent: "flex-end" }}>
          <button onClick={onClose} style={{ background: "var(--color-card)", border: "0.5px solid var(--color-border-strong)", borderRadius: "8px", padding: "9px 18px", fontSize: "13px", cursor: "pointer", fontFamily: "inherit" }}>Cancelar</button>
          <button onClick={guardar} disabled={saving || !listo} style={{ display: "flex", gap: "6px", alignItems: "center", background: "var(--color-warning)", color: "white", border: "none", borderRadius: "8px", padding: "9px 18px", fontSize: "13px", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", opacity: listo ? 1 : 0.5 }}>
            {saving && <Loader2 size={13} />} Guardar borrador
          </button>
        </div>
      </div>
    </div>
  );
}
