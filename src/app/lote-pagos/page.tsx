"use client";

import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "next-auth/react";
import {
  Plus, Search, X, AlertTriangle, Building2,
  ChevronDown, ChevronRight, CheckCircle2, XCircle, Trash2,
  Loader2, Send, Download, FileSpreadsheet,
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";

const TABS = [
  { key: "pendientes", label: "Vigentes" },
  { key: "aprobados",  label: "Aprobados" },
  { key: "ejecutados", label: "Ejecutados" },
  { key: "rechazados", label: "Rechazados" },
];

const BADGE_ESTADO: Record<string, { label: string; color: string; bg: string }> = {
  borrador:  { label: "Borrador",           color: "var(--color-warning-text)", bg: "var(--color-warning-light)" },
  pendiente: { label: "Pend. aprobación",   color: "var(--c-purple-text)", bg: "var(--tint-purple)" },
  aprobado:  { label: "Aprobado",           color: "var(--color-primary-text)", bg: "var(--color-primary-light)" },
  ejecutado: { label: "Ejecutado",          color: "var(--color-positive-text)", bg: "var(--color-positive-light)" },
  cancelado: { label: "Rechazado",          color: "var(--color-text-secondary)", bg: "var(--c-surface-2)" },
};

export default function LotePagosPage() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === "admin";
  const permisosUsuario: string[] = (session?.user as any)?.permisos ?? [];
  const puedeArmar = isAdmin || permisosUsuario.includes("armar_lotes");
  const puedeAprobar = isAdmin || permisosUsuario.includes("aprobar_lotes");

  const [tab, setTab] = useState("pendientes");
  const [search, setSearch] = useState("");
  const [lotes, setLotes] = useState<any[]>([]);
  const [lotesError, setLotesError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [checkedIds, setCheckedIds] = useState<Set<number>>(new Set());

  // Modal de nuevo lote — paso a paso
  const [showForm, setShowForm] = useState(false);
  const [paso, setPaso] = useState<1 | 2>(1);
  const [fechaPago, setFechaPago] = useState("");
  const [candidatos, setCandidatos] = useState<any[]>([]);
  const [notasCredito, setNotasCredito] = useState<any[]>([]);
  const [loadingCand, setLoadingCand] = useState(false);
  const [selItems, setSelItems] = useState<Set<number>>(new Set());
  const [ncSel, setNcSel] = useState<Set<number>>(new Set());
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  const [buscandoComp, setBuscandoComp] = useState(false);
  const [msgComp, setMsgComp] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const fetchLotes = async () => {
    setLoading(true);
    setLotesError("");
    try {
      const qs = new URLSearchParams({ tab, search });
      const res = await fetch(`/api/lotes-pagos?${qs}`);
      if (!res.ok) {
        if (res.redirected || res.status === 401 || res.status === 403) {
          setLotesError("Tu sesión no está disponible. Volvé a iniciar sesión.");
          return;
        }
        throw new Error("Respuesta no exitosa al cargar lotes");
      }
      if (res.redirected && new URL(res.url).pathname === "/login") {
        setLotesError("Tu sesión no está disponible. Volvé a iniciar sesión.");
        return;
      }
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Respuesta inesperada al cargar lotes");
      setLotes(data);
    } catch {
      setLotesError("No se pudieron cargar los lotes de pago. Probá de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchLotes(); }, [tab, search]);

  const openDetail = async (id: number) => {
    setLoadingDetail(true);
    const res = await fetch(`/api/lotes-pagos/${id}`);
    setSelected(await res.json());
    setLoadingDetail(false);
  };

  const putLote = async (id: number, payload: any) => {
    const res = await fetch(`/api/lotes-pagos/${id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) alert(d.error || "No se pudo completar la acción");
    else if (d.avisos?.length) alert("Lote ejecutado. Avisos:\n" + d.avisos.join("\n"));
    fetchLotes();
    openDetail(id);
  };

  const buscarComprobantes = async (id: number) => {
    setBuscandoComp(true); setMsgComp("");
    try {
      const r = await fetch(`/api/lotes-pagos/${id}/comprobantes`, { method: "POST" });
      const d = await r.json();
      setMsgComp(d.error || d.resumen || "");
      await openDetail(id);
      fetchLotes && fetchLotes();
    } catch { setMsgComp("No se pudo buscar en el Drive."); }
    setBuscandoComp(false);
  };

  const cambiarEstado = (id: number, estado: string) => putLote(id, { estado });

  const quitarItem = (loteId: number, itemId: number) => {
    if (!confirm("¿Sacar esta factura del lote? Vuelve a quedar pendiente de pago.")) return;
    return putLote(loteId, { accion: "quitar_item", item_id: itemId });
  };

  const handleDelete = async (id: number) => {
    if (!confirm("¿Eliminar este lote de pagos?")) return;
    await fetch(`/api/lotes-pagos/${id}`, { method: "DELETE" });
    if (selected?.id === id) setSelected(null);
    fetchLotes();
  };

  // ── Nuevo lote paso 1 → 2 ──────────────────────────────────────────────────
  const cargarCandidatos = async () => {
    if (!fechaPago) return;
    setLoadingCand(true); setFormError("");
    const res = await fetch(`/api/lotes-pagos/candidatos?fecha_pago=${fechaPago}`);
    if (!res.ok) { setFormError("Error al cargar candidatos"); setLoadingCand(false); return; }
    const data = await res.json();
    setCandidatos(data.facturas || []);
    setNotasCredito(data.notasCredito || []);
    // Pre-seleccionar todas las facturas y las NC de los proveedores que tienen facturas
    const provs = new Set((data.facturas || []).map((f: any) => f.proveedor_id));
    setSelItems(new Set((data.facturas || []).map((f: any) => f.id)));
    setNcSel(new Set((data.notasCredito || []).filter((n: any) => provs.has(n.proveedor_id)).map((n: any) => n.id)));
    setPaso(2);
    setLoadingCand(false);
  };

  // Desde el dashboard ("Agregar al lote de pagos"): abre el asistente con las vencidas a hoy
  const [autoCargar, setAutoCargar] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('agregarVencidos') === '1' && puedeArmar) {
      setFechaPago(new Date().toISOString().slice(0, 10));
      setShowForm(true);
      setAutoCargar(true);
    }
  }, [puedeArmar]);
  useEffect(() => {
    if (autoCargar && fechaPago) { setAutoCargar(false); cargarCandidatos(); }
  }, [autoCargar, fechaPago]);

  const toggleSelItem = (id: number) => {
    setSelItems(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const selAll = () => setSelItems(new Set(candidatos.map(c => c.id)));
  const selNone = () => setSelItems(new Set());

  // Una NC solo se aplica si su proveedor tiene al menos una factura seleccionada en el lote
  const provsSel = new Set(candidatos.filter(c => selItems.has(c.id)).map(c => c.proveedor_id));
  const ncAplicadas = notasCredito.filter(n => ncSel.has(n.id) && provsSel.has(n.proveedor_id));
  const toggleNc = (id: number) => setNcSel(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const totalSel = candidatos
    .filter(c => selItems.has(c.id))
    .reduce((s, c) => s + (Number(c.importe_total) || 0), 0)
    + ncAplicadas.reduce((s, n) => s - Math.abs(Number(n.importe_total) || 0), 0);

  const handleCreate = async () => {
    if (!fechaPago) return;
    setSaving(true); setFormError("");
    const items = [
      ...candidatos
      .filter(c => selItems.has(c.id))
      .map(c => ({
        factura_id: c.id,
        importe: c.importe_total,
        proveedor: c.proveedor,
        comprobante: `${c.tipo_comprobante || ""} ${c.punto_venta ? String(c.punto_venta).padStart(4,"0") + "-" : ""}${String(c.numero || "").padStart(8,"0")}`.trim(),
        cbu: c.cbu || "",
        cuit: c.cuit_proveedor || "",
        fecha_factura: c.fecha_emision || "",
        descripcion: c.concepto || "",
      })),
      // NC a favor: van al lote con importe negativo y restan del pago de su proveedor
      ...ncAplicadas.map(n => {
        const f = candidatos.find(c => c.proveedor_id === n.proveedor_id);
        return {
          factura_id: n.id,
          importe: -Math.abs(Number(n.importe_total) || 0),
          proveedor: n.proveedor,
          comprobante: `${n.tipo_comprobante || ""} ${String(n.numero || "").padStart(8, "0")}`.trim(),
          cbu: f?.cbu || "",
          cuit: f?.cuit_proveedor || "",
          fecha_factura: n.fecha_emision || "",
          descripcion: "NC a favor",
        };
      }),
    ];
    const res = await fetch("/api/lotes-pagos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fecha_pago: fechaPago, items }),
    });
    if (res.ok) {
      setShowForm(false); resetForm(); fetchLotes();
    } else {
      const j = await res.json();
      setFormError(j.error || "Error al crear lote");
    }
    setSaving(false);
  };

  const resetForm = () => {
    setPaso(1); setFechaPago(""); setCandidatos([]); setNotasCredito([]); setSelItems(new Set()); setNcSel(new Set()); setFormError("");
  };

  const toggleCheck = (id: number) => {
    setCheckedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const isPrioritario = (l: any) =>
    l.estado !== "ejecutado" && (l.prioritario === 1 || (l.dias_max_vencida != null && Number(l.dias_max_vencida) > 60));

  return (
    <AppLayout>
      {/* Topbar */}
      <div style={{ background: "var(--color-card)", borderBottom: "0.5px solid var(--color-border)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ fontSize: "16px", fontWeight: "600" }}>Lote de Pagos</div>
        {puedeArmar && (
          <button className="btn-primary" onClick={() => { resetForm(); setShowForm(true); }} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Plus size={14} /> Nuevo lote
          </button>
        )}
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "24px 28px" }}>
        {/* Tabs */}
        <div style={{ display: "flex", borderBottom: "0.5px solid var(--c-line)", marginBottom: "20px" }}>
          {TABS.map(t => (
            <button key={t.key} onClick={() => { setTab(t.key); setSelected(null); }} style={{
              background: "none", border: "none", cursor: "pointer", fontFamily: "inherit",
              fontSize: "14px", fontWeight: tab === t.key ? "700" : "500",
              color: tab === t.key ? "var(--color-text)" : "var(--color-text-secondary)",
              padding: "10px 20px",
              borderBottom: tab === t.key ? "2px solid var(--color-text)" : "2px solid transparent",
              marginBottom: "-0.5px",
            }}>
              {t.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div style={{ position: "relative", maxWidth: "480px", marginBottom: "16px" }}>
          <Search size={14} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--c-text-muted)" }} />
          <input placeholder="Buscar por proveedor o monto..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: "36px", width: "100%", fontSize: "13px", border: "0.5px solid var(--c-line)", borderRadius: "8px", padding: "9px 12px 9px 36px" }} />
        </div>

        {/* Tabla */}
        <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflow: "hidden" }}>
          {loading ? (
            <div style={{ padding: "60px", textAlign: "center", color: "var(--color-text-secondary)" }}>Cargando...</div>
          ) : lotesError ? (
            <div role="alert" style={{ padding: "36px", textAlign: "center", color: "var(--color-negative-text)" }}>
              {lotesError}{" "}
              <button type="button" onClick={fetchLotes}>Reintentar</button>
            </div>
          ) : lotes.length === 0 ? (
            <div style={{ padding: "60px", textAlign: "center" }}>
              <Building2 size={40} color="var(--c-line-2)" style={{ margin: "0 auto 12px" }} />
              <div style={{ fontSize: "14px", color: "var(--c-text-muted)" }}>{search ? "Sin resultados" : `No hay lotes ${tab}`}</div>
            </div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "var(--c-surface)", borderBottom: "0.5px solid var(--c-line)" }}>
                  <th style={{ width: "32px", padding: "10px 8px 10px 16px" }} />
                  <th style={{ textAlign: "left", padding: "10px 12px", fontSize: "12px", fontWeight: "600", color: "var(--color-text-secondary)" }}>Lote</th>
                  <th style={{ textAlign: "left", padding: "10px 12px", fontSize: "12px", fontWeight: "600", color: "var(--color-text-secondary)" }}>Fecha pago</th>
                  <th style={{ textAlign: "right", padding: "10px 12px", fontSize: "12px", fontWeight: "600", color: "var(--color-text-secondary)" }}>Total</th>
                  <th style={{ textAlign: "left", padding: "10px 12px", fontSize: "12px", fontWeight: "600", color: "var(--color-text-secondary)" }}>Estado</th>
                  <th style={{ width: "80px" }} />
                </tr>
              </thead>
              <tbody>
                {lotes.map((l: any) => {
                  const prioritario = isPrioritario(l);
                  const est = BADGE_ESTADO[l.estado] || BADGE_ESTADO.borrador;
                  const isOpen = selected?.id === l.id;
                  const cant = Number(l.cant_items) || 0;

                  return [
                    <tr key={l.id} onClick={() => isOpen ? setSelected(null) : openDetail(l.id)} style={{ borderBottom: "0.5px solid var(--c-line)", cursor: "pointer", background: isOpen ? "var(--tint-blue)" : undefined }}>
                      <td style={{ padding: "14px 8px 14px 16px" }} onClick={e => { e.stopPropagation(); toggleCheck(l.id); }}>
                        <input type="checkbox" checked={checkedIds.has(l.id)} onChange={() => {}} style={{ cursor: "pointer" }} />
                      </td>
                      <td style={{ padding: "14px 12px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span style={{ fontSize: "14px", fontWeight: "600", color: "var(--color-text)" }}>{l.nombre}</span>
                          {prioritario && <span style={{ display: "flex", alignItems: "center", gap: "3px", background: "var(--tint-red)", color: "var(--color-negative-text)", fontSize: "10px", fontWeight: "700", padding: "2px 7px", borderRadius: "12px" }}><AlertTriangle size={9} /> Prioritario</span>}
                        </div>
                        <div style={{ fontSize: "12px", color: "var(--c-text-muted)", marginTop: "2px" }}>
                          Creado {formatDate(l.fecha)} · {Number(l.cant_proveedores) || cant} pago{(Number(l.cant_proveedores) || cant) !== 1 ? "s" : ""}{l.estado === "ejecutado" && Number(l.ops_total) > 0 && (l.comprobantes_completos_en ? " · comprobantes completos" : ` · comprobantes ${Number(l.ops_con_comprobante)} de ${Number(l.ops_total)}`)}
                        </div>
                      </td>
                      <td style={{ padding: "14px 12px", fontSize: "13px", color: "var(--c-text-2)" }}>
                        {l.fecha_pago ? formatDate(l.fecha_pago) : "—"}
                      </td>
                      <td style={{ padding: "14px 12px", textAlign: "right", fontSize: "14px", fontWeight: "700" }}>
                        {formatCurrency(l.total || 0)}
                      </td>
                      <td style={{ padding: "14px 12px" }}>
                        <span style={{ background: est.bg, color: est.color, fontSize: "11px", fontWeight: "600", padding: "3px 10px", borderRadius: "12px" }}>{est.label}</span>
                      </td>
                      <td style={{ padding: "14px 12px", textAlign: "right" }}>
                        {isOpen ? <ChevronDown size={14} color="var(--c-text-muted)" /> : <ChevronRight size={14} color="var(--c-text-muted)" />}
                      </td>
                    </tr>,

                    isOpen && (
                      <tr key={`det-${l.id}`}>
                        <td colSpan={6} style={{ padding: 0, background: "var(--tint-blue)", borderBottom: "0.5px solid var(--color-primary-light)" }}>
                          {loadingDetail ? (
                            <div style={{ padding: "24px", textAlign: "center", color: "var(--color-text-secondary)", fontSize: "13px" }}>Cargando...</div>
                          ) : (
                            <div style={{ padding: "16px 24px 20px 56px" }}>
                              {/* Actions */}
                              <div style={{ display: "flex", gap: "8px", marginBottom: "14px", flexWrap: "wrap" }}>
                                {/* Enviar a aprobar: desde borrador (permiso armar_lotes) */}
                                {puedeArmar && selected?.estado === "borrador" && (
                                  <button className="btn-primary" onClick={e => { e.stopPropagation(); cambiarEstado(selected.id, "pendiente"); }} style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12px" }}>
                                    <Send size={13} /> Enviar a aprobar
                                  </button>
                                )}
                                {/* Aprobar: desde pendiente (permiso aprobar_lotes) */}
                                {puedeAprobar && selected?.estado === "pendiente" && (
                                  <button className="btn-primary" onClick={e => { e.stopPropagation(); cambiarEstado(selected.id, "aprobado"); }} style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12px" }}>
                                    <CheckCircle2 size={13} /> Aprobar
                                  </button>
                                )}
                                {/* Ejecutar: desde aprobado (permiso aprobar_lotes) */}
                                {puedeAprobar && selected?.estado === "aprobado" && (
                                  <button className="btn-primary" onClick={e => { e.stopPropagation(); cambiarEstado(selected.id, "ejecutado"); }} style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12px" }}>
                                    <CheckCircle2 size={13} /> Ejecutar (genera OPs)
                                  </button>
                                )}
                                {/* Legajo PDF: siempre disponible */}
                                <a href={`/api/lotes-pagos/${selected.id}/legajo`} download style={{ display: "flex", alignItems: "center", gap: "5px", background: "var(--color-negative-light)", color: "var(--color-negative-text)", border: "0.5px solid var(--c-negative-border)", borderRadius: "7px", padding: "5px 10px", cursor: "pointer", fontSize: "12px", textDecoration: "none", fontWeight: 600 }}>
                                  📄 Legajo PDF
                                </a>
                                {/* Planilla del lote (reemplaza la solapa que armaba n8n en el Google Sheet) */}
                                <a href={`/api/lotes-pagos/${selected.id}/planilla`} download style={{ display: "flex", alignItems: "center", gap: "5px", background: "var(--color-card)", color: "var(--color-text)", border: "0.5px solid var(--color-border-strong)", borderRadius: "7px", padding: "5px 10px", cursor: "pointer", fontSize: "12px", textDecoration: "none", fontWeight: 600 }}>
                                  <FileSpreadsheet size={13} /> Planilla (CSV)
                                </a>
                                {/* Archivo banco: aprobado o ejecutado */}
                                {["aprobado","ejecutado"].includes(selected?.estado) && (
                                  <a href={`/api/lotes-pagos/${selected.id}/archivo-banco`} download style={{ display: "flex", alignItems: "center", gap: "5px", background: "var(--tint-green)", color: "var(--color-positive-text)", border: "0.5px solid var(--c-positive-border)", borderRadius: "7px", padding: "5px 10px", cursor: "pointer", fontSize: "12px", textDecoration: "none", fontWeight: 600 }}>
                                    <FileSpreadsheet size={13} /> Archivo para banco
                                  </a>
                                )}
                                {/* Rechazar: borrador o pendiente (permiso aprobar_lotes) */}
                                {puedeAprobar && ["borrador","pendiente"].includes(selected?.estado) && (
                                  <button onClick={e => { e.stopPropagation(); cambiarEstado(selected.id, "cancelado"); }} style={{ ...btnSec, color: "var(--color-negative-text)" }}>
                                    <XCircle size={13} /> Rechazar
                                  </button>
                                )}
                                {/* Eliminar: borrador o cancelado (solo admin) */}
                                {isAdmin && ["borrador", "cancelado"].includes(selected?.estado) && (
                                  <button onClick={e => { e.stopPropagation(); handleDelete(selected.id); }} style={{ ...btnSec, color: "var(--color-text-secondary)" }}>
                                    <Trash2 size={12} /> Eliminar
                                  </button>
                                )}
                              </div>
                              {/* Info de aprobación */}
                              {selected?.aprobado_por && (
                                <div style={{ fontSize: "11px", color: "var(--color-text-secondary)", marginBottom: "10px" }}>
                                  Aprobado por {selected.aprobado_por} el {selected.aprobado_en ? new Date(selected.aprobado_en).toLocaleDateString("es-AR") : "—"}
                                </div>
                              )}

                              {selected.estado === "ejecutado" && selected.comprobantes && selected.comprobantes.total > 0 && (
                                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "10px", fontSize: "13px" }} onClick={e => e.stopPropagation()}>
                                  <span style={{ fontWeight: 600 }}>Comprobantes de pago: {selected.comprobantes.con} de {selected.comprobantes.total}</span>
                                  {selected.comprobantes.completos
                                    ? <span style={{ background: "var(--color-positive-light)", color: "var(--color-positive-text)", fontWeight: 600, fontSize: "11px", padding: "2px 8px", borderRadius: "10px" }}>Comprobantes completos</span>
                                    : <span style={{ color: "var(--c-text-muted)" }}>faltan {selected.comprobantes.faltan} (se buscan solos a las 00:00)</span>}
                                  {(puedeAprobar || puedeArmar) && !selected.comprobantes.completos && (
                                    <button style={btnSec} disabled={buscandoComp} onClick={() => buscarComprobantes(selected.id)}>{buscandoComp ? "Buscando…" : "Buscar comprobantes ahora"}</button>
                                  )}
                                  {msgComp && <span style={{ color: "var(--c-text-muted)", fontSize: "12px" }}>{msgComp}</span>}
                                </div>
                              )}

                              {/* Items agrupados: una línea por proveedor, con el detalle desplegable */}
                              {(!selected?.items || selected.items.length === 0) ? (
                                <div style={{ color: "var(--c-text-muted)", fontSize: "13px" }}>Este lote no tiene ítems.</div>
                              ) : (() => {
                                const ejecutado = selected.estado === "ejecutado";
                                const previaMap = new Map<string, any>((selected.previa || []).map((p: any) => [String(p.proveedor_id ?? p.nombre), p]));
                                const compMap = new Map<number, any>((selected.comprobantes?.ops || []).map((o: any) => [o.op_id, o]));
                                const conNeto = ejecutado || !!selected.previa;
                                const grupos = new Map<string, any>();
                                for (const it of selected.items) {
                                  const key = String(it.prov_id ?? it.proveedor_nombre ?? it.proveedor ?? "—");
                                  const g = grupos.get(key) || { key, nombre: it.proveedor_nombre || it.proveedor || "—", items: [], facturas: 0, nc: 0, total: 0, op_numero: it.op_numero, op_id: it.op_id_real, op_neto: it.op_neto, op_ret: it.op_retenciones };
                                  const esNc = Number(it.importe) < 0;
                                  if (esNc) g.nc++; else g.facturas++;
                                  g.total += Number(it.importe) || 0;
                                  g.items.push(it);
                                  grupos.set(key, g);
                                }
                                const lista = Array.from(grupos.values());
                                if (selected.previa) for (const g of lista) { const p = previaMap.get(g.key); if (p) { g.op_neto = p.neto; g.op_ret = p.retencion; } }
                                const colAcc = puedeAprobar && selected?.estado === "pendiente";
                                return (
                                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                                  <thead>
                                    <tr style={{ background: "var(--c-surface-2)", borderBottom: "0.5px solid var(--c-line)" }}>
                                      <th style={{ ...thStyle, width: "24px" }} />
                                      <th style={thStyle}>Proveedor</th>
                                      <th style={thStyle}>Comprobantes</th>
                                      <th style={{ ...thStyle, textAlign: "right" }}>{ejecutado ? "Facturas − NC" : "A pagar"}</th>
                                      {conNeto && <th style={{ ...thStyle, textAlign: "right" }}>{ejecutado ? "Salió por banco" : "Neto a pagar (por banco)"}</th>}
                                      <th style={{ ...thStyle, textAlign: "center" }}>Nº OP</th>
                                      {colAcc && <th style={thStyle} />}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {lista.map((g: any, idx: number) => {
                                      const abierto = abiertos.has(selected.id + ":" + g.key);
                                      const toggle = () => setAbiertos(prev => { const n = new Set(prev); const k = selected.id + ":" + g.key; if (n.has(k)) n.delete(k); else n.add(k); return n; });
                                      return [
                                        <tr key={g.key} onClick={e => { e.stopPropagation(); toggle(); }} style={{ borderBottom: "0.5px solid var(--c-line)", background: idx % 2 === 1 ? "var(--c-surface)" : "var(--color-card)", cursor: "pointer" }}>
                                          <td style={{ padding: "7px 6px 7px 10px" }}>{abierto ? <ChevronDown size={13} color="var(--c-text-muted)" /> : <ChevronRight size={13} color="var(--c-text-muted)" />}</td>
                                          <td style={{ padding: "7px 10px", fontWeight: 500 }}>{g.nombre}</td>
                                          <td style={{ padding: "7px 10px", color: "var(--color-text-secondary)", fontSize: "12px" }}>
                                            {g.facturas} factura{g.facturas !== 1 ? "s" : ""}{g.nc > 0 && <span style={{ color: "var(--color-positive-text)", fontWeight: 600 }}> · {g.nc} NC a favor</span>}
                                          </td>
                                          <td style={{ padding: "7px 10px", textAlign: "right", fontWeight: 700 }}>{formatCurrency(g.total)}</td>
                                          {conNeto && (
                                            <td style={{ padding: "7px 10px", textAlign: "right", fontWeight: 700 }}>
                                              {g.op_neto != null ? formatCurrency(g.op_neto) : "—"}
                                              {Number(g.op_ret) > 0 && <div style={{ fontSize: "10px", color: "var(--c-text-muted)", fontWeight: 400 }}>ret. {formatCurrency(g.op_ret)}</div>}
                                            </td>
                                          )}
                                          <td style={{ padding: "7px 10px", textAlign: "center" }} onClick={e => e.stopPropagation()}>
                                            {g.op_numero
                                              ? <a href={`/api/ordenes-pago/${g.op_id}/pdf`} target="_blank" rel="noreferrer" style={{ fontSize: "12px", color: "var(--color-positive-text)", fontWeight: 600 }}>{g.op_numero}</a>
                                              : <span style={{ color: "var(--c-text-muted)" }}>—</span>}
                                            {ejecutado && g.op_id && (compMap.get(Number(g.op_id))?.comprobante
                                              ? <div><a href={`/api/pdf/${String(compMap.get(Number(g.op_id)).comprobante).trim().replace(/^facturas-pdf\//, "").split("/").map(encodeURIComponent).join("/")}`} target="_blank" rel="noreferrer" style={{ fontSize: "11px", color: "var(--color-positive-text)" }}>📎 comprobante</a></div>
                                              : <div style={{ fontSize: "11px", color: "var(--c-text-muted)" }}>falta comprobante</div>)}
                                          </td>
                                          {colAcc && <td />}
                                        </tr>,
                                        ...(abierto ? g.items.map((item: any) => {
                                          const esNc = Number(item.importe) < 0;
                                          return (
                                            <tr key={"i" + item.id} style={{ borderBottom: "0.5px solid var(--c-line)", background: "var(--tint-blue)" }}>
                                              <td />
                                              <td style={{ padding: "5px 10px", fontFamily: "monospace", fontSize: "12px", color: "var(--c-text-2)" }}>
                                                {item.tipo_comprobante ? `${item.tipo_comprobante} ${item.numero}` : item.comprobante || "—"}
                                              </td>
                                              <td style={{ padding: "5px 10px", color: "var(--color-text-secondary)", fontSize: "12px" }}>
                                                {esNc ? <span style={{ background: "var(--color-positive-light)", color: "var(--color-positive-text)", fontWeight: 600, fontSize: "10px", padding: "1px 7px", borderRadius: "8px" }}>NC a favor</span> : (item.descripcion || "—")}
                                              </td>
                                              <td style={{ padding: "5px 10px", textAlign: "right", fontWeight: 600, color: esNc ? "var(--color-positive-text)" : undefined }}>{formatCurrency(item.importe)}</td>
                                              {conNeto && <td />}
                                              <td />
                                              {colAcc && (
                                                <td style={{ padding: "5px 10px", textAlign: "right" }}>
                                                  <button onClick={e => { e.stopPropagation(); quitarItem(selected.id, item.id); }} style={{ ...btnSec, color: "var(--color-negative-text)", fontSize: "11px", padding: "3px 8px" }}>
                                                    <XCircle size={11} /> Sacar
                                                  </button>
                                                </td>
                                              )}
                                            </tr>
                                          );
                                        }) : []),
                                      ];
                                    })}
                                  </tbody>
                                  <tfoot>
                                    <tr style={{ borderTop: "1.5px solid var(--c-line)" }}>
                                      <td colSpan={3} style={{ padding: "8px 10px", fontWeight: 600, fontSize: "13px" }}>Total</td>
                                      <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 700, fontSize: "14px" }}>
                                        {formatCurrency(selected.items.reduce((s: number, i: any) => s + (Number(i.importe) || 0), 0))}
                                      </td>
                                      {conNeto && (
                                        <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 700, fontSize: "14px" }}>
                                          {formatCurrency(lista.reduce((s: number, g: any) => s + (Number(g.op_neto) || 0), 0))}
                                        </td>
                                      )}
                                      <td />
                                      {colAcc && <td />}
                                    </tr>
                                  </tfoot>
                                </table>
                                );
                              })()}
                            </div>
                          )}
                        </td>
                      </tr>
                    ),
                  ];
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Selection bar */}
      {checkedIds.size > 0 && (
        <div style={{ position: "fixed", bottom: "24px", left: "50%", transform: "translateX(-50%)", background: "var(--c-toast)", borderRadius: "12px", padding: "12px 20px", display: "flex", alignItems: "center", gap: "16px", boxShadow: "0 8px 30px var(--color-border-strong)", zIndex: 100 }}>
          <span style={{ color: "white", fontSize: "13px", fontWeight: "600" }}>{checkedIds.size} seleccionado{checkedIds.size !== 1 ? "s" : ""}</span>
          <button onClick={() => setCheckedIds(new Set())} style={{ background: "rgba(255,255,255,0.1)", border: "none", borderRadius: "7px", padding: "6px 12px", color: "white", fontSize: "12px", cursor: "pointer", fontFamily: "inherit" }}>Deseleccionar</button>
        </div>
      )}

      {/* ── Modal nuevo lote ────────────────────────────────────────────────── */}
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 200, display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: "60px" }}>
          <div style={{ background: "var(--color-card)", borderRadius: "14px", width: paso === 1 ? "380px" : "740px", maxHeight: "80vh", display: "flex", flexDirection: "column", boxShadow: "0 24px 60px var(--color-border-strong)" }}>
            {/* Modal header */}
            <div style={{ padding: "20px 24px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "0.5px solid var(--c-line)" }}>
              <div>
                <div style={{ fontSize: "15px", fontWeight: "700" }}>Nuevo lote de pagos</div>
                <div style={{ fontSize: "12px", color: "var(--c-text-muted)", marginTop: "2px" }}>
                  {paso === 1 ? "Paso 1 de 2: Fecha de pago" : `Paso 2 de 2: ${candidatos.length} facturas encontradas`}
                </div>
              </div>
              <button onClick={() => { setShowForm(false); resetForm(); }} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-secondary)" }}><X size={18} /></button>
            </div>

            {/* Modal body */}
            <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px" }}>
              {paso === 1 ? (
                <div>
                  <div style={{ marginBottom: "16px" }}>
                    <label style={lblStyle}>Fecha de pago</label>
                    <input type="date" value={fechaPago} onChange={e => setFechaPago(e.target.value)} style={{ width: "100%" }} />
                  </div>
                  <p style={{ fontSize: "12px", color: "var(--color-text-secondary)", margin: "0 0 16px" }}>
                    Se cargarán todas las facturas con vencimiento hasta esa fecha que aún no fueron pagadas.
                  </p>
                  {formError && <div style={errStyle}>{formError}</div>}
                </div>
              ) : (
                <div>
                  {/* Acciones selección */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                    <div style={{ fontSize: "13px", color: "var(--c-text-2)" }}>
                      <strong>{selItems.size}</strong> de {candidatos.length} seleccionadas
                    </div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button onClick={selAll} style={btnLinkStyle}>Seleccionar todo</button>
                      <button onClick={selNone} style={btnLinkStyle}>Ninguna</button>
                    </div>
                  </div>

                  {candidatos.length === 0 ? (
                    <div style={{ padding: "32px", textAlign: "center", color: "var(--c-text-muted)", fontSize: "13px" }}>
                      No hay facturas pendientes con vencimiento hasta el {formatDate(fechaPago)}.
                    </div>
                  ) : (
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
                      <thead>
                        <tr style={{ background: "var(--c-surface-2)" }}>
                          <th style={{ width: "32px", padding: "6px 8px" }}></th>
                          <th style={{ ...thStyle, fontSize: "11px" }}>Proveedor</th>
                          <th style={{ ...thStyle, fontSize: "11px" }}>Comprobante</th>
                          <th style={{ ...thStyle, fontSize: "11px" }}>Vto</th>
                          <th style={{ ...thStyle, textAlign: "right", fontSize: "11px" }}>Importe</th>
                          <th style={{ ...thStyle, fontSize: "11px" }}>Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {candidatos.map((c, idx) => (
                          <tr key={c.id} style={{ borderBottom: "0.5px solid var(--c-line)", background: idx % 2 === 1 ? "var(--c-surface)" : "var(--color-card)" }} onClick={() => toggleSelItem(c.id)}>
                            <td style={{ padding: "6px 8px" }}>
                              <input type="checkbox" checked={selItems.has(c.id)} onChange={() => {}} style={{ cursor: "pointer" }} />
                            </td>
                            <td style={{ padding: "5px 8px", fontWeight: 500, maxWidth: "160px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {c.proveedor}
                            </td>
                            <td style={{ padding: "5px 8px", fontFamily: "monospace", fontSize: "11px" }}>
                              {c.tipo_comprobante} {c.numero ? String(c.numero).padStart(8,"0") : ""}
                            </td>
                            <td style={{ padding: "5px 8px", whiteSpace: "nowrap" }}>
                              <span style={{ color: c.vencida ? "var(--color-negative-text)" : "var(--c-text-2)" }}>
                                {formatDate(c.fecha_vencimiento)}
                                {c.vencida ? " ⚠" : ""}
                              </span>
                            </td>
                            <td style={{ padding: "5px 8px", textAlign: "right", fontWeight: 600 }}>
                              {formatCurrency(c.importe_total)}
                            </td>
                            <td style={{ padding: "5px 8px" }}>
                              {c.vencida
                                ? <span style={{ fontSize: "10px", fontWeight: 600, color: "var(--color-negative-text)", background: "var(--color-negative-light)", padding: "2px 6px", borderRadius: "8px" }}>Vencida</span>
                                : <span style={{ fontSize: "10px", fontWeight: 600, color: "var(--color-warning-text)", background: "var(--color-warning-light)", padding: "2px 6px", borderRadius: "8px" }}>Por vencer</span>
                              }
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  {/* Notas de crédito a favor */}
                  {notasCredito.length > 0 && (
                    <div style={{ marginTop: "14px", background: "var(--tint-green)", border: "1px solid var(--c-positive-border)", borderRadius: "8px", padding: "10px 14px" }}>
                      <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--color-positive-text)", marginBottom: "6px" }}>
                        {notasCredito.length} Nota{notasCredito.length !== 1 ? "s" : ""} de crédito a favor (no se pagan: restan del pago del proveedor)
                      </div>
                      {notasCredito.map((nc: any) => {
                        const aplica = provsSel.has(nc.proveedor_id);
                        const marcada = ncSel.has(nc.id) && aplica;
                        return (
                          <label key={nc.id} style={{ fontSize: "12px", color: aplica ? "var(--c-text-2)" : "var(--c-text-muted)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", padding: "2px 0", cursor: aplica ? "pointer" : "default" }}>
                            <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <input type="checkbox" checked={marcada} disabled={!aplica} onChange={() => toggleNc(nc.id)} />
                              {nc.proveedor} — {nc.tipo_comprobante} {nc.numero}
                              {!aplica && <em style={{ fontSize: "11px" }}> (sin facturas de este proveedor en el lote: queda a favor)</em>}
                            </span>
                            <span style={{ color: marcada ? "var(--color-positive-text)" : "var(--c-text-muted)", fontWeight: 600, whiteSpace: "nowrap" }}>− {formatCurrency(Math.abs(Number(nc.importe_total) || 0))}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {formError && <div style={{ ...errStyle, marginTop: "12px" }}>{formError}</div>}
                </div>
              )}
            </div>

            {/* Modal footer */}
            <div style={{ padding: "16px 24px", borderTop: "0.5px solid var(--c-line)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              {paso === 2 ? (
                <>
                  <div style={{ fontSize: "14px", fontWeight: "700" }}>
                    Total seleccionado: <span style={{ color: "var(--color-primary-text)" }}>{formatCurrency(totalSel)}</span>
                  </div>
                  <div style={{ display: "flex", gap: "10px" }}>
                    <button onClick={() => setPaso(1)} style={btnCancelStyle}>← Volver</button>
                    <button onClick={handleCreate} disabled={saving || selItems.size === 0} style={btnPrimaryStyle}>
                      {saving ? <><Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> Creando...</> : `Crear lote (${selItems.size} factura${selItems.size !== 1 ? "s" : ""}${ncAplicadas.length ? ` y ${ncAplicadas.length} NC` : ""})`}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div />
                  <div style={{ display: "flex", gap: "10px" }}>
                    <button onClick={() => { setShowForm(false); resetForm(); }} style={btnCancelStyle}>Cancelar</button>
                    <button onClick={cargarCandidatos} disabled={!fechaPago || loadingCand} style={btnPrimaryStyle}>
                      {loadingCand ? <><Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> Cargando...</> : "Ver facturas pendientes →"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

const thStyle: React.CSSProperties = { textAlign: "left", padding: "7px 10px", fontWeight: 600, color: "var(--color-text-secondary)", fontSize: "12px" };
const btnSec: React.CSSProperties = { display: "flex", alignItems: "center", gap: "5px", background: "none", border: "0.5px solid var(--c-line)", borderRadius: "7px", padding: "5px 10px", cursor: "pointer", fontSize: "12px", fontFamily: "inherit" };
const lblStyle: React.CSSProperties = { display: "block", fontSize: "12px", fontWeight: 600, color: "var(--c-text-2)", marginBottom: "5px" };
const errStyle: React.CSSProperties = { background: "var(--color-negative-light)", color: "var(--color-negative-text)", padding: "10px 14px", borderRadius: "8px", fontSize: "13px" };
const btnLinkStyle: React.CSSProperties = { background: "none", border: "none", cursor: "pointer", fontSize: "12px", color: "var(--color-primary-text)", fontFamily: "inherit", textDecoration: "underline", padding: "0" };
const btnCancelStyle: React.CSSProperties = { background: "var(--color-card)", color: "var(--c-text-2)", border: "0.5px solid var(--color-border-strong)", borderRadius: "8px", padding: "8px 16px", fontSize: "13px", fontWeight: 500, cursor: "pointer", fontFamily: "inherit" };
const btnPrimaryStyle: React.CSSProperties = { display: "flex", alignItems: "center", gap: "6px", background: "var(--color-primary)", color: "white", border: "none", borderRadius: "8px", padding: "8px 16px", fontSize: "13px", fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };
