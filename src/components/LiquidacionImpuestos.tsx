"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, Save } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

type Columna = { key: string; label: string; tipo?: "texto" | "importe" | "pct" };
type Tabla = { titulo: string; columnas: Columna[]; filas: Record<string, any>[] };
type Paso = { concepto: string; importe: number | null; signo?: string; nota?: string; destacado?: boolean };
type Liq = {
  impuesto: "iva" | "sicore" | "iibb"; periodo: string; titulo: string; resultado: number | null; resultado_label: string;
  pasos: Paso[]; detalle: Tabla[]; advertencias: string[];
  comparacion: { hay_ddjj: boolean; importe_ddjj: number | null; diferencia: number | null; detalle: string };
  extra?: any;
};

const card: React.CSSProperties = { background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", padding: "18px 20px", marginBottom: "18px" };
const inputSt: React.CSSProperties = { border: "1px solid var(--c-line-2)", borderRadius: "8px", padding: "6px 10px", fontSize: "13px" };
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: "6px", background: "var(--color-primary)", color: "white", border: "none", borderRadius: "8px", padding: "7px 14px", fontSize: "12px", fontWeight: 600, cursor: "pointer" };
const btnLight: React.CSSProperties = { ...btn, background: "var(--color-card)", color: "var(--color-primary-text)", border: "1px solid var(--color-primary)" };

