"use client";

import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "next-auth/react";
import { ChevronDown, ChevronRight, FileText, Search, ExternalLink } from "lucide-react";
import { VerAsiento } from "@/components/VerAsiento";
import { formatCurrency, formatDate } from "@/lib/utils";

// ── Categoría a partir de la descripción ─────────────────────────────────────
function clasificar(desc: string): string {
  const d = (desc || "").toLowerCase();
  if (/almuerzo|comida|merienda|restaurante|desayuno|caf[eé]|lunch|pizza|sushi|cerveza|resto\b|bar\b|empanada|medialunas|tenedor/.test(d))
    return "Viático comida";
  if (/nafta|gasolina|combustible|carga nafta|parking|estacionamiento|garage|didi|taxi|peaje|transporte|uber|cabify|remis|colectivo|subte|tren\b|bus\b/.test(d))
    return "Viático transporte";
  if (/celular|teléfono|telefono|phone/.test(d))
    return "Viático celular";
  return "Otro";
}

function badgeCategoria(cat: string) {
  const map: Record<string, string> = {
    "Viático comida":     "var(--color-positive-text)",
    "Viático transporte": "var(--color-primary-text)",
    "Viático celular":    "var(--c-purple-text)",
    "Otro":               "var(--color-text-secondary)",
  };
  return <span style={{ background: `color-mix(in srgb, ${map[cat]} 14%, transparent)`, color: map[cat], fontSize: "11px", fontWeight: 600, padding: "2px 7px", borderRadius: "10px", whiteSpace: "nowrap" }}>{cat}</span>;
}

function medioPagoLabel(mp: string) {
  if (mp === "efectivo") return <span style={{ color: "var(--color-warning-text)", fontWeight: 500 }}>Efectivo</span>;
  if (mp === "transferencia") return <span style={{ color: "var(--color-primary-text)", fontWeight: 500 }}>Transferencia</span>;
  return <span style={{ color: "var(--c-text-muted)" }}>—</span>;
}

