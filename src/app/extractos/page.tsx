"use client";

import { useEffect, useState, useRef } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Plus, Upload, Trash2, ChevronRight, AlertTriangle, Loader2, FileText } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import Link from "next/link";

export default function ExtractosPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const role = (session?.user as any)?.role;

  const [extractos, setExtractos] = useState<any[]>([]);
  const [cuentas, setCuentas]     = useState<any[]>([]);
  const [loading, setLoading]     = useState(true);
  const [showForm, setShowForm]   = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError]         = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // Formulario
  const [cuentaId, setCuentaId]       = useState("");
  const [saldoInicial, setSaldoInicial] = useState("");
  const [saldoFinal, setSaldoFinal]   = useState("");
  const [observaciones, setObs]       = useState("");

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
    if (status === "authenticated" && role === "proveedor") router.push("/portal-proveedor");
  }, [status, role, router]);

  const fetchData = async () => {
    setLoading(true);
    const [e, c] = await Promise.all([
      fetch("/api/extractos").then(r => r.ok ? r.json() : []),
      fetch("/api/bancos").then(r => r.ok ? r.json() : { cuentas: [] }),
    ]);
    setExtractos(e);
    setCuentas(c.cuentas ?? []);
    setLoading(false);
  };
  useEffect(() => { if (status === "authenticated") fetchData(); }, [status]);

  const handleUpload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) { setError("Seleccioná un archivo"); return; }
    if (!cuentaId) { setError("Seleccioná una cuenta bancaria"); return; }
    setUploading(true); setError("");
    const fd = new FormData();
    fd.append("archivo", file);
    fd.append("cuenta_bancaria_id", cuentaId);
    fd.append("saldo_inicial", saldoInicial);
    fd.append("saldo_final", saldoFinal);
    fd.append("observaciones", observaciones);
    let res = await fetch("/api/extractos", { method: "POST", body: fd });
    if (res.status === 409) {
      const dup = await res.clone().json().catch(() => ({}));
      if (dup.codigo === "DUPLICADO") {
        const ok = confirm(`${dup.error}\n\n¿Reemplazarlo? Se borran las líneas del extracto anterior y se importa este archivo en su lugar.`);
        if (ok) {
          fd.append("reemplazar", "1");
          res = await fetch("/api/extractos", { method: "POST", body: fd });
        }
      }
    }
    if (!res.ok) {
      const d = await res.json();
      setError(d.error || "Error al importar");
    } else {
      const d = await res.json();
      const fmt = (n: number) => n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const hojas = (d.hojas || []).map((h: any) => `${h.hoja}: ${h.lineas}`).join(" · ");
      alert(`Extracto importado: ${d.lineas} movimientos (${hojas}).\nSaldo inicial $ ${fmt(d.saldo_inicial)} · saldo final $ ${fmt(d.saldo_final)}.` +
        (Math.abs(d.diferencia_saldo) > 0.01 ? `\n\nATENCIÓN: saldo inicial − débitos + créditos no da el saldo final. Diferencia $ ${fmt(d.diferencia_saldo)}. Revisá el saldo inicial cargado.` : `\nLos saldos cuadran.`));
      setShowForm(false);
      router.push(`/extractos/${d.id}`);
    }
    setUploading(false);
  };

  const handleDelete = async (id: number) => {
    if (!confirm("¿Eliminar este extracto y todas sus líneas?")) return;
    const res = await fetch(`/api/extractos/${id}`, { method: "DELETE" });
    if (!res.ok) alert((await res.json().catch(() => ({}))).error || "No se pudo eliminar");
    fetchData();
  };

  return (
    <div style={{ padding: "28px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: "700", margin: 0 }}>Extractos bancarios</h1>
          <p style={{ fontSize: "13px", color: "var(--color-text-secondary)", marginTop: "4px" }}>Importá extractos CSV/Excel y conciliá movimientos con órdenes de pago y cobros</p>
        </div>
        {["admin","contador"].includes(role) && (
          <button onClick={() => { setError(""); setShowForm(true); }} style={primaryBtnSt}>
            <Upload size={15} /> Importar extracto
          </button>
        )}
      </div>

      <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflow: "hidden" }}>
        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--color-text-secondary)" }}>Cargando...</div>
        ) : extractos.length === 0 ? (
          <div style={{ padding: "60px", textAlign: "center" }}>
            <FileText size={40} style={{ color: "var(--c-text-muted)", marginBottom: "12px" }} />
            <div style={{ fontSize: "15px", fontWeight: "600", color: "var(--color-text-secondary)" }}>Sin extractos importados</div>
            <div style={{ fontSize: "13px", color: "var(--c-text-muted)", marginTop: "6px" }}>Importá el primer extracto bancario para comenzar la conciliación</div>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Banco / Cuenta</th>
                <th>Período</th>
                <th style={{ textAlign: "right" }}>Saldo inicial</th>
                <th style={{ textAlign: "right" }}>Saldo final</th>
                <th style={{ textAlign: "right" }}>Débitos</th>
                <th style={{ textAlign: "right" }}>Créditos</th>
                <th style={{ textAlign: "center" }}>Conciliación</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {extractos.map((e: any) => {
                const pct = e.total_lineas > 0 ? Math.round((e.lineas_conciliadas / e.total_lineas) * 100) : 0;
                return (
                  <tr key={e.id}>
                    <td>
                      <div style={{ fontWeight: "600" }}>{e.banco}</div>
                      <div style={{ fontSize: "11px", color: "var(--c-text-muted)" }}>{e.tipo_cuenta} · {e.moneda}</div>
                    </td>
                    <td style={{ fontSize: "12px" }}>
                      {formatDate(e.fecha_desde)} – {formatDate(e.fecha_hasta)}
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "monospace" }}>{formatCurrency(e.saldo_inicial)}</td>
                    <td style={{ textAlign: "right", fontFamily: "monospace" }}>{formatCurrency(e.saldo_final)}</td>
                    <td style={{ textAlign: "right", fontFamily: "monospace", color: "var(--color-negative-text)" }}>{formatCurrency(e.total_debitos)}</td>
                    <td style={{ textAlign: "right", fontFamily: "monospace", color: "var(--color-positive-text)" }}>{formatCurrency(e.total_creditos)}</td>
                    <td style={{ textAlign: "center" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", justifyContent: "center" }}>
                        <div style={{ width: "80px", height: "6px", background: "var(--c-surface-2)", borderRadius: "3px", overflow: "hidden" }}>
                          <div style={{ width: `${pct}%`, height: "100%", background: pct === 100 ? "var(--color-positive)" : "var(--color-primary)", borderRadius: "3px" }} />
                        </div>
                        <span style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>{e.lineas_conciliadas}/{e.total_lineas}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                        <Link href={`/extractos/${e.id}`} style={{ display: "flex", alignItems: "center", gap: "4px", background: "var(--color-primary-light)", color: "var(--color-primary-text)", borderRadius: "7px", padding: "5px 10px", fontSize: "12px", fontWeight: "600", textDecoration: "none" }}>
                          Ver <ChevronRight size={12} />
                        </Link>
                        {role === "admin" && (
                          <button onClick={() => handleDelete(e.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--c-text-muted)", padding: "4px" }}><Trash2 size={13} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal importar */}
      {showForm && (
        <div style={{ position: "fixed", inset: 0, zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div onClick={() => setShowForm(false)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.45)" }} />
          <div style={{ position: "relative", background: "var(--color-card)", borderRadius: "12px", padding: "28px", width: "500px" }}>
            <div style={{ fontSize: "16px", fontWeight: "700", marginBottom: "20px" }}>Importar extracto bancario</div>

            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label style={labelSt}>Cuenta bancaria *</label>
                <select value={cuentaId} onChange={e => setCuentaId(e.target.value)}>
                  <option value="">— Seleccioná —</option>
                  {cuentas.map(c => <option key={c.id} value={c.id}>{c.banco} – {c.tipo} ({c.moneda})</option>)}
                </select>
              </div>
              <div>
                <label style={labelSt}>Archivo CSV o XLSX *</label>
                <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" style={{ fontSize: "13px", padding: "6px", border: "0.5px solid var(--color-border-strong)", borderRadius: "8px", width: "100%", boxSizing: "border-box" }} />
                <div style={{ fontSize: "11px", color: "var(--c-text-muted)", marginTop: "4px" }}>
                  Lee todas las hojas del archivo (por ejemplo una por mes). Columnas: Fecha, Concepto, Débito/Crédito (o Importe), Saldo; y si están, Cód., Detalle, Empresa y Cta. Tango.
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={labelSt}>Saldo inicial</label>
                  <input type="text" value={saldoInicial} onChange={e => setSaldoInicial(e.target.value)} placeholder="Vacío = se calcula del extracto" />
                </div>
                <div>
                  <label style={labelSt}>Saldo final</label>
                  <input type="text" value={saldoFinal} onChange={e => setSaldoFinal(e.target.value)} placeholder="Vacío = último saldo del extracto" />
                </div>
              </div>
              <div>
                <label style={labelSt}>Observaciones</label>
                <input value={observaciones} onChange={e => setObs(e.target.value)} placeholder="Ej: Extracto octubre 2026" />
              </div>
            </div>

            {error && (
              <div style={{ background: "var(--color-negative-light)", border: "0.5px solid var(--color-negative)", borderRadius: "8px", padding: "9px 14px", color: "var(--color-negative-text)", fontSize: "13px", marginTop: "14px", display: "flex", gap: "8px" }}>
                <AlertTriangle size={15} />{error}
              </div>
            )}

            <div style={{ display: "flex", gap: "10px", marginTop: "20px", justifyContent: "flex-end" }}>
              <button onClick={() => setShowForm(false)} style={cancelBtnSt}>Cancelar</button>
              <button onClick={handleUpload} disabled={uploading} style={primaryBtnSt}>
                {uploading ? <Loader2 size={14} /> : <Upload size={14} />} Importar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const labelSt: React.CSSProperties = { display: "block", fontSize: "12px", fontWeight: "500", color: "var(--c-text-2)", marginBottom: "5px" };
const primaryBtnSt: React.CSSProperties = { display: "flex", alignItems: "center", gap: "7px", background: "var(--color-primary)", color: "white", border: "none", borderRadius: "8px", padding: "9px 18px", fontSize: "14px", fontWeight: "600", cursor: "pointer", fontFamily: "inherit" };
const cancelBtnSt: React.CSSProperties = { background: "var(--color-card)", color: "var(--c-text-2)", border: "0.5px solid var(--color-border-strong)", borderRadius: "8px", padding: "9px 20px", fontSize: "14px", fontWeight: "500", cursor: "pointer", fontFamily: "inherit" };