const hoy = new Date();
const periodoInicial = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}`;

function celda(v: any, tipo?: string) {
  if (v === null || v === undefined || v === "") return "—";
  if (tipo === "importe") return formatCurrency(Number(v));
  if (tipo === "pct") return `${(Number(v) * 100).toLocaleString("es-AR", { maximumFractionDigits: 3 })}%`;
  return String(v);
}

export function LiquidacionImpuestos({ isAdmin }: { isAdmin: boolean }) {
  const [periodo, setPeriodo] = useState(periodoInicial);
  const [data, setData] = useState<{ iva: Liq; sicore: Liq; iibb: Liq } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});
  const [alic, setAlic] = useState({ caba: "", ba: "" });
  const [anio, setAnio] = useState("2025");
  const [comp, setComp] = useState<any>(null);
  const [loadingComp, setLoadingComp] = useState(false);

  const cargar = async () => {
    if (!/^\d{4}-\d{2}$/.test(periodo)) return;
    setLoading(true); setError("");
    const r = await fetch(`/api/liquidacion-impuestos?periodo=${periodo}`);
    if (r.ok) {
      const d = await r.json(); setData(d);
      const e = d.iibb?.extra;
      setAlic({ caba: e?.alicuota_caba != null ? String(e.alicuota_caba * 100) : "", ba: e?.alicuota_ba != null ? String(e.alicuota_ba * 100) : "" });
    } else { const d = await r.json().catch(() => ({})); setError(d.error || "No se pudo calcular"); setData(null); }
    setLoading(false);
  };
  useEffect(() => { cargar(); }, [periodo]);

  const guardar = async (impuesto: string) => {
    setMsg("");
    const r = await fetch("/api/liquidacion-impuestos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ impuesto, periodo }) });
    setMsg(r.ok ? `Borrador de ${impuesto.toUpperCase()} ${periodo} guardado (sigue en estado borrador).` : "No se pudo guardar el borrador");
  };

  const guardarAlicuotas = async () => {
    setMsg("");
    const aFrac = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")) / 100);
    const r = await fetch("/api/liquidacion-impuestos/config", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ caba: aFrac(alic.caba), ba: aFrac(alic.ba) }) });
    if (!r.ok) { const d = await r.json().catch(() => ({})); setMsg(d.error || "No se pudieron guardar las alícuotas"); return; }
    setMsg("Alícuotas guardadas."); cargar();
  };

  const asignar = async (body: any) => {
    const r = await fetch("/api/liquidacion-impuestos/jurisdiccion", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) { const d = await r.json().catch(() => ({})); setMsg(d.error || "No se pudo asignar"); return; }
    cargar();
  };

  const cargarComparativo = async () => {
    setLoadingComp(true);
    const r = await fetch(`/api/liquidacion-impuestos?anio=${anio}`);
    setComp(r.ok ? await r.json() : null);
    setLoadingComp(false);
  };

  const toggle = (k: string) => setAbiertos(p => ({ ...p, [k]: !p[k] }));

  const renderLiq = (l: Liq) => (
    <div style={card} key={l.impuesto}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <h3 style={{ fontSize: "15px", fontWeight: 700, margin: 0 }}>{l.titulo}</h3>
          <span style={{ background: "var(--color-warning-light)", color: "var(--color-warning-text)", padding: "2px 9px", borderRadius: "10px", fontSize: "10px", fontWeight: 700, textTransform: "uppercase" }}>Borrador</span>
        </div>
        {isAdmin && <button style={btnLight} onClick={() => guardar(l.impuesto)}><Save size={12} /> Guardar borrador</button>}
      </div>

      <table className="data-table" style={{ marginBottom: "10px" }}>
        <tbody>
          {l.pasos.map((p, i) => (
            <tr key={i} style={p.destacado ? { background: "var(--color-positive-light)", fontWeight: 700 } : undefined}>
              <td style={{ width: "28px", textAlign: "center", color: "var(--color-text-secondary)" }}>{p.signo === "-" ? "−" : p.signo === "+" ? "+" : p.signo === "=" ? "=" : ""}</td>
              <td>{p.concepto}{p.nota && <div style={{ fontSize: "11px", color: "var(--color-text-secondary)", fontWeight: 400 }}>{p.nota}</div>}</td>
              <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{p.importe == null ? "pendiente" : formatCurrency(p.importe)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {l.impuesto === "iibb" && (
        <div style={{ background: "var(--c-surface)", borderRadius: "8px", padding: "10px 12px", marginBottom: "10px", fontSize: "12px" }}>
          <div style={{ display: "flex", gap: "14px", alignItems: "center", flexWrap: "wrap" }}>
            <label>Alícuota CABA (%) <input style={{ ...inputSt, width: "70px" }} value={alic.caba} onChange={e => setAlic(a => ({ ...a, caba: e.target.value }))} disabled={!isAdmin} /></label>
            <label>Alícuota Buenos Aires (%) <input style={{ ...inputSt, width: "70px" }} placeholder="sin confirmar" value={alic.ba} onChange={e => setAlic(a => ({ ...a, ba: e.target.value }))} disabled={!isAdmin} /></label>
            {isAdmin && <button style={btn} onClick={guardarAlicuotas}>Guardar alícuotas</button>}
          </div>
          {isAdmin && l.extra?.ventas_sin_asignar > 0 && (
            <div style={{ marginTop: "8px", display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
              <span>{l.extra.ventas_sin_asignar} ventas sin jurisdicción. Asignar todas las del período a:</span>
              <button style={btnLight} onClick={() => confirm(`¿Asignar a CABA las ${l.extra.ventas_sin_asignar} ventas sin jurisdicción de ${periodo}?`) && asignar({ periodo, jurisdiccion: "CABA", solo_sin_asignar: true })}>CABA</button>
              <button style={btnLight} onClick={() => confirm(`¿Asignar a Buenos Aires las ${l.extra.ventas_sin_asignar} ventas sin jurisdicción de ${periodo}?`) && asignar({ periodo, jurisdiccion: "BA", solo_sin_asignar: true })}>Buenos Aires</button>
              <span style={{ color: "var(--color-text-secondary)" }}>o elegir factura por factura en el detalle.</span>
            </div>
          )}
        </div>
      )}

      <div style={{ background: l.comparacion.hay_ddjj ? (Math.abs(l.comparacion.diferencia || 0) < 1 ? "var(--color-positive-light)" : "var(--color-warning-light)") : "var(--c-surface-2)", borderRadius: "8px", padding: "10px 12px", fontSize: "12px", marginBottom: "10px" }}>
        <strong>Comparación con la DDJJ cargada:</strong> {l.comparacion.detalle}
        {l.comparacion.hay_ddjj && (
          <div style={{ marginTop: "4px" }}>
            Calculado {formatCurrency(l.resultado || 0)} · DDJJ {formatCurrency(l.comparacion.importe_ddjj || 0)} · <strong>diferencia {formatCurrency(l.comparacion.diferencia || 0)}</strong>
            <span style={{ color: "var(--color-text-secondary)" }}> (convención: positivo = a pagar, negativo = a favor)</span>
          </div>
        )}
      </div>

      {l.advertencias.length > 0 && (
        <ul style={{ margin: "0 0 10px", padding: 0, listStyle: "none", fontSize: "12px", color: "var(--color-warning-text)" }}>
          {l.advertencias.map((a, i) => <li key={i} style={{ display: "flex", gap: "6px", marginBottom: "3px" }}><AlertTriangle size={13} style={{ flexShrink: 0, marginTop: "1px" }} />{a}</li>)}
        </ul>
      )}

      {l.detalle.map((t, i) => {
        const k = `${l.impuesto}-${i}`;
        return (
          <div key={k} style={{ marginTop: "6px" }}>
            <button onClick={() => toggle(k)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-primary-text)", fontSize: "12px", fontWeight: 600, padding: "4px 0", display: "flex", alignItems: "center", gap: "4px" }}>
              {abiertos[k] ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {t.titulo}
            </button>
            {abiertos[k] && (
              <div style={{ maxHeight: "340px", overflow: "auto", border: "0.5px solid var(--color-border)", borderRadius: "8px" }}>
                <table className="data-table" style={{ fontSize: "12px" }}>
                  <thead><tr>{t.columnas.map(c => <th key={c.key} style={c.tipo === "importe" || c.tipo === "pct" ? { textAlign: "right" } : undefined}>{c.label}</th>)}</tr></thead>
                  <tbody>
                    {t.filas.length === 0 && <tr><td colSpan={t.columnas.length} style={{ textAlign: "center", color: "var(--c-text-muted)" }}>Sin datos</td></tr>}
                    {t.filas.map((f, j) => (
                      <tr key={j}>
                        {t.columnas.map(c => (
                          <td key={c.key} style={c.tipo === "importe" || c.tipo === "pct" ? { textAlign: "right" } : undefined}>
                            {l.impuesto === "iibb" && c.key === "jurisdiccion" && f.id != null && isAdmin ? (
                              <select value={f.jurisdiccion || ""} style={{ ...inputSt, padding: "2px 6px", fontSize: "12px" }}
                                onChange={e => asignar({ ids: [f.id], jurisdiccion: e.target.value })}>
                                <option value="">Sin asignar</option><option value="CABA">CABA</option><option value="BA">Buenos Aires</option>
                              </select>
                            ) : celda(f[c.key], c.tipo)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const renderComp = (k: "iva" | "sicore" | "iibb", titulo: string) => (
    <div style={{ marginBottom: "16px" }} key={k}>
      <div style={{ fontWeight: 700, fontSize: "13px", marginBottom: "4px" }}>{titulo}</div>
      <table className="data-table" style={{ fontSize: "12px" }}>
        <thead><tr><th>Período</th><th style={{ textAlign: "right" }}>Calculado</th><th style={{ textAlign: "right" }}>DDJJ cargada</th><th style={{ textAlign: "right" }}>Diferencia</th><th></th></tr></thead>
        <tbody>
          {comp[k].map((r: any) => (
            <tr key={r.periodo} title={r.detalle}>
              <td>{r.periodo}</td>
              <td style={{ textAlign: "right" }}>{r.calculado == null ? "—" : formatCurrency(r.calculado)}</td>
              <td style={{ textAlign: "right" }}>{r.hay_ddjj ? formatCurrency(r.ddjj) : <span style={{ color: "var(--c-text-muted)" }}>sin DDJJ</span>}</td>
              <td style={{ textAlign: "right", color: r.hay_ddjj && Math.abs(r.diferencia) >= 1 ? "var(--color-negative-text)" : "var(--color-positive-text)", fontWeight: 600 }}>{r.hay_ddjj ? formatCurrency(r.diferencia) : "—"}</td>
              <td style={{ fontSize: "11px", color: "var(--color-warning-text)" }}>{r.incompleto ? "cálculo incompleto" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div>
      <div style={{ ...card, background: "var(--color-warning-light)", borderColor: "var(--c-warning-border)", display: "flex", gap: "10px", alignItems: "flex-start", fontSize: "13px", color: "var(--color-warning-text)" }}>
        <AlertTriangle size={18} style={{ flexShrink: 0 }} />
        <div>
          <strong>Liquidación en borrador, a validar con la contadora.</strong> Usa el período contable de las facturas y el mes de las OPs.
          No calcula vencimientos ni inventa alícuotas: lo que falta cargar aparece como advertencia y entra con 0.
        </div>
      </div>

      <div style={{ display: "flex", gap: "12px", alignItems: "center", marginBottom: "16px" }}>
        <label style={{ fontSize: "13px", fontWeight: 600 }}>Período contable <input type="month" style={{ ...inputSt, marginLeft: "6px" }} value={periodo} onChange={e => setPeriodo(e.target.value)} /></label>
        {loading && <span style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>Calculando…</span>}
        {msg && <span style={{ fontSize: "12px", color: "var(--color-positive-text)" }}>{msg}</span>}
        {error && <span style={{ fontSize: "12px", color: "var(--color-negative-text)" }}>{error}</span>}
      </div>

      {data && [data.iva, data.sicore, data.iibb].map(renderLiq)}

      <div style={card}>
        <h3 style={{ fontSize: "15px", fontWeight: 700, margin: "0 0 4px" }}>Comparativo contra las DDJJ cargadas</h3>
        <p style={{ fontSize: "12px", color: "var(--color-text-secondary)", margin: "0 0 10px" }}>Resultado calculado de cada mes contra la DDJJ del mismo período (positivo = a pagar, negativo = a favor). Pasá el mouse sobre una fila para ver la DDJJ usada.</p>
        <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "12px" }}>
          <label style={{ fontSize: "13px" }}>Año <input type="number" style={{ ...inputSt, width: "90px", marginLeft: "6px" }} value={anio} onChange={e => setAnio(e.target.value)} /></label>
          <button style={btn} onClick={cargarComparativo} disabled={loadingComp}>{loadingComp ? "Calculando…" : "Comparar"}</button>
        </div>
        {comp && (<>
          {renderComp("iva", "IVA")}
          {renderComp("sicore", "SICORE (retenciones de Ganancias)")}
          {renderComp("iibb", "IIBB Convenio Multilateral (saldo informativo)")}
        </>)}
      </div>
    </div>
  );
}
