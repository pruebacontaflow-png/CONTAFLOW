"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, Trash2, Upload } from "lucide-react";
import { formatDate } from "@/lib/utils";

const TIPOS = ["Obra social", "Monotributo", "Celular", "Acuerdo / contrato", "Constancia ARCA", "Constancia de CBU", "DNI", "Seguro", "Otro"];
const lbl: React.CSSProperties = { display: "block", fontSize: "12px", fontWeight: 500, color: "var(--c-text-2)", marginBottom: "4px" };

function estado(venc: string) {
  if (!venc) return null;
  const dias = Math.ceil((new Date(venc).getTime() - new Date(new Date().toISOString().slice(0, 10)).getTime()) / 86400000);
  if (dias < 0) return { clase: "badge-red", texto: "Vencido" };
  if (dias <= 30) return { clase: "badge-yellow", texto: dias === 0 ? "Vence hoy" : `Vence en ${dias} días` };
  return { clase: "badge-green", texto: "Vigente" };
}

/** Legajo del proveedor (o de la empresa, con otra ruta y otros tipos): subir y ver documentos con tipo, fecha y vencimiento. */
export function LegajoProveedor({ proveedorId, admin, ruta, tipos = TIPOS }: { proveedorId?: number; admin: boolean; ruta?: string; tipos?: string[] }) {
  const vacio = () => ({ tipo: "", descripcion: "", fecha: new Date().toISOString().slice(0, 10), vencimiento: "" });
  const [docs, setDocs] = useState<any[]>([]);
  const [form, setForm] = useState(vacio);
  const [error, setError] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const base = ruta ?? `/api/proveedores/${proveedorId}/documentos`;
  const set = (c: Partial<ReturnType<typeof vacio>>) => setForm(f => ({ ...f, ...c }));

  const cargar = async () => {
    const r = await fetch(base);
    if (r.ok) setDocs(await r.json());
  };
  useEffect(() => { cargar(); }, [base]);

  const subir = async () => {
    const archivo = input.current?.files?.[0];
    if (!archivo) { setError("Adjuntá el archivo"); return; }
    setSubiendo(true); setError("");
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    fd.append("archivo", archivo);
    const r = await fetch(base, { method: "POST", body: fd });
    setSubiendo(false);
    if (!r.ok) { const d = await r.json().catch(() => ({})); setError(d.error || "No se pudo subir"); return; }
    setForm(vacio()); input.current!.value = ""; cargar();
  };

  const borrar = async (d: any) => {
    if (!confirm(`¿Quitar "${d.nombre_archivo}" del legajo?`)) return;
    await fetch(`${base}/${d.id}`, { method: "DELETE" });
    cargar();
  };

  return (
    <div>
      {docs.length === 0 ? (
        <div style={{ color: "var(--c-text-muted)", fontSize: "13px", marginBottom: "20px" }}>El legajo todavía no tiene documentos</div>
      ) : (
        <table className="data-table" style={{ marginBottom: "20px", fontSize: "12px" }}>
          <thead><tr><th>Documento</th><th>Fecha</th><th>Vencimiento</th><th /></tr></thead>
          <tbody>
            {docs.map(d => {
              const e = estado(d.vencimiento);
              return (
                <tr key={d.id}>
                  <td><div style={{ fontWeight: 600 }}>{d.tipo}</div><div style={{ color: "var(--c-text-muted)", wordBreak: "break-all" }}>{d.descripcion || d.nombre_archivo}</div></td>
                  <td>{formatDate(d.fecha)}</td>
                  <td>{d.vencimiento ? formatDate(d.vencimiento) : "—"} {e && <span className={`badge ${e.clase}`}>{e.texto}</span>}</td>
                  <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                    <a href={`${base}/${d.id}`} target="_blank" rel="noreferrer" title="Ver documento" style={{ color: "var(--color-primary-text)", marginRight: "10px" }}><Eye size={14} /></a>
                    {admin && <button onClick={() => borrar(d)} title="Quitar" style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-negative-text)" }}><Trash2 size={14} /></button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {admin && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", borderTop: "0.5px solid var(--c-line)", paddingTop: "14px" }}>
          <div style={{ gridColumn: "span 2" }}><label style={lbl}>Tipo de documento *</label>
            <select value={form.tipo} onChange={e => set({ tipo: e.target.value })}><option value="">— Elegir —</option>{tipos.map(t => <option key={t}>{t}</option>)}</select>
          </div>
          <div style={{ gridColumn: "span 2" }}><label style={lbl}>Descripción</label><input value={form.descripcion} onChange={e => set({ descripcion: e.target.value })} /></div>
          <div><label style={lbl}>Fecha *</label><input type="date" value={form.fecha} onChange={e => set({ fecha: e.target.value })} /></div>
          <div><label style={lbl}>Vencimiento</label><input type="date" value={form.vencimiento} onChange={e => set({ vencimiento: e.target.value })} /></div>
          <div style={{ gridColumn: "span 2" }}><label style={lbl}>Archivo * (PDF, imagen, Word o Excel, hasta 10 MB)</label><input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx" /></div>
          {error && <div style={{ gridColumn: "span 2", color: "var(--color-negative-text)", fontSize: "13px" }}>{error}</div>}
          <div style={{ gridColumn: "span 2", textAlign: "right" }}>
            <button onClick={subir} disabled={subiendo || !form.tipo} style={{ display: "inline-flex", gap: "6px", alignItems: "center", background: "var(--color-primary)", color: "white", border: "none", borderRadius: "8px", padding: "8px 16px", fontSize: "13px", fontWeight: 600, cursor: "pointer", opacity: form.tipo ? 1 : 0.5 }}>
              <Upload size={13} /> {subiendo ? "Subiendo..." : "Subir al legajo"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
