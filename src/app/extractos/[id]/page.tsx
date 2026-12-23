"use client";

import { useEffect, useState, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useParams } from "next/navigation";
import { ArrowLeft, Zap, CheckCircle2, XCircle, RefreshCw, Loader2, Tag, Link2 } from "lucide-react";
import { VerAsiento } from "@/components/VerAsiento";
import { formatCurrency, formatDate } from "@/lib/utils";
import Link from "next/link";
import { PropuestasExtracto } from "@/components/PropuestasExtracto";

const TIPO_REF_LABEL: Record<string, string> = {
  orden_pago: "Orden de pago",
  recibo_cobro: "Recibo de cobro",
  factura_emitida: "Factura emitida",
  transferencia_devuelta: "Transferencia devuelta",
  manual: "Manual",
};
const LINK_REF: Record<string, (l: any) => string> = {
  orden_pago: l => `/ordenes-pago?abrir=${l.referencia_id}`,
  recibo_cobro: l => `/recibos?buscar=${encodeURIComponent(l.ref_numero || "")}`,
  factura_emitida: l => `/facturas-emitidas?buscar=${encodeURIComponent(String(l.ref_numero || "").split("-").pop() || "")}`,
};

export default function ExtractoDetallePage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const role = (session?.user as any)?.role;

  const [extracto, setExtracto]   = useState<any | null>(null);
  const [cuentas, setCuentas]     = useState<any[]>([]);
  const [loading, setLoading]     = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [filtro, setFiltro]       = useState<"todos"|"pendiente"|"conciliado">("todos");
  const [filtroMes, setFiltroMes] = useState<string>("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editCategoria, setEditCategoria]   = useState("");
  const [editCuentaId, setEditCuentaId]     = useState("");
  const [editObservaciones, setEditObs]     = useState("");

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
    if (status === "authenticated" && role === "proveedor") router.push("/portal-proveedor");
  }, [status, role, router]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [e, c] = await Promise.all([
      fetch(`/api/extractos/${id}`).then(r => r.ok ? r.json() : null),
      fetch("/api/plan-cuentas").then(r => r.ok ? r.json() : []),
    ]);
    setExtracto(e);
    setCuentas(c.filter((c: any) => c.imputable && c.activo));
    setLoading(false);
  }, [id]);

  useEffect(() => { if (status === "authenticated") fetchData(); }, [status, fetchData]);

  const handleAutoConcilar = async () => {
    setProcesando(true);
    const res = await fetch(`/api/extractos/${id}/autoconcilar`, { method: "POST" });
    if (res.ok) {
      const d = await res.json();
      alert(`Auto-conciliadas: ${d.conciliadas} de ${d.total} líneas`);
      fetchData();
    }
    setProcesando(false);
  };

  const handleAplicarReglas = async () => {
    setProcesando(true);
    const res = await fetch(`/api/extractos/${id}/aplicar-reglas`, { method: "POST" });
    if (res.ok) {
      const d = await res.json();
      alert(`Reglas aplicadas a ${d.aplicadas} de ${d.total} líneas`);
      fetchData();
    }
    setProcesando(false);
  };

  const handleConciliarManual = async (lineaId: number, conciliado: boolean) => {
    const res = await fetch(`/api/extractos/${id}/lineas/${lineaId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conciliado }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) alert(d.error || "No se pudo actualizar la línea");
    else if (d.aviso) alert(d.aviso);
    fetchData();
  };

  const handleSaveEdit = async (lineaId: number) => {
    const res = await fetch(`/api/extractos/${id}/lineas/${lineaId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categoria: editCategoria,
        cuenta_contable_id: editCuentaId ? Number(editCuentaId) : null,
        observaciones: editObservaciones,
      }),
    });
    if (!res.ok) alert((await res.json().catch(() => ({}))).error || "No se pudo guardar la línea");
    setEditingId(null);
    fetchData();
  };

  if (loading) return <div style={{ padding: "40px", textAlign: "center", color: "var(--color-text-secondary)" }}>Cargando...</div>;
  if (!extracto) return <div style={{ padding: "40px" }}>Extracto no encontrado</div>;

  const lineas = extracto.lineas ?? [];

  // Meses disponibles en el extracto
  const mesesDisponibles: string[] = Array.from(
    new Set(lineas.map((l: any) => (l.fecha || "").slice(0, 7)).filter(Boolean))
  ).sort() as string[];

  const lineasFiltradas = lineas.filter((l: any) => {
    if (filtroMes && !(l.fecha || "").startsWith(filtroMes)) return false;
    if (filtro === "pendiente")  return !l.conciliado;
    if (filtro === "conciliado") return l.conciliado;
    return true;
  });
  const totalConciliado = lineas.filter((l: any) => l.conciliado).length;
  const pct = lineas.length > 0 ? Math.round((totalConciliado / lineas.length) * 100) : 0;

  return (
    <div style={{ padding: "28px" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: "16px", marginBottom: "24px" }}>
        <Link href="/extractos" style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--color-text-secondary)", fontSize: "13px", textDecoration: "none", marginTop: "4px" }}>
          <ArrowLeft size={14} /> Extractos
        </Link>
        <div style={{ flex: 1 }}>
          <h1 style={{ fontSize: "20px", fontWeight: "700", margin: 0 }}>{extracto.banco} – {extracto.tipo_cuenta}</h1>
          <p style={{ fontSize: "13px", color: "var(--color-text-secondary)", marginTop: "4px" }}>
            {formatDate(extracto.fecha_desde)} al {formatDate(extracto.fecha_hasta)} · {extracto.moneda}
          </p>
        </div>
      </div>

      {/* Stat cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "14px", marginBottom: "20px" }}>
        {[
          { label: "Saldo inicial",  val: formatCurrency(extracto.saldo_inicial),   color: "var(--color-primary-text)" },
          { label: "Débitos",        val: formatCurrency(extracto.total_debitos),    color: "var(--color-negative-text)" },
          { label: "Créditos",       val: formatCurrency(extracto.total_creditos),   color: "var(--color-positive-text)" },
          { label: "Saldo final",    val: formatCurrency(extracto.saldo_final),      color: "var(--color-primary-text)" },
        ].map(s => (
          <div key={s.label} style={{ background: "var(--color-card)", borderRadius: "10px", border: "0.5px solid var(--color-border)", padding: "16px" }}>
            <div style={{ fontSize: "11px", color: "var(--c-text-muted)", fontWeight: "500", marginBottom: "4px" }}>{s.label}</div>
            <div style={{ fontSize: "18px", fontWeight: "700", color: s.color }}>{s.val}</div>
          </div>
        ))}
      </div>

      {/* Barra de progreso conciliación */}
      <div style={{ background: "var(--color-card)", borderRadius: "10px", border: "0.5px solid var(--color-border)", padding: "14px 18px", marginBottom: "16px", display: "flex", alignItems: "center", gap: "16px" }}>
        <div style={{ fontSize: "13px", fontWeight: "600" }}>Conciliación: {totalConciliado}/{lineas.length} líneas ({pct}%)</div>
        <div style={{ flex: 1, height: "8px", background: "var(--c-surface-2)", borderRadius: "4px", overflow: "hidden" }}>
          <div style={{ width: `${pct}%`, height: "100%", background: pct === 100 ? "var(--color-positive)" : "var(--color-primary)", borderRadius: "4px", transition: "width 0.3s" }} />
        </div>
        {["admin","contador"].includes(role) && (
          <div style={{ display: "flex", gap: "8px" }}>
            <button onClick={handleAplicarReglas} disabled={procesando} style={secBtnSt}>
              <Tag size={13} /> Aplicar reglas
            </button>
            <button onClick={handleAutoConcilar} disabled={procesando} style={secBtnSt}>
              {procesando ? <Loader2 size={13} /> : <Zap size={13} />} Auto-conciliar
            </button>
          </div>
        )}
      </div>

      <PropuestasExtracto extractoId={Number(id)} onCambio={fetchData} />

      {/* Filtros */}
      <div style={{ display: "flex", gap: "8px", marginBottom: "14px", flexWrap: "wrap", alignItems: "center" }}>
        {/* Filtro por mes (solo si el extracto abarca más de un mes) */}
        {mesesDisponibles.length > 1 && (
          <select
            value={filtroMes}
            onChange={e => setFiltroMes(e.target.value)}
            style={{ padding: "6px 10px", borderRadius: "7px", border: "0.5px solid var(--color-border-strong)", fontSize: "12px", fontFamily: "inherit", background: filtroMes ? "var(--color-primary)" : "var(--c-surface-2)", color: filtroMes ? "white" : "var(--c-text-2)", cursor: "pointer" }}
          >
            <option value="">Todos los meses</option>
            {mesesDisponibles.map(m => {
              const [a, mo] = m.split("-");
              const nombre = new Date(Number(a), Number(mo) - 1, 1).toLocaleDateString("es-AR", { month: "long", year: "numeric" });
              return <option key={m} value={m}>{nombre.charAt(0).toUpperCase() + nombre.slice(1)}</option>;
            })}
          </select>
        )}
        {(["todos","pendiente","conciliado"] as const).map(f => (
          <button key={f} onClick={() => setFiltro(f)} style={{
            padding: "6px 14px", border: "none", borderRadius: "7px", cursor: "pointer", fontFamily: "inherit", fontSize: "12px", fontWeight: filtro === f ? "700" : "400",
            background: filtro === f ? "var(--color-primary)" : "var(--c-surface-2)", color: filtro === f ? "white" : "var(--c-text-2)",
          }}>
            {f === "todos" ? `Todos (${lineas.length})` : f === "pendiente" ? `Pendientes (${lineas.filter((l:any)=>!l.conciliado).length})` : `Conciliados (${totalConciliado})`}
          </button>
        ))}
      </div>

      {/* Tabla líneas */}
      <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflow: "hidden" }}>
        <table className="data-table" style={{ fontSize: "12px" }}>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Descripción</th>
              <th>Referencia</th>
              <th style={{ textAlign: "right" }}>Débito</th>
              <th style={{ textAlign: "right" }}>Crédito</th>
              <th style={{ textAlign: "right" }}>Saldo</th>
              <th>Categoría / Cuenta</th>
              <th style={{ textAlign: "center" }}>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {lineasFiltradas.map((l: any) => (
              <tr key={l.id} style={{ background: l.conciliado ? "var(--tint-green)" : "var(--color-card)" }}>
                <td style={{ fontSize: "11px" }}>{formatDate(l.fecha)}</td>
                <td style={{ maxWidth: "200px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.descripcion}</td>
                <td style={{ fontSize: "10px", color: "var(--c-text-muted)" }}>{l.referencia || "—"}</td>
                <td style={{ textAlign: "right", fontFamily: "monospace", color: "var(--color-negative-text)" }}>{l.debito > 0 ? formatCurrency(l.debito) : "—"}</td>
                <td style={{ textAlign: "right", fontFamily: "monospace", color: "var(--color-positive-text)" }}>{l.credito > 0 ? formatCurrency(l.credito) : "—"}</td>
                <td style={{ textAlign: "right", fontFamily: "monospace", fontSize: "11px", color: "var(--color-text-secondary)" }}>{l.saldo > 0 ? formatCurrency(l.saldo) : "—"}</td>
                <td>
                  {editingId === l.id ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "180px" }}>
                      <input value={editCategoria} onChange={e => setEditCategoria(e.target.value)} placeholder="Categoría" style={{ fontSize: "11px", padding: "3px 6px", borderRadius: "5px", border: "0.5px solid var(--color-border-strong)" }} />
                      <select value={editCuentaId} onChange={e => setEditCuentaId(e.target.value)} style={{ fontSize: "11px", padding: "3px 6px", borderRadius: "5px", border: "0.5px solid var(--color-border-strong)" }}>
                        <option value="">— Sin cuenta —</option>
                        {cuentas.map((c: any) => <option key={c.id} value={c.id}>{c.codigo} – {c.nombre}</option>)}
                      </select>
                      <input value={editObservaciones} onChange={e => setEditObs(e.target.value)} placeholder="Observaciones" style={{ fontSize: "11px", padding: "3px 6px", borderRadius: "5px", border: "0.5px solid var(--color-border-strong)" }} />
                    </div>
                  ) : (
                    <div>
                      {l.categoria && <span style={{ background: "var(--color-warning-light)", color: "var(--color-warning-text)", padding: "1px 7px", borderRadius: "10px", fontSize: "10px", fontWeight: "600" }}>{l.categoria}</span>}
                      {l.cuenta_codigo && <div style={{ fontSize: "10px", color: "var(--c-text-muted)", marginTop: "2px" }}>{l.cuenta_codigo} – {l.cuenta_nombre}</div>}
                      {l.conciliado && l.referencia_tipo && (
                        <div style={{ fontSize: "10px", color: "var(--color-positive-text)", marginTop: "2px", display: "flex", alignItems: "center", gap: "3px" }}>
                          <Link2 size={9} />
                          {l.recibo_id ? <a href={`/recibos?buscar=${encodeURIComponent(l.recibo_numero)}`} style={{ color: "inherit", textDecoration: "underline" }}>Recibo {l.recibo_numero}</a> : LINK_REF[l.referencia_tipo] ? <a href={LINK_REF[l.referencia_tipo](l)} style={{ color: "inherit", textDecoration: "underline" }}>{TIPO_REF_LABEL[l.referencia_tipo] || l.referencia_tipo} {l.ref_numero || `#${l.referencia_id}`}</a> : <>{TIPO_REF_LABEL[l.referencia_tipo] || l.referencia_tipo} #{l.referencia_id}</>}
                        </div>
                      )}
                      {l.conciliado && (l.tiene_asiento ? (
                        <div style={{ marginTop: "4px" }}>
                          {l.asiento_id ? <VerAsiento tipo="extracto_linea" id={Number(l.id)} compacto />
                            : l.recibo_id ? <VerAsiento tipo="recibo_cobro" id={Number(l.recibo_id)} compacto />
                            : l.referencia_tipo === "factura_emitida" ? <VerAsiento tipo="factura_emitida" id={Number(l.referencia_id)} soloTipo="cobro" compacto />
                            : <VerAsiento tipo={l.referencia_tipo} id={Number(l.referencia_id)} compacto />}
                        </div>
                      ) : <div style={{ marginTop: "4px", fontSize: "10px", color: "var(--color-warning-text)" }}>Sin asiento (ver Controles)</div>)}
                    </div>
                  )}
                </td>
                <td style={{ textAlign: "center" }}>
                  {l.conciliado ? (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", background: "var(--color-positive-light)", color: "var(--color-positive-text)", padding: "2px 8px", borderRadius: "10px", fontSize: "10px", fontWeight: "600" }}>
                      <CheckCircle2 size={10} /> OK
                    </span>
                  ) : (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", background: "var(--c-surface-2)", color: "var(--c-text-muted)", padding: "2px 8px", borderRadius: "10px", fontSize: "10px" }}>
                      <XCircle size={10} /> Pendiente
                    </span>
                  )}
                </td>
                <td>
                  <div style={{ display: "flex", gap: "4px" }}>
                    {editingId === l.id ? (
                      <>
                        <button onClick={() => handleSaveEdit(l.id)} style={{ background: "var(--color-positive-light)", color: "var(--color-positive-text)", border: "none", borderRadius: "5px", padding: "3px 8px", fontSize: "11px", cursor: "pointer", fontFamily: "inherit" }}>OK</button>
                        <button onClick={() => setEditingId(null)} style={{ background: "var(--c-surface-2)", color: "var(--color-text-secondary)", border: "none", borderRadius: "5px", padding: "3px 8px", fontSize: "11px", cursor: "pointer", fontFamily: "inherit" }}>✕</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => { setEditingId(l.id); setEditCategoria(l.categoria||""); setEditCuentaId(l.cuenta_contable_id ? String(l.cuenta_contable_id) : ""); setEditObs(l.observaciones||""); }}
                          style={{ background: "var(--c-surface-2)", border: "none", borderRadius: "5px", padding: "3px 8px", fontSize: "10px", cursor: "pointer", color: "var(--c-text-2)", fontFamily: "inherit" }}>
                          Editar
                        </button>
                        <button onClick={() => handleConciliarManual(l.id, !l.conciliado)} style={{
                          background: l.conciliado ? "var(--color-negative-light)" : "var(--color-positive-light)", border: "none", borderRadius: "5px", padding: "3px 8px",
                          fontSize: "10px", cursor: "pointer", color: l.conciliado ? "var(--color-negative-text)" : "var(--color-positive-text)", fontFamily: "inherit",
                        }}>
                          {l.conciliado ? "Desconciliar" : "Conciliar"}
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {lineasFiltradas.length === 0 && (
          <div style={{ padding: "32px", textAlign: "center", color: "var(--c-text-muted)", fontSize: "13px" }}>
            Sin líneas {filtro === "pendiente" ? "pendientes" : filtro === "conciliado" ? "conciliadas" : ""}
          </div>
        )}
      </div>
    </div>
  );
}

const secBtnSt: React.CSSProperties = { display: "flex", alignItems: "center", gap: "6px", background: "var(--c-surface-2)", color: "var(--c-text-2)", border: "none", borderRadius: "7px", padding: "7px 13px", fontSize: "12px", fontWeight: "600", cursor: "pointer", fontFamily: "inherit" };