export default function RendicionesPage() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === "admin";

  const [grupos, setGrupos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set());
  const [generando, setGenerando] = useState<string | null>(null);
  const [error, setError] = useState("");

  const cargar = async () => {
    setLoading(true);
    const qs = new URLSearchParams({ search });
    const data = await (await fetch(`/api/rendiciones?${qs}`)).json();
    setGrupos(Array.isArray(data) ? data : []);
    setLoading(false);
  };

  useEffect(() => { cargar(); }, [search]);

  const toggleExpand = (clave: string) => {
    setExpandidos(prev => {
      const next = new Set(prev);
      if (next.has(clave)) next.delete(clave); else next.add(clave);
      return next;
    });
  };

  const [cajaModal, setCajaModal] = useState<any>(null);
  const [cajas, setCajas] = useState<any[]>([]);
  const [cajaId, setCajaId] = useState("");

  const generarOp = async (g: any, caja?: string) => {
    // En efectivo hay que elegir de qué caja sale la plata
    if (g.medio_pago === "efectivo" && !caja) {
      const r = await fetch("/api/fondo-fijo/cajas");
      if (r.ok) setCajas((await r.json()).filter((c: any) => (c.moneda || "ARS") === "ARS"));
      setCajaId(""); setCajaModal(g);
      return;
    }
    if (g.medio_pago !== "efectivo" && !confirm(`Generar OP (transferencia) para la rendición de ${g.empleado}?`)) return;
    setCajaModal(null);
    setGenerando(g.clave); setError("");
    const res = await fetch("/api/rendiciones/generar-op", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clave: g.clave, medio_pago: g.medio_pago, caja_id: caja || null }),
    });
    if (res.ok) {
      const j = await res.json();
      alert(`${j.numero} generada correctamente${j.asiento_aviso ? `. Sin asiento: ${j.asiento_aviso}` : ""}`);
      cargar();
    } else {
      const j = await res.json();
      setError(j.error || "Error al generar OP");
    }
    setGenerando(null);
  };

  // Totales resumen
  const totalGeneral = grupos.reduce((s, g) => s + (Number(g.total_rendicion) || g.total), 0);
  const sinOp = grupos.filter(g => !g.op_rendicion_id && g.aprobados === g.items.length && g.items.length > 0).length;

  return (
    <AppLayout>
      {/* Header */}
      <div style={{ background: "var(--color-card)", borderBottom: "0.5px solid var(--color-border)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ fontSize: "16px", fontWeight: "600" }}>Rendiciones</div>
        <div style={{ fontSize: "13px", color: "var(--color-text-secondary)" }}>{grupos.length} rendiciones</div>
      </div>

      <div style={{ padding: "24px 28px", flex: 1, overflowY: "auto" }}>
        {/* Resumen */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px", marginBottom: "24px" }}>
          <div style={tileStyle}>
            <div style={tileLabel}>Total rendido</div>
            <div style={{ ...tileValue, color: "var(--color-text)" }}>{formatCurrency(totalGeneral)}</div>
          </div>
          <div style={tileStyle}>
            <div style={tileLabel}>Rendiciones</div>
            <div style={{ ...tileValue, color: "var(--color-primary-text)" }}>{grupos.length}</div>
          </div>
          <div style={tileStyle}>
            <div style={tileLabel}>Aprobadas sin OP</div>
            <div style={{ ...tileValue, color: sinOp > 0 ? "var(--color-warning-text)" : "var(--color-positive-text)" }}>{sinOp}</div>
          </div>
        </div>

        {/* Buscador */}
        <div style={{ display: "flex", gap: "12px", marginBottom: "20px" }}>
          <div style={{ position: "relative", flex: 1, maxWidth: "380px" }}>
            <Search size={14} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--c-text-muted)" }} />
            <input placeholder="Buscar por empleado, archivo..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: "32px", fontSize: "13px", width: "100%" }} />
          </div>
        </div>

        {error && <div style={{ background: "var(--color-negative-light)", color: "var(--color-negative-text)", padding: "10px 16px", borderRadius: "8px", fontSize: "13px", marginBottom: "16px" }}>{error}</div>}

        {/* Tabla agrupada */}
        <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflow: "hidden" }}>
          {loading ? (
            <div style={{ padding: "40px", textAlign: "center", color: "var(--color-text-secondary)" }}>Cargando...</div>
          ) : grupos.length === 0 ? (
            <div style={{ padding: "40px", textAlign: "center", color: "var(--c-text-muted)" }}>Sin rendiciones</div>
          ) : (
            <table className="data-table" style={{ tableLayout: "fixed", width: "100%" }}>
              <colgroup>
                <col style={{ width: "24px" }} />
                <col style={{ width: "120px" }} />
                <col style={{ width: "80px" }} />
                <col />
                <col style={{ width: "110px" }} />
                <col style={{ width: "80px" }} />
                <col style={{ width: "100px" }} />
                <col style={{ width: "110px" }} />
              </colgroup>
              <thead>
                <tr>
                  <th></th>
                  <th>Empleado</th>
                  <th>Fecha</th>
                  <th>Archivo</th>
                  <th>Medio de pago</th>
                  <th style={{ textAlign: "center" }}>Estado</th>
                  <th style={{ textAlign: "right" }}>Total</th>
                  <th style={{ textAlign: "center" }}>OP</th>
                </tr>
              </thead>
              <tbody>
                {grupos.map(g => {
                  const exp = expandidos.has(g.clave);
                  const todosAprobados = g.items.length > 0 && g.aprobados === g.items.length;
                  const sinOpYAprobado = todosAprobados && !g.op_rendicion_id;
                  const total = Number(g.total_rendicion) || g.total;

                  return [
                    // Fila del grupo
                    <tr
                      key={g.clave}
                      style={{ cursor: "pointer", background: exp ? "var(--c-surface)" : undefined }}
                      onDoubleClick={() => toggleExpand(g.clave)}
                      onClick={() => toggleExpand(g.clave)}
                    >
                      <td style={{ padding: "0 6px", width: "28px" }}>
                        {exp
                          ? <ChevronDown size={14} style={{ color: "var(--color-text-secondary)" }} />
                          : <ChevronRight size={14} style={{ color: "var(--color-text-secondary)" }} />
                        }
                      </td>
                      <td style={{ fontWeight: 600 }}>{g.empleado}</td>
                      <td style={{ fontSize: "12px" }}>{g.fecha_rendicion ? formatDate(g.fecha_rendicion) : "—"}</td>
                      <td style={{ fontSize: "12px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                          <FileText size={12} style={{ color: "var(--c-text-muted)", flexShrink: 0 }} />
                          {g.archivo_adjunto ? (
                            <a
                              href={`/api/archivo?path=${encodeURIComponent(g.archivo_adjunto)}`}
                              target="_blank" rel="noreferrer"
                              onClick={e => e.stopPropagation()}
                              style={{ color: "var(--color-primary-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                            >
                              {g.archivo_nombre}
                            </a>
                          ) : <span style={{ color: "var(--c-text-muted)" }}>—</span>}
                          <span style={{ color: "var(--c-text-muted)", fontSize: "11px", flexShrink: 0 }}>({g.items.length})</span>
                        </div>
                      </td>
                      <td>{medioPagoLabel(g.medio_pago)}</td>
                      <td style={{ textAlign: "center" }}>
                        {todosAprobados
                          ? <span className="badge badge-green">Aprobada</span>
                          : g.aprobados === 0
                          ? <span className="badge badge-yellow">Pendiente</span>
                          : <span className="badge badge-blue">{g.aprobados}/{g.items.length}</span>
                        }
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{formatCurrency(total)}</td>
                      <td style={{ textAlign: "center" }}>
                        {g.op_rendicion_id ? (
                          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
                          <a
                            href={`/ordenes-pago`}
                            onClick={e => e.stopPropagation()}
                            style={{ fontSize: "12px", color: "var(--color-primary-text)", display: "flex", alignItems: "center", justifyContent: "center", gap: "3px" }}
                          >
                            {g.op_numero} <ExternalLink size={10} />
                          </a>
                          <VerAsiento tipo="orden_pago" id={Number(g.op_rendicion_id)} compacto />
                          </div>
                        ) : sinOpYAprobado && isAdmin ? (
                          <button
                            onClick={e => { e.stopPropagation(); generarOp(g); }}
                            disabled={generando === g.clave}
                            style={{ fontSize: "11px", background: g.medio_pago === "efectivo" ? "var(--color-warning)" : "var(--color-primary)", color: "white", border: "none", borderRadius: "6px", padding: "4px 8px", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}
                          >
                            {generando === g.clave ? "..." : g.medio_pago === "efectivo" ? "Generar OPE" : "Generar OP"}
                          </button>
                        ) : <span style={{ color: "var(--c-text-muted)", fontSize: "12px" }}>—</span>}
                      </td>
                    </tr>,

                    // Detalle expandido
                    exp && (
                      <tr key={`${g.clave}-detail`}>
                        <td colSpan={8} style={{ padding: 0, background: "var(--c-surface)", borderBottom: "1.5px solid var(--c-line)" }}>
                          <div style={{ padding: "0 20px 12px 48px" }}>
                            {g.observacion && (
                              <div style={{ fontSize: "12px", color: "var(--color-warning-text)", padding: "8px 12px", background: "var(--color-warning-light)", borderRadius: "6px", marginBottom: "10px", marginTop: "8px" }}>
                                {g.observacion}
                              </div>
                            )}
                            <table style={{ width: "100%", fontSize: "12px", borderCollapse: "collapse" }}>
                              <thead>
                                <tr style={{ background: "var(--c-surface-2)" }}>
                                  <th style={{ padding: "5px 8px", textAlign: "left", fontWeight: 600, color: "var(--color-text-secondary)", fontSize: "11px" }}>FECHA</th>
                                  <th style={{ padding: "5px 8px", textAlign: "left", fontWeight: 600, color: "var(--color-text-secondary)", fontSize: "11px" }}>DESCRIPCIÓN</th>
                                  <th style={{ padding: "5px 8px", textAlign: "left", fontWeight: 600, color: "var(--color-text-secondary)", fontSize: "11px" }}>CATEGORÍA</th>
                                  <th style={{ padding: "5px 8px", textAlign: "right", fontWeight: 600, color: "var(--color-text-secondary)", fontSize: "11px" }}>IMPORTE</th>
                                </tr>
                              </thead>
                              <tbody>
                                {g.items.map((it: any, idx: number) => {
                                  const cat = clasificar(it.descripcion);
                                  return (
                                    <tr key={it.id} style={{ background: idx % 2 === 1 ? "var(--c-surface)" : "var(--color-card)", borderTop: "0.5px solid var(--c-line)" }}>
                                      <td style={{ padding: "5px 8px" }}>{it.fecha ? formatDate(it.fecha) : "—"}</td>
                                      <td style={{ padding: "5px 8px", color: "var(--c-text-2)" }}>{it.descripcion || it.tipo || "—"}</td>
                                      <td style={{ padding: "5px 8px" }}>{badgeCategoria(cat)}</td>
                                      <td style={{ padding: "5px 8px", textAlign: "right", fontWeight: 600 }}>{formatCurrency(it.importe)}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                              <tfoot>
                                <tr style={{ borderTop: "1.5px solid var(--c-line-2)" }}>
                                  <td colSpan={3} style={{ padding: "6px 8px", fontWeight: 600, color: "var(--c-text-2)", fontSize: "12px" }}>Total rendición</td>
                                  <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 700, color: "var(--color-text)" }}>
                                    {formatCurrency(Number(g.total_rendicion) || g.total)}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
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
      {cajaModal && (
        <div style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.5)" }}>
          <div style={{ background: "var(--color-card)", borderRadius: "14px", padding: "24px", width: "420px" }}>
            <div style={{ fontSize: "15px", fontWeight: 700, marginBottom: "10px" }}>OPE en efectivo — {cajaModal.empleado}</div>
            <label style={{ display: "block", fontSize: "12px", fontWeight: 500, marginBottom: "5px" }}>Caja de fondo fijo *</label>
            <select value={cajaId} onChange={e => setCajaId(e.target.value)}>
              <option value="">— Elegir caja —</option>
              {cajas.map((c: any) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "16px" }}>
              <button onClick={() => setCajaModal(null)} style={{ background: "var(--color-card)", border: "0.5px solid var(--color-border-strong)", borderRadius: "8px", padding: "8px 16px", cursor: "pointer", fontFamily: "inherit" }}>Cancelar</button>
              <button onClick={() => generarOp(cajaModal, cajaId)} disabled={!cajaId} style={{ background: "var(--color-warning)", color: "white", border: "none", borderRadius: "8px", padding: "8px 16px", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", opacity: cajaId ? 1 : 0.5 }}>Generar OPE</button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

const tileStyle: React.CSSProperties = {
  background: "var(--color-card)", borderRadius: "12px", padding: "16px 20px",
  border: "0.5px solid var(--color-border)",
};
const tileLabel: React.CSSProperties = { fontSize: "12px", color: "var(--color-text-secondary)", marginBottom: "6px" };
const tileValue: React.CSSProperties = { fontSize: "22px", fontWeight: 700 };
