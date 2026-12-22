"use client";

import { AppLayout } from "@/components/AppLayout";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Plus, X, Check, Loader2, CreditCard, AlertTriangle, Link2, Edit2 } from "lucide-react";

const CATEGORIAS = ["Viáticos", "Combustible", "Tecnología", "Materiales", "Servicios", "Honorarios", "Otros"];

function fmtMoneda(n: number) {
  return "$ " + (Number(n) || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function TarjetasPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const isAdmin = (session?.user as any)?.role === "admin";
  const mesHoy = new Date().toISOString().slice(0, 7);

  const [tarjetas, setTarjetas] = useState<any[]>([]);
  const [gastos, setGastos] = useState<any[]>([]);
  const [selTarjeta, setSelTarjeta] = useState<any>(null);
  const [mes, setMes] = useState(mesHoy);
  const [loading, setLoading] = useState(true);
  const [loadingGastos, setLoadingGastos] = useState(false);

  // Modales
  const [modalTarjeta, setModalTarjeta] = useState(false);
  const [modalGasto, setModalGasto] = useState(false);
  const [editTarjetaId, setEditTarjetaId] = useState<number | null>(null);
  const [editGastoId, setEditGastoId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Form tarjeta
  const [ftTitular, setFtTitular] = useState("");
  const [ftNumero, setFtNumero] = useState("");
  const [ftBanco, setFtBanco] = useState("");
  const [ftLimite, setFtLimite] = useState("");
  const [ftNotas, setFtNotas] = useState("");

  // Form gasto
  const [fgFecha, setFgFecha] = useState(new Date().toISOString().slice(0, 10));
  const [fgDesc, setFgDesc] = useState("");
  const [fgImporte, setFgImporte] = useState("");
  const [fgCat, setFgCat] = useState("Otros");
  const [fgSinComp, setFgSinComp] = useState(false);
  const [fgCompPath, setFgCompPath] = useState("");

  // Facturas disponibles para match
  const [facturas, setFacturas] = useState<any[]>([]);
  const [fgFacturaId, setFgFacturaId] = useState("");
  const [fgProvId, setFgProvId] = useState("");

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
  }, [status, router]);

  const fetchTarjetas = async () => {
    setLoading(true);
    const r = await fetch("/api/tarjetas");
    if (r.ok) setTarjetas(await r.json());
    setLoading(false);
  };

  const fetchGastos = async (tarjetaId: number, mesStr: string) => {
    setLoadingGastos(true);
    const r = await fetch(`/api/tarjetas/gastos?tarjeta_id=${tarjetaId}&mes=${mesStr}`);
    if (r.ok) setGastos(await r.json());
    setLoadingGastos(false);
  };

  useEffect(() => { if (status === "authenticated") fetchTarjetas(); }, [status]);

  useEffect(() => {
    if (selTarjeta) fetchGastos(selTarjeta.id, mes);
  }, [selTarjeta, mes]);

  // Cargar facturas para el mes al abrir modal de gasto
  useEffect(() => {
    if (modalGasto) {
      fetch("/api/facturas-recibidas?estado=pendiente_pago&pageSize=200")
        .then(r => r.json())
        .then(d => setFacturas(d.facturas || d || []))
        .catch(() => setFacturas([]));
    }
  }, [modalGasto]);

  const handleCrearTarjeta = async () => {
    if (!ftTitular) { setError("Titular es obligatorio"); return; }
    setSaving(true); setError("");
    const res = await fetch(editTarjetaId ? `/api/tarjetas/${editTarjetaId}` : "/api/tarjetas", {
      method: editTarjetaId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titular: ftTitular, numero_ultimos4: ftNumero, banco_emisor: ftBanco, limite_mensual: Number(ftLimite) || 0, notas: ftNotas, activa: 1 }),
    });
    if (res.ok) {
      setModalTarjeta(false); setFtTitular(""); setFtNumero(""); setFtBanco(""); setFtLimite(""); setFtNotas("");
      await fetchTarjetas();
      if (editTarjetaId && selTarjeta?.id === editTarjetaId) {
        setSelTarjeta({ ...selTarjeta, titular: ftTitular, numero_ultimos4: ftNumero, banco_emisor: ftBanco, limite_mensual: Number(ftLimite) || 0, notas: ftNotas });
      }
      setEditTarjetaId(null);
    }
    else { const d = await res.json(); setError(d.error || "Error"); }
    setSaving(false);
  };

  const abrirNuevaTarjeta = () => {
    setEditTarjetaId(null); setFtTitular(""); setFtNumero(""); setFtBanco(""); setFtLimite(""); setFtNotas("");
    setModalTarjeta(true); setError("");
  };

  const abrirEditarTarjeta = (t: any) => {
    setEditTarjetaId(t.id); setFtTitular(t.titular || ""); setFtNumero(t.numero_ultimos4 || ""); setFtBanco(t.banco_emisor || "");
    setFtLimite(t.limite_mensual ? String(t.limite_mensual) : ""); setFtNotas(t.notas || "");
    setModalTarjeta(true); setError("");
  };

  const handleDesactivarTarjeta = async (t: any) => {
    if (!confirm(`¿Desactivar la tarjeta de ${t.titular}? Deja de aparecer en la lista; sus gastos se conservan.`)) return;
    await fetch(`/api/tarjetas/${t.id}`, { method: "DELETE" });
    setSelTarjeta(null); setGastos([]);
    fetchTarjetas();
  };

  const abrirNuevoGasto = () => {
    setEditGastoId(null); setFgFecha(new Date().toISOString().slice(0, 10)); setFgDesc(""); setFgImporte(""); setFgCat("Otros");
    setFgSinComp(false); setFgCompPath(""); setFgFacturaId(""); setFgProvId("");
    setModalGasto(true); setError("");
  };

  const abrirEditarGasto = (g: any) => {
    setEditGastoId(g.id); setFgFecha(g.fecha); setFgDesc(g.descripcion || ""); setFgImporte(String(g.importe ?? ""));
    setFgCat(g.categoria || "Otros"); setFgSinComp(!!g.sin_comprobante); setFgCompPath(g.comprobante_path || "");
    setFgFacturaId(g.factura_id ? String(g.factura_id) : ""); setFgProvId(g.proveedor_id ? String(g.proveedor_id) : "");
    setModalGasto(true); setError("");
  };

  const handleCrearGasto = async () => {
    if (!fgFecha || !fgDesc || !fgImporte) { setError("Fecha, descripción e importe son obligatorios"); return; }
    setSaving(true); setError("");
    const res = await fetch(editGastoId ? `/api/tarjetas/gastos/${editGastoId}` : "/api/tarjetas/gastos", {
      method: editGastoId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tarjeta_id: selTarjeta.id, fecha: fgFecha, descripcion: fgDesc,
        importe: Number(fgImporte.replace(",", ".")),
        categoria: fgCat, comprobante_path: fgCompPath,
        sin_comprobante: fgSinComp,
        factura_id: fgFacturaId ? Number(fgFacturaId) : null,
        proveedor_id: fgProvId ? Number(fgProvId) : null,
      }),
    });
    if (res.ok) {
      setModalGasto(false); setEditGastoId(null);
      setFgFecha(new Date().toISOString().slice(0, 10)); setFgDesc(""); setFgImporte(""); setFgCat("Otros");
      setFgSinComp(false); setFgCompPath(""); setFgFacturaId(""); setFgProvId("");
      fetchGastos(selTarjeta.id, mes);
      fetchTarjetas();
    } else { const d = await res.json(); setError(d.error || "Error"); }
    setSaving(false);
  };

  const handleDeleteGasto = async (id: number) => {
    if (!confirm("¿Eliminar este gasto?")) return;
    await fetch(`/api/tarjetas/gastos/${id}`, { method: "DELETE" });
    fetchGastos(selTarjeta.id, mes);
    fetchTarjetas();
  };

  const totalGastos = gastos.reduce((s, g) => s + Number(g.importe || 0), 0);
  const limite = selTarjeta?.limite_mensual || 0;
  const pct = limite > 0 ? Math.min(100, (totalGastos / limite) * 100) : 0;
  const sinComp = gastos.filter(g => g.sin_comprobante).length;

  return (
    <AppLayout>
    <div style={{ padding: "28px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: "700", margin: 0 }}>Tarjetas corporativas</h1>
          <p style={{ fontSize: "13px", color: "var(--color-text-secondary)", marginTop: "4px" }}>
            Consumos mensuales por persona · carga manual · match con facturas de proveedores
          </p>
        </div>
        {isAdmin && (
          <button onClick={abrirNuevaTarjeta} style={primaryBtnSt}>
            <Plus size={15} /> Nueva tarjeta
          </button>
        )}
      </div>

      <div style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}>
        {/* Panel izquierdo — lista de tarjetas */}
        <div style={{ width: "260px", flexShrink: 0 }}>
          {loading ? (
            <div style={{ padding: "24px", textAlign: "center", color: "var(--c-text-muted)" }}>Cargando…</div>
          ) : tarjetas.length === 0 ? (
            <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", padding: "32px", textAlign: "center" }}>
              <CreditCard size={36} color="var(--c-line-2)" style={{ margin: "0 auto 10px" }} />
              <div style={{ fontSize: "13px", color: "var(--c-text-muted)" }}>No hay tarjetas registradas</div>
            </div>
          ) : tarjetas.map(t => {
            const gMes = Number(t.gasto_mes_actual || 0);
            const lim = Number(t.limite_mensual || 0);
            const pctT = lim > 0 ? Math.min(100, (gMes / lim) * 100) : 0;
            const isSelected = selTarjeta?.id === t.id;
            return (
              <div
                key={t.id}
                onClick={() => setSelTarjeta(t)}
                style={{
                  background: isSelected ? "var(--color-primary-light)" : "var(--color-card)",
                  borderRadius: "10px",
                  border: `1px solid ${isSelected ? "var(--color-primary)" : "var(--color-border)"}`,
                  padding: "14px",
                  marginBottom: "8px",
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                  <CreditCard size={14} color="var(--color-primary-text)" />
                  <span style={{ fontWeight: "700", fontSize: "13px" }}>{t.titular}</span>
                </div>
                {t.banco_emisor && <div style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>{t.banco_emisor}{t.numero_ultimos4 ? ` ····${t.numero_ultimos4}` : ""}</div>}
                {lim > 0 && (
                  <div style={{ marginTop: "8px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", color: "var(--color-text-secondary)", marginBottom: "3px" }}>
                      <span>{fmtMoneda(gMes)}</span>
                      <span>límite {fmtMoneda(lim)}</span>
                    </div>
                    <div style={{ background: "var(--c-surface-2)", borderRadius: "4px", height: "5px" }}>
                      <div style={{ background: pctT > 90 ? "var(--color-negative)" : pctT > 70 ? "var(--chart-warning)" : "var(--color-positive)", borderRadius: "4px", height: "5px", width: `${pctT}%` }} />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Panel derecho — gastos del mes */}
        <div style={{ flex: 1 }}>
          {!selTarjeta ? (
            <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", padding: "60px", textAlign: "center", color: "var(--c-text-muted)", fontSize: "13px" }}>
              Seleccioná una tarjeta para ver sus consumos
            </div>
          ) : (
            <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflow: "hidden" }}>
              {/* Header del panel */}
              <div style={{ padding: "16px 20px", borderBottom: "0.5px solid var(--color-border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: "15px", fontWeight: "700" }}>{selTarjeta.titular}</div>
                  <div style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>
                    {selTarjeta.banco_emisor && `${selTarjeta.banco_emisor} · `}
                    {selTarjeta.numero_ultimos4 && `····${selTarjeta.numero_ultimos4} · `}
                    {limite > 0 ? `Límite ${fmtMoneda(limite)}/mes` : "Sin límite configurado"}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                  <input type="month" value={mes} onChange={e => setMes(e.target.value)} style={{ fontSize: "13px", padding: "5px 8px", borderRadius: "6px", border: "0.5px solid var(--color-border-strong)" }} />
                  <button onClick={abrirNuevoGasto} style={primaryBtnSt}>
                    <Plus size={14} /> Cargar gasto
                  </button>
                  {isAdmin && (
                    <>
                      <button onClick={() => abrirEditarTarjeta(selTarjeta)} style={{ ...iconBtnSt, width: "auto", padding: "6px 10px", fontSize: "12px", display: "flex", alignItems: "center", gap: "4px" }}><Edit2 size={12} /> Editar tarjeta</button>
                      <button onClick={() => handleDesactivarTarjeta(selTarjeta)} style={{ ...iconBtnSt, width: "auto", padding: "6px 10px", fontSize: "12px", color: "var(--color-negative-text)" }}>Desactivar</button>
                    </>
                  )}
                </div>
              </div>

              {/* Resumen del mes */}
              {!loadingGastos && gastos.length > 0 && (
                <div style={{ padding: "12px 20px", borderBottom: "0.5px solid var(--color-border)", display: "flex", gap: "24px" }}>
                  <div>
                    <div style={{ fontSize: "10px", color: "var(--color-text-secondary)", fontWeight: "600" }}>TOTAL MES</div>
                    <div style={{ fontSize: "15px", fontWeight: "700", color: "var(--color-primary-text)" }}>{fmtMoneda(totalGastos)}</div>
                  </div>
                  {limite > 0 && (
                    <div>
                      <div style={{ fontSize: "10px", color: "var(--color-text-secondary)", fontWeight: "600" }}>USO LÍMITE</div>
                      <div style={{ fontSize: "15px", fontWeight: "700", color: pct > 90 ? "var(--color-negative-text)" : pct > 70 ? "var(--color-warning-text)" : "var(--color-positive-text)" }}>{pct.toFixed(0)}%</div>
                    </div>
                  )}
                  {sinComp > 0 && (
                    <div style={{ display: "flex", alignItems: "center", gap: "5px", background: "var(--color-warning-light)", borderRadius: "8px", padding: "6px 12px" }}>
                      <AlertTriangle size={13} color="var(--color-warning-text)" />
                      <span style={{ fontSize: "12px", color: "var(--color-warning-text)", fontWeight: "600" }}>{sinComp} sin comprobante</span>
                    </div>
                  )}
                </div>
              )}

              {/* Tabla de gastos */}
              {loadingGastos ? (
                <div style={{ padding: "32px", textAlign: "center", color: "var(--c-text-muted)" }}>Cargando…</div>
              ) : gastos.length === 0 ? (
                <div style={{ padding: "48px", textAlign: "center", color: "var(--c-text-muted)", fontSize: "13px" }}>
                  Sin gastos en {mes}
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Descripción</th>
                      <th>Categoría</th>
                      <th>Comprobante</th>
                      <th>Match factura</th>
                      <th style={{ textAlign: "right" }}>Importe</th>
                      {isAdmin && <th></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {gastos.map((g: any) => (
                      <tr key={g.id}>
                        <td style={{ fontSize: "12px", whiteSpace: "nowrap" }}>{g.fecha?.slice(8,10)}/{g.fecha?.slice(5,7)}/{g.fecha?.slice(0,4)}</td>
                        <td>{g.descripcion}</td>
                        <td><span style={{ fontSize: "11px", background: "var(--c-surface-2)", borderRadius: "8px", padding: "1px 7px" }}>{g.categoria || "—"}</span></td>
                        <td>
                          {g.sin_comprobante ? (
                            <span style={{ fontSize: "11px", background: "var(--color-warning-light)", color: "var(--color-warning-text)", borderRadius: "8px", padding: "1px 7px", fontWeight: "600" }}>Sin comprobante</span>
                          ) : g.comprobante_path ? (
                            <span style={{ fontSize: "11px", color: "var(--color-positive-text)" }}>✓ Adjunto</span>
                          ) : (
                            <span style={{ fontSize: "11px", color: "var(--c-text-muted)" }}>—</span>
                          )}
                        </td>
                        <td>
                          {g.factura_id ? (
                            <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                              <Link2 size={11} color="var(--color-primary-text)" />
                              <span style={{ fontSize: "11px", color: "var(--color-primary-text)" }}>{g.factura_tipo || ""} {g.factura_numero || ""}</span>
                            </div>
                          ) : g.proveedor_nombre ? (
                            <span style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>{g.proveedor_nombre}</span>
                          ) : (
                            <span style={{ fontSize: "11px", color: "var(--c-text-muted)" }}>Sin match</span>
                          )}
                        </td>
                        <td style={{ textAlign: "right", fontFamily: "monospace", fontWeight: "600" }}>{fmtMoneda(Number(g.importe))}</td>
                        {isAdmin && (
                          <td style={{ whiteSpace: "nowrap" }}>
                            <button onClick={() => abrirEditarGasto(g)} title="Editar gasto" style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-primary-text)", padding: "2px 4px" }}>
                              <Edit2 size={12} />
                            </button>
                            <button onClick={() => handleDeleteGasto(g.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--c-text-muted)", padding: "2px 4px" }}>
                              <X size={12} />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal nueva tarjeta */}
      {modalTarjeta && (
        <div style={{ position: "fixed", inset: 0, zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div onClick={() => setModalTarjeta(false)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
          <div style={{ position: "relative", background: "var(--color-card)", borderRadius: "14px", padding: "28px", width: "420px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <div style={{ fontSize: "16px", fontWeight: "700" }}>{editTarjetaId ? "Editar tarjeta corporativa" : "Nueva tarjeta corporativa"}</div>
              <button onClick={() => setModalTarjeta(false)} style={iconBtnSt}><X size={18} /></button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div>
                <label style={labelSt}>Titular *</label>
                <input value={ftTitular} onChange={e => setFtTitular(e.target.value)} placeholder="Nombre y apellido" autoFocus />
              </div>
              <div style={{ display: "flex", gap: "10px" }}>
                <div style={{ flex: 1 }}>
                  <label style={labelSt}>Banco emisor</label>
                  <input value={ftBanco} onChange={e => setFtBanco(e.target.value)} placeholder="ej: BBVA" />
                </div>
                <div style={{ width: "120px" }}>
                  <label style={labelSt}>Últimos 4 dígitos</label>
                  <input value={ftNumero} onChange={e => setFtNumero(e.target.value.slice(0, 4))} placeholder="1234" maxLength={4} />
                </div>
              </div>
              <div>
                <label style={labelSt}>Límite mensual ($)</label>
                <input type="number" value={ftLimite} onChange={e => setFtLimite(e.target.value)} placeholder="0" />
              </div>
              <div>
                <label style={labelSt}>Notas</label>
                <input value={ftNotas} onChange={e => setFtNotas(e.target.value)} placeholder="Uso, restricciones, etc." />
              </div>
            </div>
            {error && <div style={{ background: "var(--color-negative-light)", borderRadius: "8px", padding: "8px 12px", fontSize: "12px", color: "var(--color-negative-text)", marginTop: "12px" }}>{error}</div>}
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "20px" }}>
              <button onClick={() => setModalTarjeta(false)} style={cancelBtnSt}>Cancelar</button>
              <button onClick={handleCrearTarjeta} disabled={saving} style={primaryBtnSt}>
                {saving ? <Loader2 size={14} /> : <Check size={14} />} {editTarjetaId ? "Guardar cambios" : "Crear tarjeta"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal cargar gasto */}
      {modalGasto && selTarjeta && (
        <div style={{ position: "fixed", inset: 0, zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div onClick={() => setModalGasto(false)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
          <div style={{ position: "relative", background: "var(--color-card)", borderRadius: "14px", padding: "28px", width: "480px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <div style={{ fontSize: "16px", fontWeight: "700" }}>{editGastoId ? "Editar gasto" : "Cargar gasto"} — {selTarjeta.titular}</div>
              <button onClick={() => setModalGasto(false)} style={iconBtnSt}><X size={18} /></button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "flex", gap: "10px" }}>
                <div style={{ flex: 1 }}>
                  <label style={labelSt}>Fecha *</label>
                  <input type="date" value={fgFecha} onChange={e => setFgFecha(e.target.value)} autoFocus />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={labelSt}>Categoría</label>
                  <select value={fgCat} onChange={e => setFgCat(e.target.value)}>
                    {CATEGORIAS.map(c => <option key={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label style={labelSt}>Descripción *</label>
                <input value={fgDesc} onChange={e => setFgDesc(e.target.value)} placeholder="ej: Almuerzo con cliente, Pasaje tren" />
              </div>
              <div>
                <label style={labelSt}>Importe *</label>
                <input type="number" step="0.01" value={fgImporte} onChange={e => setFgImporte(e.target.value)} placeholder="0.00" />
              </div>
              <div>
                <label style={labelSt}>Match con factura de proveedor (opcional)</label>
                <select value={fgFacturaId} onChange={e => { setFgFacturaId(e.target.value); setFgProvId(""); }}>
                  <option value="">— Sin match —</option>
                  {facturas.slice(0, 100).map((f: any) => (
                    <option key={f.id} value={f.id}>
                      {f.tipo_comprobante} {f.numero} · {f.proveedor_nombre || f.razon_social || "—"} · {fmtMoneda(Number(f.importe_total))}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "13px" }}>
                  <input type="checkbox" checked={fgSinComp} onChange={e => setFgSinComp(e.target.checked)} />
                  <span style={{ color: fgSinComp ? "var(--color-negative-text)" : "var(--c-text-2)", fontWeight: fgSinComp ? "600" : "400" }}>
                    Sin comprobante (marcar cuando no hay factura ni ticket)
                  </span>
                </label>
              </div>
              {!fgSinComp && (
                <div>
                  <label style={labelSt}>Nombre del comprobante adjunto (opcional)</label>
                  <input value={fgCompPath} onChange={e => setFgCompPath(e.target.value)} placeholder="ej: ticket-taxi-20dic.pdf (el archivo se adjunta por separado)" />
                </div>
              )}
            </div>
            {error && <div style={{ background: "var(--color-negative-light)", borderRadius: "8px", padding: "8px 12px", fontSize: "12px", color: "var(--color-negative-text)", marginTop: "12px" }}>{error}</div>}
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "20px" }}>
              <button onClick={() => setModalGasto(false)} style={cancelBtnSt}>Cancelar</button>
              <button onClick={handleCrearGasto} disabled={saving} style={primaryBtnSt}>
                {saving ? <Loader2 size={14} /> : <Check size={14} />} Guardar gasto
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </AppLayout>
  );
}

const labelSt: React.CSSProperties = { display: "block", fontSize: "12px", fontWeight: "500", color: "var(--c-text-2)", marginBottom: "5px" };
const iconBtnSt: React.CSSProperties = { background: "var(--c-surface)", border: "0.5px solid var(--color-border-strong)", borderRadius: "6px", width: "26px", height: "26px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--color-text-secondary)" };
const primaryBtnSt: React.CSSProperties = { display: "flex", alignItems: "center", gap: "7px", background: "var(--color-primary)", color: "white", border: "none", borderRadius: "8px", padding: "9px 18px", fontSize: "14px", fontWeight: "600", cursor: "pointer", fontFamily: "inherit" };
const cancelBtnSt: React.CSSProperties = { background: "var(--color-card)", color: "var(--c-text-2)", border: "0.5px solid var(--color-border-strong)", borderRadius: "8px", padding: "9px 20px", fontSize: "14px", fontWeight: "500", cursor: "pointer", fontFamily: "inherit" };
