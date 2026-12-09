"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { AppLayout } from "@/components/AppLayout";
import { Plus, X, DollarSign } from "lucide-react";
import { formatDate } from "@/lib/utils";

export default function TipoCambioPage() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === "admin";

  const [tipos, setTipos]       = useState<any[]>([]);
  const [loading, setLoading]   = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving]     = useState(false);
  const [error, setError]       = useState("");

  const hoy = new Date().toISOString().slice(0, 10);
  const [fecha, setFecha]   = useState(hoy);
  const [compra, setCompra] = useState("");
  const [venta, setVenta]   = useState("");
  const [moneda, setMoneda] = useState("USD");

  const fetchTipos = async () => {
    setLoading(true);
    const res = await fetch("/api/tipo-cambio?all=1");
    if (res.ok) setTipos(await res.json());
    setLoading(false);
  };

  useEffect(() => { fetchTipos(); }, []);

  const handleSave = async () => {
    if (!fecha || !compra || !venta) { setError("Completá todos los campos"); return; }
    setSaving(true); setError("");
    const res = await fetch("/api/tipo-cambio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fecha, moneda, compra: parseFloat(compra), venta: parseFloat(venta) }),
    });
    if (!res.ok) { const d = await res.json(); setError(d.error || "Error al guardar"); }
    else { setShowForm(false); setCompra(""); setVenta(""); fetchTipos(); }
    setSaving(false);
  };

  const fmtPeso = (n: number) => n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const inputSt: React.CSSProperties = { width: "100%", border: "1px solid #d1d5db", borderRadius: "8px", padding: "8px 12px", fontSize: "13px", outline: "none" };
  const labelSt: React.CSSProperties = { fontSize: "12px", fontWeight: "600", color: "#374151", marginBottom: "4px", display: "block" };
  const primaryBtnSt: React.CSSProperties = { display: "flex", alignItems: "center", gap: "6px", background: "#185fa5", color: "white", border: "none", borderRadius: "8px", padding: "9px 16px", fontSize: "13px", fontWeight: "600", cursor: "pointer" };

  return (
    <AppLayout>
      <div style={{ background: "white", borderBottom: "0.5px solid rgba(0,0,0,0.10)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: "16px", fontWeight: "600" }}>Tipo de cambio</div>
          <div style={{ fontSize: "11px", color: "#6b7280" }}>Banco Nación — carga manual diaria</div>
        </div>
        {isAdmin && (
          <button onClick={() => { setError(""); setShowForm(true); }} style={primaryBtnSt}>
            <Plus size={15} /> Cargar hoy
          </button>
        )}
      </div>

      <div style={{ padding: "24px 28px" }}>
        {tipos.length > 0 && (
          <div style={{ display: "flex", gap: "16px", marginBottom: "24px" }}>
            {["USD"].map(() => {
              const ultimo = tipos[0];
              const promedio = (Number(ultimo.compra) + Number(ultimo.venta)) / 2;
              return (
                <div key="usd" style={{ background: "white", borderRadius: "12px", border: "0.5px solid rgba(0,0,0,0.10)", padding: "20px 24px", minWidth: "240px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
                    <DollarSign size={20} color="#185fa5" />
                    <div style={{ fontSize: "14px", fontWeight: "600" }}>USD — Banco Nación</div>
                  </div>
                  <div style={{ fontSize: "11px", color: "#9ca3af", marginBottom: "4px" }}>Último: {formatDate(ultimo.fecha)}</div>
                  <div style={{ display: "flex", gap: "24px" }}>
                    <div>
                      <div style={{ fontSize: "11px", color: "#6b7280" }}>Compra</div>
                      <div style={{ fontSize: "20px", fontWeight: "700" }}>$ {fmtPeso(Number(ultimo.compra))}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: "11px", color: "#6b7280" }}>Venta</div>
                      <div style={{ fontSize: "20px", fontWeight: "700" }}>$ {fmtPeso(Number(ultimo.venta))}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: "11px", color: "#6b7280" }}>Promedio</div>
                      <div style={{ fontSize: "20px", fontWeight: "700", color: "#185fa5" }}>$ {fmtPeso(promedio)}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ background: "white", borderRadius: "12px", border: "0.5px solid rgba(0,0,0,0.10)", overflow: "hidden" }}>
          {loading ? (
            <div style={{ padding: "40px", textAlign: "center", color: "#6b7280" }}>Cargando...</div>
          ) : tipos.length === 0 ? (
            <div style={{ padding: "48px", textAlign: "center", color: "#9ca3af" }}>Sin registros. Cargá el tipo de cambio de hoy.</div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#f9fafb" }}>
                  {["Fecha", "Moneda", "Compra", "Venta", "Promedio", "Fuente", "Cargado por"].map(h => (
                    <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontSize: "11px", fontWeight: "600", color: "#6b7280", letterSpacing: "0.05em", textTransform: "uppercase", borderBottom: "0.5px solid rgba(0,0,0,0.08)" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tipos.map((t: any) => {
                  const prom = (Number(t.compra) + Number(t.venta)) / 2;
                  return (
                    <tr key={t.id} style={{ borderBottom: "0.5px solid rgba(0,0,0,0.06)" }}>
                      <td style={{ padding: "12px 14px", fontSize: "13px", fontWeight: "600" }}>{formatDate(t.fecha)}</td>
                      <td style={{ padding: "12px 14px", fontSize: "13px" }}>{t.moneda}</td>
                      <td style={{ padding: "12px 14px", fontSize: "13px" }}>$ {fmtPeso(Number(t.compra))}</td>
                      <td style={{ padding: "12px 14px", fontSize: "13px" }}>$ {fmtPeso(Number(t.venta))}</td>
                      <td style={{ padding: "12px 14px", fontSize: "13px", fontWeight: "600", color: "#185fa5" }}>$ {fmtPeso(prom)}</td>
                      <td style={{ padding: "12px 14px", fontSize: "12px", color: "#6b7280" }}>{t.fuente}</td>
                      <td style={{ padding: "12px 14px", fontSize: "12px", color: "#6b7280" }}>{t.creado_por || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ background: "white", borderRadius: "16px", padding: "28px", width: "420px", boxShadow: "0 20px 60px rgba(0,0,0,0.2)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <div style={{ fontSize: "17px", fontWeight: "700" }}>Cargar tipo de cambio</div>
              <button onClick={() => setShowForm(false)} style={{ background: "none", border: "none", cursor: "pointer" }}><X size={20} /></button>
            </div>
            {error && <div style={{ background: "#fef2f2", color: "#991b1b", padding: "10px 14px", borderRadius: "8px", marginBottom: "16px", fontSize: "13px" }}>{error}</div>}
            <div style={{ display: "grid", gap: "14px" }}>
              <div>
                <label style={labelSt}>Fecha</label>
                <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} style={inputSt} />
              </div>
              <div>
                <label style={labelSt}>Moneda</label>
                <select value={moneda} onChange={e => setMoneda(e.target.value)} style={inputSt}>
                  <option value="USD">USD — Dólar</option>
                  <option value="EUR">EUR — Euro</option>
                </select>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={labelSt}>Compra (ARS)</label>
                  <input type="number" step="0.01" value={compra} onChange={e => setCompra(e.target.value)} style={inputSt} placeholder="1234.56" />
                </div>
                <div>
                  <label style={labelSt}>Venta (ARS)</label>
                  <input type="number" step="0.01" value={venta} onChange={e => setVenta(e.target.value)} style={inputSt} placeholder="1234.56" />
                </div>
              </div>
              <div style={{ background: "#f0f6ff", borderRadius: "8px", padding: "10px 14px", fontSize: "13px", color: "#185fa5" }}>
                Fuente: Banco Nación Argentina — tipos de pizarra. Consultá en <strong>www.bna.com.ar</strong>
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
              <button onClick={() => setShowForm(false)} style={{ padding: "9px 18px", borderRadius: "8px", border: "1px solid #d1d5db", background: "white", fontSize: "13px", cursor: "pointer" }}>Cancelar</button>
              <button onClick={handleSave} disabled={saving} style={{ ...primaryBtnSt, opacity: saving ? 0.6 : 1 }}>
                {saving ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
