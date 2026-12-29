"use client";

import { useEffect, useMemo, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "next-auth/react";
import { Plus, Edit2, Trash2, X, Search } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { TablaFiltrable } from "@/components/TablaFiltrable";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

/** Meses que cubre el período de una comisión: "2025-01/03" → enero a marzo de 2025; "2026-02" o "2025/11" → un mes. */
function mesesDelPeriodo(periodo: string): { anio: number; desde: number; hasta: number } | null {
  const m = /^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2}))?/.exec(String(periodo || "").trim());
  if (!m) return null;
  const desde = Number(m[2]);
  const hasta = m[3] && Number(m[3]) >= desde && Number(m[3]) <= 12 ? Number(m[3]) : desde;
  return { anio: Number(m[1]), desde, hasta };
}

const ESTADOS: Record<string, { label: string; cls: string }> = {
  pendiente: { label: "Pendiente", cls: "badge-yellow" },
  aprobada:  { label: "Aprobada",  cls: "badge-blue" },
  pagada:    { label: "Pagada",    cls: "badge-green" },
  "sin factura": { label: "Sin factura", cls: "badge-red" },
  "sin comisión": { label: "Sin comisión", cls: "badge-gray" },
  "facturada en 2026": { label: "Facturada en 2026", cls: "badge-blue" },
};

const emptyForm = { acuerdo_id: "", empleado: "", periodo: "", base_calculo: "", porcentaje: "", importe: "", estado: "pendiente", fecha_pago: "", notas: "" };

