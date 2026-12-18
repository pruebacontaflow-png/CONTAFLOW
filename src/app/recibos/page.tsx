"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { AppLayout } from "@/components/AppLayout";
import { Plus, X, FileText, Trash2, ChevronDown, ChevronRight, AlertTriangle } from "lucide-react";
import { VerAsiento } from "@/components/VerAsiento";
import { formatCurrency, formatDate } from "@/lib/utils";

const MEDIOS = ["transferencia", "cheque", "efectivo", "tarjeta", "otro"];

const badgeSt = (color: string): React.CSSProperties => ({
  display: "inline-block", padding: "2px 8px", borderRadius: "99px",
  fontSize: "11px", fontWeight: "600", background: color === "verde" ? "#e6f4f0" : "#f9ece7",
  color: color === "verde" ? "#0F6E56" : "#993C1D",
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
  const [expanded, setExpanded]     = useState<Set<number>>(new Set());
  const [detalles, setDetalles]     = useState<Record<number, any>>({});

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

  const toggleExpand = async (id: number) => {
    setExpanded(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
    if (!detalles[id]) {
      const res = await fetch(`/api/recibos-cobro/${id}`);
      if (res.ok) { const d = await res.json(); setDetalles(prev => ({ ...prev, [id]: d })); }
    }
  };

  const inputSt: React.CSSProperties = { width: "100%", border: "1px solid #d1d5db", borderRadius: "8px", padding: "8px 12px", fontSize: "13px", outline: "none" };
  const selectSt: React.CSSProperties = { ...inputSt };
  const labelSt: React.CSSProperties = { fontSize: "12px", fontWeight: "600", color: "#374151", marginBottom: "4px", display: "block" };
  const primaryBtnSt: React.CSSProperties = { display: "flex", alignItems: "center", gap: "6px", background: "#185fa5", color: "white", border: "none", borderRadius: "8px", padding: "9px 16px", fontSize: "13px", fontWeight: "600", cursor: "pointer" };

  return (
    <AppLayout>
      <div style={{ background: "white", borderBottom: "0.5px solid rgba(0,0,0,0.10)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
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

        <div style={{ background: "white", borderRadius: "12px", border: "0.5px solid rgba(0,0,0,0.10)", overflow: "hidden" }}>
          {loading ? (
            <div style={{ padding: "40px", textAlign: "center", color: "#6b7280" }}>Cargando...</div>
          ) : recibos.length === 0 ? (
            <div style={{ padding: "48px", textAlign: "center", color: "#9ca3af" }}>Sin recibos{search ? " que coincidan" : ""}</div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#f9fafb" }}>
                  {["", "Nº Recibo", "Fecha", "Cliente", "Importe", "Medio", "Facturas", ""].map((h, i) => (
                    <th key={i} style={{ padding: "10px 14px", textAlign: "left", fontSize: "11px", fontWeight: "600", color: "#6b7280", letterSpacing: "0.05em", textTransform: "uppercase", borderBottom: "0.5px solid rgba(0,0,0,0.08)" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recibos.map((r: any) => (
                  <>
                    <tr key={r.id} style={{ borderBottom: "0.5px solid rgba(0,0,0,0.06)", cursor: "pointer" }} onClick={() => toggleExpand(r.id)}>
                      <td style={{ padding: "12px 14px", width: "32px" }}>
                        {expanded.has(r.id) ? <ChevronDown size={14} color="#6b7280" /> : <ChevronRight size={14} color="#6b7280" />}
                      </td>
                      <td style={{ padding: "12px 14px", fontWeight: "600", fontFamily: "monospace", fontSize: "13px" }}>{r.numero}</td>
                      <td style={{ padding: "12px 14px", fontSize: "13px" }}>{formatDate(r.fecha)}</td>
                      <td style={{ padding: "12px 14px", fontSize: "13px" }}>{r.cliente_nombre}</td>
                      <td style={{ padding: "12px 14px", fontSize: "13px", fontWeight: "600", color: "#0F6E56" }}>{formatCurrency(r.importe)}</td>
                      <td style={{ padding: "12px 14px", fontSize: "12px", color: "#6b7280", textTransform: "capitalize" }}>{r.medio_cobro}</td>
                      <td style={{ padding: "12px 14px", fontSize: "13px" }}>{r.cant_facturas} factura{r.cant_facturas !== 1 ? "s" : ""}</td>
                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                        <a href={`/api/recibos-cobro/${r.id}/pdf`} target="_blank" rel="noopener noreferrer" title="Recibo (PDF)"
                          onClick={e => e.stopPropagation()}
                          style={{ color: "#185fa5", marginRight: "10px", display: "inline-flex", verticalAlign: "middle" }}>
                          <FileText size={14} />
                        </a>
                        <span style={{ marginRight: "10px" }}><VerAsiento tipo="recibo_cobro" id={Number(r.id)} compacto /></span>
                        {isAdmin && (
                          <button onClick={e => { e.stopPropagation(); handleDelete(r.id); }}
                            style={{ background: "none", border: "none", cursor: "pointer", color: "#993C1D" }}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                    {expanded.has(r.id) && detalles[r.id] && (
                      <tr key={`det-${r.id}`}>
                        <td colSpan={8} style={{ background: "#f9fafb", padding: "12px 28px 16px" }}>
                          <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "8px" }}>Facturas imputadas</div>
                          <table style={{ width: "100%", borderCollapse: "collapse" }}>
                            <thead>
                              <tr>
                                {["Tipo", "Número", "Fecha", "Total factura", "Imputado"].map(h => (
                                  <th key={h} style={{ textAlign: "left", fontSize: "11px", fontWeight: "600", color: "#9ca3af", padding: "4px 8px" }}>{h}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {(detalles[r.id].items || []).map((item: any) => (
                                <tr key={item.id}>
                                  <td style={{ padding: "4px 8px", fontSize: "12px" }}>{item.tipo_comprobante}</td>
                                  <td style={{ padding: "4px 8px", fontSize: "12px", fontFamily: "monospace" }}>{item.factura_numero}</td>
                                  <td style={{ padding: "4px 8px", fontSize: "12px" }}>{formatDate(item.fecha_emision)}</td>
                                  <td style={{ padding: "4px 8px", fontSize: "12px" }}>{formatCurrency(item.factura_total)}</td>
                                  <td style={{ padding: "4px 8px", fontSize: "12px", fontWeight: "600" }}>{formatCurrency(item.importe)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {detalles[r.id].concepto && (
                            <div style={{ marginTop: "8px", fontSize: "12px", color: "#6b7280" }}>Concepto: {detalles[r.id].concepto}</div>
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modal nuevo recibo */}
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ background: "white", borderRadius: "16px", padding: "28px", width: "680px", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.2)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <div style={{ fontSize: "17px", fontWeight: "700" }}>Nuevo recibo de cobro</div>
              <button onClick={() => { setShowForm(false); resetForm(); }} style={{ background: "none", border: "none", cursor: "pointer" }}><X size={20} /></button>
            </div>

            {error && <div style={{ background: "#fef2f2", color: "#991b1b", padding: "10px 14px", borderRadius: "8px", marginBottom: "16px", fontSize: "13px" }}>{error}</div>}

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
                <div style={{ padding: "16px", background: "#f9fafb", borderRadius: "8px", fontSize: "13px", color: "#9ca3af", textAlign: "center" }}>
                  {clienteId ? "Sin facturas pendientes para este cliente" : "Seleccioná un cliente primero"}
                </div>
              ) : (
                <div style={{ border: "1px solid #e5e7eb", borderRadius: "8px", overflow: "hidden" }}>
                  {facturasPend.map((f: any) => {
                    const sel = selFacturas[f.id] !== undefined;
                    const vencida = new Date(f.fecha_vencimiento) < new Date();
                    return (
                      <div key={f.id} onClick={() => toggleFactura(f.id, f.importe_total)}
                        style={{ display: "flex", alignItems: "center", gap: "12px", padding: "10px 14px", cursor: "pointer", background: sel ? "#e8f0fa" : "white", borderBottom: "0.5px solid #f3f4f6" }}>
                        <input type="checkbox" checked={sel} onChange={() => {}} style={{ accentColor: "#185fa5" }} />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: "13px", fontWeight: sel ? "600" : "400" }}>
                            {f.tipo_comprobante}-{f.numero}
                            {vencida && <span style={{ marginLeft: "8px", ...badgeSt("rojo") }}>Vencida</span>}
                          </div>
                          <div style={{ fontSize: "11px", color: "#6b7280" }}>{formatDate(f.fecha_vencimiento)} · {f.concepto}</div>
                        </div>
                        <div style={{ fontWeight: "600", fontSize: "13px" }}>{formatCurrency(f.importe_total)}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {totalSeleccionado > 0 && (
              <div style={{ background: "#e6f4f0", borderRadius: "8px", padding: "12px 16px", marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontSize: "13px", color: "#0F6E56" }}>Total a cobrar</div>
                <div style={{ fontWeight: "700", fontSize: "17px", color: "#0F6E56" }}>{formatCurrency(totalSeleccionado)}</div>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button onClick={() => { setShowForm(false); resetForm(); }}
                style={{ padding: "9px 18px", borderRadius: "8px", border: "1px solid #d1d5db", background: "white", fontSize: "13px", cursor: "pointer" }}>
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
