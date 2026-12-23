"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { AppLayout } from "@/components/AppLayout";
import { Plus, X, FileText, Trash2 } from "lucide-react";
import { VerAsiento } from "@/components/VerAsiento";
import { formatCurrency, formatDate } from "@/lib/utils";

const MEDIOS = ["transferencia", "cheque", "efectivo", "tarjeta", "otro"];

const badgeSt = (color: string): React.CSSProperties => ({
  display: "inline-block", padding: "2px 8px", borderRadius: "99px",
  fontSize: "11px", fontWeight: "600", background: color === "verde" ? "var(--color-positive-light)" : "var(--color-negative-light)",
  color: color === "verde" ? "var(--color-positive-text)" : "var(--color-negative-text)",
});

export default function RecibosPage() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === "admin";

  const [recibos, setRecibos]       = useState<any[]>([]);
  const [clientes, setClientes]     = useState<any[]>([]);
  const [cuentas, setCuentas]       = useState<any[]>([]);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState("");
  const [showForm, setShowForm]     = useState(false);
  const [saving, setSaving]         = useState(false);
  const [error, setError]           = useState("");

  // Formulario
  const [clienteId, setClienteId]   = useState("");
  const [numero, setNumero]         = useState("");
  const [fecha, setFecha]           = useState(() => new Date().toISOString().slice(0, 10));
  const [concepto, setConcepto]     = useState("");
  const [medioCobro, setMedioCobro] = useState("transferencia");
  const [cuentaBancoId, setCuentaBancoId] = useState("");
  const [facturasPend, setFacturasPend]   = useState<any[]>([]);
  const [selFacturas, setSelFacturas]     = useState<Record<number, number>>({});

  const fetchRecibos = async () => {
    setLoading(true);
    const res = await fetch(`/api/recibos-cobro?search=${encodeURIComponent(search)}`);
    if (res.ok) setRecibos(await res.json());
    setLoading(false);
  };

  const fetchClientes = async () => {
    const res = await fetch("/api/clientes");
    if (res.ok) setClientes(await res.json());
  };

  const fetchCuentas = async () => {
    // /api/bancos devuelve { cuentas, historial }; antes se pedía a una ruta inexistente y el selector quedaba vacío
    const res = await fetch("/api/bancos");
    if (res.ok) { const d = await res.json(); setCuentas(Array.isArray(d?.cuentas) ? d.cuentas : []); }
  };

  useEffect(() => { const b = new URLSearchParams(window.location.search).get("buscar"); if (b) setSearch(b); }, []);
  useEffect(() => { fetchRecibos(); }, [search]);
  useEffect(() => { fetchClientes(); fetchCuentas(); }, []);

  const fetchFacturasPend = async (cId: string) => {
    if (!cId) { setFacturasPend([]); return; }
    const res = await fetch(`/api/facturas-emitidas?estado=cobro_pendiente&search=`);
    if (!res.ok) return;
    const all: any[] = await res.json();
    setFacturasPend(all.filter((f: any) => String(f.cliente_id) === cId));
    setSelFacturas({});
  };

  const toggleFactura = (fid: number, total: number) => {
    setSelFacturas(prev => {
      const n = { ...prev };
      if (n[fid] !== undefined) delete n[fid]; else n[fid] = total;
      return n;
    });
  };

  const totalSeleccionado = Object.values(selFacturas).reduce((s, v) => s + Number(v), 0);

  const handleSave = async () => {
    if (!clienteId || !numero || !fecha || totalSeleccionado <= 0) {
      setError("Completá todos los campos y seleccioná al menos una factura"); return;
    }
    setSaving(true); setError("");
    const facturas = Object.entries(selFacturas).map(([fid, imp]) => ({ factura_id: Number(fid), importe: Number(imp) }));
    const res = await fetch("/api/recibos-cobro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cliente_id: Number(clienteId), numero, fecha, importe: totalSeleccionado, concepto, medio_cobro: medioCobro, cuenta_bancaria_id: cuentaBancoId || null, facturas }),
    });
    if (!res.ok) { const d = await res.json(); setError(d.error || "Error al guardar"); }
    else { setShowForm(false); fetchRecibos(); resetForm(); }
    setSaving(false);
  };

  const resetForm = () => {
    setClienteId(""); setNumero(""); setFecha(new Date().toISOString().slice(0, 10));
    setConcepto(""); setMedioCobro("transferencia"); setCuentaBancoId("");
    setFacturasPend([]); setSelFacturas({});
  };

  const handleDelete = async (id: number) => {
    if (!confirm("¿Eliminar este recibo? Las facturas vuelven a quedar pendientes de cobro y su asiento se anula con un reverso.")) return;
    const res = await fetch(`/api/recibos-cobro/${id}`, { method: "DELETE" });
    if (!res.ok) { const d = await res.json().catch(() => ({})); alert(d.error || "No se pudo eliminar el recibo"); }
    fetchRecibos();
  };

  const inputSt: React.CSSProperties = { width: "100%", border: "1px solid var(--c-line-2)", borderRadius: "8px", padding: "8px 12px", fontSize: "13px", outline: "none" };
  const selectSt: React.CSSProperties = { ...inputSt };
  const labelSt: React.CSSProperties = { fontSize: "12px", fontWeight: "600", color: "var(--c-text-2)", marginBottom: "4px", display: "block" };
  const primaryBtnSt: React.CSSProperties = { display: "flex", alignItems: "center", gap: "6px", background: "var(--color-primary)", color: "white", border: "none", borderRadius: "8px", padding: "9px 16px", fontSize: "13px", fontWeight: "600", cursor: "pointer" };

  return (
    <AppLayout>
      <div style={{ background: "var(--color-card)", borderBottom: "0.5px solid var(--color-border)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ fontSize: "16px", fontWeight: "600" }}>Recibos de cobro</div>
        {isAdmin && (
          <button onClick={() => { setError(""); setShowForm(true); }} style={primaryBtnSt}>
            <Plus size={15} /> Nuevo recibo
          </button>
        )}
      </div>

      <div style={{ padding: "24px 28px" }}>
        <div style={{ marginBottom: "16px" }}>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por cliente, número o concepto..."
            style={{ ...inputSt, maxWidth: "400px" }} />
        </div>

        <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflow: "hidden" }}>
          {loading ? (
            <div style={{ padding: "40px", textAlign: "center", color: "var(--color-text-secondary)" }}>Cargando...</div>
          ) : recibos.length === 0 ? (
            <div style={{ padding: "48px", textAlign: "center", color: "var(--c-text-muted)" }}>Sin recibos{search ? " que coincidan" : ""}</div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "var(--c-surface)" }}>
                  {["Nº Recibo", "FC cancelada", "Fecha", "Cliente", "Importe", "Medio", "Facturas", ""].map((h, i) => (
                    <th key={i} style={{ padding: "10px 14px", textAlign: "left", fontSize: "11px", fontWeight: "600", color: "var(--color-text-secondary)", letterSpacing: "0.05em", textTransform: "uppercase", borderBottom: "0.5px solid var(--color-border)" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recibos.map((r: any) => (
                  <tr key={r.id} style={{ borderBottom: "0.5px solid var(--c-line-soft)" }}>
                    <td style={{ ...td, fontWeight: 600, fontFamily: "monospace" }}>{r.numero}</td>
                    <td style={{ ...td, fontFamily: "monospace", fontSize: "12px" }}>{r.facturas_canceladas || "—"}</td>
                    <td style={td}>{formatDate(r.fecha)}</td>
                    <td style={td}>{r.cliente_nombre}{r.concepto && <div style={{ fontSize: "11px", color: "var(--c-text-muted)" }}>{r.concepto}</div>}</td>
                    <td style={{ ...td, fontWeight: 600, color: "var(--color-positive-text)" }}>{formatCurrency(r.importe)}</td>
                    <td style={{ ...td, fontSize: "12px", color: "var(--color-text-secondary)", textTransform: "capitalize" }}>{r.medio_cobro}</td>
                    <td style={td}>{r.cant_facturas} factura{r.cant_facturas !== 1 ? "s" : ""}</td>
                    <td style={{ ...td, whiteSpace: "nowrap", textAlign: "right" }}>
                      <a href={`/api/recibos-cobro/${r.id}/pdf`} target="_blank" rel="noopener noreferrer" style={{ ...accion, background: "var(--color-primary-light)", color: "var(--color-primary-text)", textDecoration: "none" }}>
                        <FileText size={12} /> Ver recibo
                      </a>
                      <VerAsiento tipo="recibo_cobro" id={Number(r.id)} />
                      {isAdmin && (
                        <button onClick={() => handleDelete(r.id)} style={{ ...accion, background: "var(--color-negative-light)", color: "var(--color-negative-text)" }}>
                          <Trash2 size={12} /> Eliminar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modal nuevo recibo */}
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ background: "var(--color-card)", borderRadius: "16px", padding: "28px", width: "680px", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 20px 60px var(--color-border-strong)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <div style={{ fontSize: "17px", fontWeight: "700" }}>Nuevo recibo de cobro</div>
              <button onClick={() => { setShowForm(false); resetForm(); }} style={{ background: "none", border: "none", cursor: "pointer" }}><X size={20} /></button>
            </div>

            {error && <div style={{ background: "var(--tint-red)", color: "var(--color-negative-text)", padding: "10px 14px", borderRadius: "8px", marginBottom: "16px", fontSize: "13px" }}>{error}</div>}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "16px" }}>
              <div>
                <label style={labelSt}>Cliente *</label>
                <select value={clienteId} onChange={e => { setClienteId(e.target.value); fetchFacturasPend(e.target.value); }} style={selectSt}>
                  <option value="">Seleccionar...</option>
                  {clientes.map((c: any) => <option key={c.id} value={c.id}>{c.razon_social}</option>)}
                </select>
              </div>
              <div>
                <label style={labelSt}>Número de recibo *</label>
                <input value={numero} onChange={e => setNumero(e.target.value)} style={inputSt} placeholder="RC-2026-0001" />
              </div>
              <div>
                <label style={labelSt}>Fecha *</label>
                <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} style={inputSt} />
              </div>
              <div>
                <label style={labelSt}>Medio de cobro</label>
                <select value={medioCobro} onChange={e => setMedioCobro(e.target.value)} style={selectSt}>
                  {MEDIOS.map(m => <option key={m} value={m} style={{ textTransform: "capitalize" }}>{m}</option>)}
                </select>
              </div>
              <div>
                <label style={labelSt}>Cuenta bancaria</label>
                <select value={cuentaBancoId} onChange={e => setCuentaBancoId(e.target.value)} style={selectSt}>
                  <option value="">Sin asignar</option>
                  {cuentas.map((c: any) => <option key={c.id} value={c.id}>{c.banco}{c.moneda ? ` (${c.moneda})` : ""}</option>)}
                </select>
              </div>
              <div>
                <label style={labelSt}>Concepto / referencia</label>
                <input value={concepto} onChange={e => setConcepto(e.target.value)} style={inputSt} />
              </div>
            </div>

            {/* Facturas pendientes */}
            <div style={{ marginBottom: "16px" }}>
              <div style={{ fontSize: "13px", fontWeight: "600", marginBottom: "8px" }}>Facturas pendientes de cobro</div>
              {facturasPend.length === 0 ? (
                <div style={{ padding: "16px", background: "var(--c-surface)", borderRadius: "8px", fontSize: "13px", color: "var(--c-text-muted)", textAlign: "center" }}>
                  {clienteId ? "Sin facturas pendientes para este cliente" : "Seleccioná un cliente primero"}
                </div>
              ) : (
                <div style={{ border: "1px solid var(--c-line)", borderRadius: "8px", overflow: "hidden" }}>
                  {facturasPend.map((f: any) => {
                    const sel = selFacturas[f.id] !== undefined;
                    const vencida = new Date(f.fecha_vencimiento) < new Date();
                    return (
                      <div key={f.id} onClick={() => toggleFactura(f.id, f.importe_total)}
                        style={{ display: "flex", alignItems: "center", gap: "12px", padding: "10px 14px", cursor: "pointer", background: sel ? "var(--color-primary-light)" : "var(--color-card)", borderBottom: "0.5px solid var(--c-line)" }}>
                        <input type="checkbox" checked={sel} onChange={() => {}} style={{ accentColor: "var(--color-primary)" }} />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: "13px", fontWeight: sel ? "600" : "400" }}>
                            {f.tipo_comprobante}-{f.numero}
                            {vencida && <span style={{ marginLeft: "8px", ...badgeSt("rojo") }}>Vencida</span>}
                          </div>
                          <div style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>{formatDate(f.fecha_vencimiento)} · {f.concepto}</div>
                        </div>
                        <div style={{ fontWeight: "600", fontSize: "13px" }}>{formatCurrency(f.importe_total)}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {totalSeleccionado > 0 && (
              <div style={{ background: "var(--color-positive-light)", borderRadius: "8px", padding: "12px 16px", marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontSize: "13px", color: "var(--color-positive-text)" }}>Total a cobrar</div>
                <div style={{ fontWeight: "700", fontSize: "17px", color: "var(--color-positive-text)" }}>{formatCurrency(totalSeleccionado)}</div>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button onClick={() => { setShowForm(false); resetForm(); }}
                style={{ padding: "9px 18px", borderRadius: "8px", border: "1px solid var(--c-line-2)", background: "var(--color-card)", fontSize: "13px", cursor: "pointer" }}>
                Cancelar
              </button>
              <button onClick={handleSave} disabled={saving} style={{ ...primaryBtnSt, opacity: saving ? 0.6 : 1 }}>
                <FileText size={14} /> {saving ? "Guardando..." : "Emitir recibo"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

const td: React.CSSProperties = { padding: "12px 14px", fontSize: "13px" };
const accion: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: "4px", border: "none", borderRadius: "6px", padding: "4px 9px", marginLeft: "5px", cursor: "pointer", fontSize: "11px", fontWeight: 600, fontFamily: "inherit" };
