"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { AppLayout } from "@/components/AppLayout";
import { Plus, X, DollarSign, RefreshCw, Edit2 } from "lucide-react";
import { formatDate } from "@/lib/utils";

const fmt = (n: number) => Number(n).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const aplicado = (t: any) => (t.usar === "compra" ? Number(t.compra) : t.usar === "promedio" ? (Number(t.compra) + Number(t.venta)) / 2 : Number(t.venta));
const USOS: Record<string, string> = { venta: "Venta", compra: "Compra", promedio: "Promedio" };

const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: "6px", background: "var(--color-primary)", color: "white", border: "none", borderRadius: "8px", padding: "8px 14px", fontSize: "13px", fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };
const lbl: React.CSSProperties = { display: "block", fontSize: "12px", fontWeight: 600, color: "var(--c-text-2)", marginBottom: "4px" };

export default function TipoCambioPage() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === "admin";

  const [tipos, setTipos] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);
  const [form, setForm] = useState<any>(null);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const [trayendo, setTrayendo] = useState(false);

  const cargar = async () => {
    const r = await fetch("/api/tipo-cambio?all=1");
    if (r.ok) setTipos(await r.json());
    setCargando(false);
  };
  useEffect(() => { cargar(); }, []);

  const enviar = async (body: any) => {
    const r = await fetch("/api/tipo-cambio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, d };
  };

  const traer = async () => {
    setTrayendo(true); setAviso("");
    const { ok, d } = await enviar({ accion: "traer" });
    setTrayendo(false);
    if (!ok) setAviso(d.error || "No se pudo consultar");
    else if (!d.guardadas.length) setAviso("No se actualizó: la cotización de esa fecha está cargada a mano.");
    else setAviso(`Cotización del ${formatDate(d.guardadas[0].fecha)} actualizada (${d.guardadas.map((c: any) => c.moneda).join(", ")}) desde ${d.guardadas[0].fuente}.` + (d.omitidas ? " Lo cargado a mano se conservó." : ""));
    cargar();
  };

  const guardar = async () => {
    setError("");
    const { ok, d } = await enviar(form);
    if (!ok) { setError(d.error || "No se pudo guardar"); return; }
    setForm(null); cargar();
  };

  const abrir = (t?: any) => {
    setError("");
    setForm(t ? { fecha: t.fecha, moneda: t.moneda, compra: t.compra, venta: t.venta, usar: t.usar || "venta" }
      : { fecha: new Date().toLocaleDateString("en-CA"), moneda: "USD", compra: "", venta: "", usar: "venta" });
  };

  const ultimos = ["USD", "EUR"].map(m => tipos.find(t => t.moneda === m)).filter(Boolean);

  return (
    <AppLayout>
      <div style={{ background: "var(--color-card)", borderBottom: "0.5px solid var(--color-border)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: "16px", fontWeight: 600 }}>Tipo de cambio</div>
          <div style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>Cotización del día del Banco Nación, editable a mano</div>
        </div>
        {isAdmin && (
          <div style={{ display: "flex", gap: "8px" }}>
            <button onClick={traer} disabled={trayendo} style={{ ...btn, background: "var(--color-positive)" }}><RefreshCw size={14} /> {trayendo ? "Consultando..." : "Traer cotización del día"}</button>
            <button onClick={() => abrir()} style={btn}><Plus size={15} /> Cargar a mano</button>
          </div>
        )}
      </div>

      <div style={{ padding: "24px 28px" }}>
        {aviso && <div style={{ background: "var(--color-primary-light)", color: "var(--color-primary-text)", borderRadius: "8px", padding: "9px 14px", fontSize: "13px", marginBottom: "14px" }}>{aviso}</div>}

        <div style={{ display: "flex", gap: "16px", marginBottom: "20px", flexWrap: "wrap" }}>
          {ultimos.map((t: any) => (
            <div key={t.moneda} style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", padding: "18px 22px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px", fontSize: "14px", fontWeight: 600 }}><DollarSign size={18} color="var(--color-primary-text)" /> {t.moneda} · {formatDate(t.fecha)}</div>
              <div style={{ fontSize: "11px", color: "var(--c-text-muted)", marginBottom: "8px" }}>{t.fuente}</div>
              <div style={{ display: "flex", gap: "22px" }}>
                {([["Compra", t.compra], ["Venta", t.venta], ["Promedio", (Number(t.compra) + Number(t.venta)) / 2]] as const).map(([k, v]) => (
                  <div key={k}><div style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>{k}</div><div style={{ fontSize: "19px", fontWeight: 700, color: USOS[t.usar || "venta"] === k ? "var(--color-primary-text)" : "var(--color-text)" }}>$ {fmt(Number(v))}</div></div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflowX: "auto" }}>
          {cargando ? (
            <div style={{ padding: "40px", textAlign: "center", color: "var(--color-text-secondary)" }}>Cargando...</div>
          ) : tipos.length === 0 ? (
            <div style={{ padding: "48px", textAlign: "center", color: "var(--c-text-muted)" }}>Sin registros. No se pudo traer la cotización: cargala a mano.</div>
          ) : (
            <table className="data-table">
              <thead><tr><th>Fecha</th><th>Moneda</th><th>Compra</th><th>Venta</th><th>Promedio</th><th>Se usa</th><th>Fuente</th><th>Modificado por</th><th /></tr></thead>
              <tbody>
                {tipos.map((t: any) => (
                  <tr key={t.id}>
                    <td style={{ fontWeight: 600 }}>{formatDate(t.fecha)}</td>
                    <td>{t.moneda}</td>
                    <td>$ {fmt(t.compra)}</td>
                    <td>$ {fmt(t.venta)}</td>
                    <td>$ {fmt((Number(t.compra) + Number(t.venta)) / 2)}</td>
                    <td style={{ fontWeight: 700, color: "var(--color-primary-text)" }}>$ {fmt(aplicado(t))} <span style={{ fontSize: "11px", fontWeight: 500, color: "var(--color-text-secondary)" }}>({USOS[t.usar || "venta"].toLowerCase()})</span></td>
                    <td style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>{t.fuente}</td>
                    <td style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>{t.modificado_por ? `${t.modificado_por} · ${formatDate(String(t.modificado_en).slice(0, 10))}` : "—"}</td>
                    <td>{isAdmin && <button onClick={() => abrir(t)} title="Editar" style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-primary-text)" }}><Edit2 size={14} /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {form && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ background: "var(--color-card)", borderRadius: "16px", padding: "24px", width: "420px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "16px" }}>
              <div style={{ fontSize: "16px", fontWeight: 700 }}>Cotización</div>
              <button onClick={() => setForm(null)} style={{ background: "none", border: "none", cursor: "pointer" }}><X size={20} /></button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <div><label style={lbl}>Fecha</label><input type="date" value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })} /></div>
              <div><label style={lbl}>Moneda</label><select value={form.moneda} onChange={e => setForm({ ...form, moneda: e.target.value })}><option value="USD">USD</option><option value="EUR">EUR</option></select></div>
              <div><label style={lbl}>Compra (ARS)</label><input type="number" step="0.01" value={form.compra} onChange={e => setForm({ ...form, compra: e.target.value })} /></div>
              <div><label style={lbl}>Venta (ARS)</label><input type="number" step="0.01" value={form.venta} onChange={e => setForm({ ...form, venta: e.target.value })} /></div>
              <div style={{ gridColumn: "span 2" }}><label style={lbl}>Valor que se usa para convertir</label>
                <select value={form.usar} onChange={e => setForm({ ...form, usar: e.target.value })}><option value="venta">Venta</option><option value="compra">Compra</option><option value="promedio">Promedio compra/venta</option></select>
              </div>
            </div>
            {error && <div style={{ color: "var(--color-negative-text)", fontSize: "13px", marginTop: "10px" }}>{error}</div>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "18px" }}>
              <button onClick={() => setForm(null)} style={{ ...btn, background: "var(--color-card)", color: "var(--c-text-2)", border: "1px solid var(--c-line-2)" }}>Cancelar</button>
              <button onClick={guardar} style={btn}>Guardar</button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