export default function ComisionesPage() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === "admin";
  const [comisiones, setComisiones] = useState<any[]>([]);
  const [acuerdos, setAcuerdos] = useState<any[]>([]);
  const [porCobrado, setPorCobrado] = useState<{ reglas: any[]; calculos: any[] }>({ reglas: [], calculos: [] });
  const [loading, setLoading] = useState(true);
  const [estadoFilter, setEstadoFilter] = useState("");
  const [anioFiltro, setAnioFiltro] = useState("");
  const [mesFiltro, setMesFiltro] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const fetch_ = async () => {
    setLoading(true);
    const qs = new URLSearchParams({ estado: estadoFilter });
    setComisiones(await (await fetch(`/api/comisiones?${qs}`)).json());
    setLoading(false);
  };

  useEffect(() => { fetch_(); }, [estadoFilter]);
  useEffect(() => { (async () => { const r = await fetch("/api/comisiones/reglas"); if (r.ok) setPorCobrado(await r.json()); })(); }, []);
  useEffect(() => { (async () => { setAcuerdos(await (await fetch("/api/acuerdos-comerciales?estado=activo")).json()); })(); }, []);

  const calcImporte = () => {
    const base = parseFloat(form.base_calculo) || 0;
    const pct = parseFloat(form.porcentaje) || 0;
    return base * pct / 100;
  };

  const openEdit = (c: any) => {
    setForm({ acuerdo_id: c.acuerdo_id ? String(c.acuerdo_id) : "", empleado: c.empleado, periodo: c.periodo, base_calculo: String(c.base_calculo || ""), porcentaje: String(c.porcentaje || ""), importe: String(c.importe || ""), estado: c.estado, fecha_pago: c.fecha_pago || "", notas: c.notas || "" });
    setEditId(c.id); setError(""); setShowForm(true);
  };

  const handleSave = async () => {
    setSaving(true); setError("");
    const url = editId ? `/api/comisiones/${editId}` : "/api/comisiones";
    const body = { ...form, acuerdo_id: form.acuerdo_id ? parseInt(form.acuerdo_id) : null, base_calculo: parseFloat(form.base_calculo) || 0, porcentaje: parseFloat(form.porcentaje) || 0, importe: parseFloat(form.importe) || calcImporte() };
    const res = await fetch(url, { method: editId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) { setShowForm(false); fetch_(); } else { const j = await res.json(); setError(j.error || "Error"); }
    setSaving(false);
  };

  const handleDelete = async (id: number) => {
    if (!confirm("¿Eliminar esta comisión?")) return;
    await fetch(`/api/comisiones/${id}`, { method: "DELETE" });
    fetch_();
  };

  // Período: año y mes (la comisión de varios meses, como "2025-01/03", entra si cubre el mes elegido)
  const aniosDisp = Array.from(new Set(comisiones.map(c => mesesDelPeriodo(c.periodo)?.anio).filter(Boolean) as number[])).sort((a, b) => b - a);
  // useMemo: la tabla avisa cuántas filas se ven (onFiltradas); si la lista cambiara en cada render, ese aviso entraría en un bucle
  const delPeriodo = useMemo(() => comisiones.filter(c => {
    if (!anioFiltro && !mesFiltro) return true;
    const r = mesesDelPeriodo(c.periodo);
    if (!r) return false;
    if (anioFiltro && r.anio !== Number(anioFiltro)) return false;
    if (mesFiltro && !(Number(mesFiltro) >= r.desde && Number(mesFiltro) <= r.hasta)) return false;
    return true;
  }), [comisiones, anioFiltro, mesFiltro]);
  // Cobrado mes a mes (fecha de pago) de lo que se ve
  const cobradoPorMes = new Map<string, Map<string, number>>();
  for (const c of delPeriodo) if (c.estado === "pagada" && c.fecha_pago) {
    const mes = String(c.fecha_pago).slice(0, 7);
    if (!cobradoPorMes.has(mes)) cobradoPorMes.set(mes, new Map());
    const m = cobradoPorMes.get(mes)!; m.set(c.empleado, (m.get(c.empleado) || 0) + Number(c.importe || 0));
  }
  const empleados = Array.from(new Set(delPeriodo.map(c => c.empleado)));
  const [enTabla, setEnTabla] = useState<any[] | null>(null);
  const visibles = enTabla ?? delPeriodo;

  const totalPendiente = visibles.filter(c => c.estado === "pendiente").reduce((a, c) => a + c.importe, 0);

  return (
    <AppLayout>
      <div style={{ background: "var(--color-card)", borderBottom: "0.5px solid var(--color-border)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ fontSize: "16px", fontWeight: "600" }}>Comisiones</div>
        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <select value={estadoFilter} onChange={e => setEstadoFilter(e.target.value)} style={{ padding: "5px 10px", fontSize: "13px", borderRadius: "7px", border: "0.5px solid var(--c-line)" }}>
            <option value="">Todos los estados</option>
            {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <select aria-label="Año" value={anioFiltro} onChange={e => setAnioFiltro(e.target.value)} style={{ padding: "5px 10px", fontSize: "13px", borderRadius: "7px", border: "0.5px solid var(--c-line)", width: "auto" }}>
            <option value="">Todos los años</option>
            {aniosDisp.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <select aria-label="Mes" value={mesFiltro} onChange={e => setMesFiltro(e.target.value)} style={{ padding: "5px 10px", fontSize: "13px", borderRadius: "7px", border: "0.5px solid var(--c-line)", width: "auto" }}>
            <option value="">Todos los meses</option>
            {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          {isAdmin && <button className="btn-primary" onClick={() => { setForm({ ...emptyForm }); setEditId(null); setError(""); setShowForm(true); }} style={{ display: "flex", alignItems: "center", gap: "6px" }}><Plus size={14} /> Nueva comisión</button>}
        </div>
      </div>

      <div style={{ padding: "24px 28px", flex: 1, overflowY: "auto" }}>
        <div style={{ background: "var(--tint-blue)", borderRadius: "10px", padding: "12px 18px", marginBottom: "16px", border: "0.5px solid var(--c-primary-border)", fontSize: "12px", color: "var(--c-text-2)" }}>
          <b>Cálculo hasta 10/2026:</b> 10% de (facturación emitida del mes − gastos del área comercial), repartido entre los 2 comerciales. Desde el 01/05/2025 se paga según el cumplimiento de la proyección: 0% a 60% → 0% · 61% a 85% → 50% · 86% a 95% → 70% · 96% a 110% → 100% · más de 110% → 150%. Todos los acuerdos los lleva Leandro Dahlman; en 2025 la comisión se divide en partes iguales con Diego Waciarz. Fee mensual de Leandro: $1.000.000 desde mayo 2025 (factura mensual "Sueldo" en Proveedores).
        </div>
        {porCobrado.reglas.map(r => (
          <div key={r.vigente_desde} style={{ background: "var(--color-card)", borderRadius: "10px", padding: "12px 18px", marginBottom: "16px", border: "0.5px solid var(--color-border)", fontSize: "12px" }}>
            <b>{r.descripcion}</b>
            {porCobrado.calculos.filter(c => c.periodo >= r.vigente_desde).map(c => (
              <div key={c.periodo} style={{ marginTop: "6px", color: "var(--c-text-2)" }}>
                {c.periodo}: cobrado {formatCurrency(c.base)} × {Math.round(c.pct * 100)}% = <b>{formatCurrency(c.importe)}</b>
                {c.facturas.length > 0 && <span style={{ color: "var(--color-text-secondary)" }}> · facturas {c.facturas.map((f: any) => f.numero).join(", ")}</span>}
              </div>
            ))}
          </div>
        ))}
        {visibles.length > 0 && (
          <div style={{ display: "flex", gap: "12px", marginBottom: "20px", flexWrap: "wrap" }}>
            {Array.from(new Set(visibles.map(c => c.empleado))).map(emp => {
              const rows = visibles.filter(c => c.empleado === emp);
              const total = rows.reduce((a, c) => a + (c.importe || 0), 0);
              const pagado = rows.filter(c => c.estado === "pagada").reduce((a, c) => a + (c.importe || 0), 0);
              return (
                <div key={emp} style={{ background: "var(--color-card)", borderRadius: "10px", border: "0.5px solid var(--color-border)", padding: "12px 18px", minWidth: "240px" }}>
                  <div style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>{emp}</div>
                  <div style={{ fontSize: "16px", fontWeight: 700 }}>{formatCurrency(total)}</div>
                  <div style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>Facturado y pagado: {formatCurrency(pagado)} · Sin factura: {rows.filter(c => c.estado === "sin factura").length} período(s)</div>
                </div>
              );
            })}
          </div>
        )}
        {totalPendiente > 0 && (
          <div style={{ background: "var(--color-warning-light)", borderRadius: "10px", padding: "12px 20px", marginBottom: "20px", border: "0.5px solid var(--c-warning-border)", display: "flex", justifyContent: "space-between" }}>
            <span style={{ fontSize: "13px", color: "var(--color-warning-text)" }}>Comisiones pendientes de pago</span>
            <span style={{ fontSize: "14px", fontWeight: "700", color: "var(--color-warning-text)" }}>{formatCurrency(totalPendiente)}</span>
          </div>
        )}

        {cobradoPorMes.size > 0 && (
          <details style={{ background: "var(--color-card)", borderRadius: "10px", border: "0.5px solid var(--color-border)", padding: "10px 16px", marginBottom: "16px" }}>
            <summary style={{ cursor: "pointer", fontSize: "13px", fontWeight: 600 }}>Cobrado mes a mes por comercial (por fecha de pago, de las comisiones que se ven)</summary>
            <table className="data-table" style={{ marginTop: "10px", fontSize: "12px" }}>
              <thead><tr><th>Mes</th>{empleados.map(e => <th key={e} style={{ textAlign: "right" }}>{e}</th>)}<th style={{ textAlign: "right" }}>Total</th></tr></thead>
              <tbody>
                {Array.from(cobradoPorMes.keys()).sort().map(mes => {
                  const fila = cobradoPorMes.get(mes)!;
                  return (<tr key={mes}><td>{MESES[Number(mes.slice(5, 7)) - 1]} {mes.slice(0, 4)}</td>{empleados.map(e => <td key={e} style={{ textAlign: "right" }}>{fila.get(e) ? formatCurrency(fila.get(e)!) : "—"}</td>)}<td style={{ textAlign: "right", fontWeight: 700 }}>{formatCurrency(Array.from(fila.values()).reduce((a, b) => a + b, 0))}</td></tr>);
                })}
              </tbody>
            </table>
          </details>
        )}

        <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflow: "hidden" }}>
          {loading ? <div style={{ padding: "40px", textAlign: "center", color: "var(--color-text-secondary)" }}>Cargando...</div> : (
            <TablaFiltrable<any>
              filas={delPeriodo} rowKey={c => c.id} vacio="Sin comisiones" onFiltradas={setEnTabla}
              columnas={[
                { key: "empleado", titulo: "Comercial", valor: c => c.empleado, cellStyle: { fontWeight: "500" } },
                { key: "periodo", titulo: "Período", valor: c => c.periodo, cellStyle: { fontFamily: "monospace", fontSize: "12px" } },
                { key: "base", titulo: "Base (ingresos − gastos)", tipo: "numero", align: "right", valor: c => Number(c.base_calculo || 0), render: c => c.base_calculo > 0 ? formatCurrency(c.base_calculo) : "—" },
                { key: "pct", titulo: "% comisión", tipo: "numero", align: "right", valor: c => Number(c.porcentaje || 0), render: c => (
                  <>{c.porcentaje > 0 ? `${c.porcentaje}%` : "—"}{c.pct_comision != null && c.pct_comision !== 100 ? <div style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>factor {c.pct_comision}%</div> : null}</>
                ) },
                { key: "cumpl", titulo: "% cumplimiento", tipo: "numero", align: "right", valor: c => c.pct_cumplimiento, render: c => c.pct_cumplimiento != null ? `${Number(c.pct_cumplimiento).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%` : "—" },
                { key: "importe", titulo: "Importe", tipo: "numero", align: "right", valor: c => Number(c.importe || 0), cellStyle: { fontWeight: "700" }, render: c => formatCurrency(c.importe) },
                { key: "estado", titulo: "Estado", valor: c => ESTADOS[c.estado]?.label || c.estado, render: c => <span className={`badge ${ESTADOS[c.estado]?.cls || "badge-gray"}`}>{ESTADOS[c.estado]?.label || c.estado}</span> },
                { key: "pago", titulo: "Fecha de pago", tipo: "fecha", valor: c => c.fecha_pago || "", cellStyle: { fontSize: "12px" }, render: c => c.fecha_pago ? formatDate(c.fecha_pago) : "—" },
                { key: "notas", titulo: "Notas", valor: c => c.notas || "", render: c => <span style={{ fontSize: "12px", color: c.coincide_factura === 0 || c.estado === "sin factura" ? "var(--color-negative-text)" : "var(--color-text-secondary)", display: "block", maxWidth: "340px" }}>{c.notas || "—"}</span> },
                ...(isAdmin ? [{ key: "acc", titulo: "", filtrable: false, render: (c: any) => (
                  <div style={{ display: "flex", gap: "4px", justifyContent: "flex-end" }}>
                        <button onClick={() => openEdit(c)} style={iconBtn}><Edit2 size={13} /></button>
                        <button onClick={() => handleDelete(c.id)} style={{ ...iconBtn, color: "var(--color-negative-text)" }}><Trash2 size={13} /></button>
                      </div>
                ) }] : []),
              ]}
              pie={(f, n) => (
                <tr style={{ fontWeight: 700, background: "var(--c-surface)" }}>
                  <td colSpan={5} style={{ textAlign: "right" }}>Total de las {f.length} comisiones que se ven</td>
                  <td style={{ textAlign: "right" }}>{formatCurrency(f.reduce((a, c) => a + Number(c.importe || 0), 0))}</td>
                  <td colSpan={n - 6}></td>
                </tr>
              )}
            />
          )}
        </div>
      </div>

      {showForm && (
        <div style={{ position: "fixed", inset: 0, zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div onClick={() => setShowForm(false)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)" }} />
          <div style={{ position: "relative", background: "var(--color-card)", borderRadius: "12px", padding: "28px", width: "520px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "20px" }}>
              <div style={{ fontSize: "15px", fontWeight: "700" }}>{editId ? "Editar comisión" : "Nueva comisión"}</div>
              <button onClick={() => setShowForm(false)} style={iconBtn}><X size={18} /></button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
              <div style={{ gridColumn: "span 2" }}><label style={lbl}>Empleado *</label><input value={form.empleado} onChange={e => setForm(f => ({ ...f, empleado: e.target.value }))} placeholder="Nombre del empleado" /></div>
              <div><label style={lbl}>Período *</label><input value={form.periodo} onChange={e => setForm(f => ({ ...f, periodo: e.target.value }))} placeholder="Ej: 2024/11" /></div>
              <div><label style={lbl}>Acuerdo</label>
                <select value={form.acuerdo_id} onChange={e => setForm(f => ({ ...f, acuerdo_id: e.target.value }))}>
                  <option value="">— sin acuerdo —</option>
                  {acuerdos.map(a => <option key={a.id} value={a.id}>{a.descripcion}</option>)}
                </select>
              </div>
              <div><label style={lbl}>Base de cálculo</label>
                <input type="number" value={form.base_calculo} onChange={e => { const v = e.target.value; setForm(f => ({ ...f, base_calculo: v, importe: String(parseFloat(v) * parseFloat(f.porcentaje || "0") / 100 || 0) })); }} placeholder="0.00" step="0.01" />
              </div>
              <div><label style={lbl}>Porcentaje (%)</label>
                <input type="number" value={form.porcentaje} onChange={e => { const v = e.target.value; setForm(f => ({ ...f, porcentaje: v, importe: String(parseFloat(f.base_calculo || "0") * parseFloat(v) / 100 || 0) })); }} placeholder="0" step="0.5" />
              </div>
              <div style={{ gridColumn: "span 2" }}><label style={lbl}>Importe</label>
                <div style={{ background: "var(--tint-green)", borderRadius: "8px", padding: "10px 14px", fontSize: "16px", fontWeight: "700", color: "var(--color-positive-text)" }}>
                  {formatCurrency(parseFloat(form.importe) || calcImporte())}
                </div>
              </div>
              <div><label style={lbl}>Estado</label>
                <select value={form.estado} onChange={e => setForm(f => ({ ...f, estado: e.target.value }))}>
                  {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
              <div><label style={lbl}>Fecha de pago</label><input type="date" value={form.fecha_pago} onChange={e => setForm(f => ({ ...f, fecha_pago: e.target.value }))} /></div>
              <div style={{ gridColumn: "span 2" }}><label style={lbl}>Notas</label><input value={form.notas} onChange={e => setForm(f => ({ ...f, notas: e.target.value }))} /></div>
            </div>
            {error && <div style={{ color: "var(--color-negative-text)", fontSize: "13px", marginTop: "12px", background: "var(--color-negative-light)", padding: "10px", borderRadius: "8px" }}>{error}</div>}
            <div style={{ display: "flex", gap: "10px", marginTop: "20px", justifyContent: "flex-end" }}>
              <button onClick={() => setShowForm(false)} style={cancelBtn}>Cancelar</button>
              <button onClick={handleSave} disabled={saving} style={primaryBtn}>{saving ? "Guardando..." : "Guardar"}</button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

const lbl: React.CSSProperties = { display: "block", fontSize: "12px", fontWeight: "500", color: "var(--c-text-2)", marginBottom: "5px" };
const iconBtn: React.CSSProperties = { background: "var(--c-surface)", border: "0.5px solid var(--color-border)", borderRadius: "7px", width: "30px", height: "30px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--color-text-secondary)" };
const primaryBtn: React.CSSProperties = { display: "flex", alignItems: "center", gap: "7px", background: "var(--color-primary)", color: "white", border: "none", borderRadius: "8px", padding: "8px 16px", fontSize: "13px", fontWeight: "600", cursor: "pointer", fontFamily: "inherit" };
const cancelBtn: React.CSSProperties = { background: "var(--color-card)", color: "var(--c-text-2)", border: "0.5px solid var(--color-border-strong)", borderRadius: "8px", padding: "9px 20px", fontSize: "14px", fontWeight: "500", cursor: "pointer", fontFamily: "inherit" };
