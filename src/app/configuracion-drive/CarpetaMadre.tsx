"use client";

import { useCallback, useEffect, useState } from "react";
import { FolderOpen, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";

type Clave = "facturas" | "pagos" | "ventas" | "impuestos" | "legal";
const CLAVES: Clave[] = ["facturas", "pagos", "ventas", "impuestos", "legal"];
const ETIQUETA: Record<Clave, string> = { facturas: "Facturas de proveedores", pagos: "Pagos a proveedores", ventas: "Ventas", impuestos: "Impuestos", legal: "Legal" };
interface Sub { clave: Clave; id: string; nombre: string; origen: "nombre" | "manual" }
interface Anio { anio: number; carpeta: { id: string; nombre: string }; subcarpetas: Partial<Record<Clave, Sub>>; noReconocidas: { id: string; nombre: string }[] }
interface Estructura { modo: string; hoy: { anio: number; mes: number; fecha: string }; aniosBuscados: number[]; anios: Anio[]; avisos: string[]; anioFaltante: number | null }
interface Datos { madre: { id: string; nombre: string } | null; viejas: any; propuesta: { id: string; nombre: string; desde: string } | null; estructura: Estructura | null; error: string }

const card: React.CSSProperties = { background: "var(--color-card)", border: "0.5px solid var(--color-border)", borderRadius: "12px", padding: "18px 22px" };
const btn: React.CSSProperties = { padding: "7px 14px", borderRadius: "8px", border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", fontSize: "13px", cursor: "pointer", display: "inline-flex", gap: 6, alignItems: "center" };
const btnP: React.CSSProperties = { ...btn, background: "var(--color-primary)", color: "#fff", border: "none" };

/** Una sola carpeta madre por empresa; ContaFlow detecta solo la carpeta del año y reconoce cada subcarpeta por su nombre. */
export function CarpetaMadre({ isAdmin, conectado, onElegir, refrescar, onError }: { isAdmin: boolean; conectado: boolean; onElegir: () => void; refrescar: number; onError: (m: string) => void }) {
  const [d, setD] = useState<Datos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [opciones, setOpciones] = useState<Record<number, { id: string; name: string }[]>>({});

  const cargar = useCallback(async () => {
    setCargando(true);
    try { setD(await (await fetch("/api/drive/madre")).json()); } catch { onError("No se pudo leer la carpeta madre"); }
    setCargando(false);
  }, [onError]);
  useEffect(() => { cargar(); }, [cargar, refrescar]);

  const post = async (body: object) => {
    const r = await fetch("/api/drive/madre", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) onError(j.error || "No se pudo guardar"); else cargar();
  };
  const verOpciones = async (a: Anio) => {
    if (opciones[a.anio]) return;
    const r = await fetch(`/api/drive/folders?parent_id=${encodeURIComponent(a.carpeta.id)}`); const j = await r.json();
    setOpciones(o => ({ ...o, [a.anio]: Array.isArray(j) ? j : [] }));
  };

  const est = d?.estructura;
  return (
    <section style={card} aria-labelledby="madre-h">
      <h2 id="madre-h" style={{ fontSize: 15, fontWeight: 600, margin: "0 0 4px" }}>Carpeta madre de la empresa</h2>
      <p style={{ fontSize: 12.5, color: "var(--color-text-secondary)", margin: "0 0 12px" }}>
        Se elige <b>una sola vez</b>. Adentro va una carpeta por año («00. Año 2027») con los mismos nombres que la de 2026; ContaFlow encuentra solo la del año en curso
        (en enero también la del año anterior) y reconoce cada subcarpeta por su nombre.
      </p>
      <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "10px 0", borderTop: "0.5px solid var(--color-border)" }}>
        <FolderOpen size={18} color="var(--color-primary-text)" />
        <div style={{ flex: 1, fontSize: 13.5, fontWeight: 600 }}>Carpeta madre: <span style={{ fontWeight: 400 }}>{d?.madre ? d.madre.nombre : "sin elegir"}</span></div>
        {isAdmin && <button style={btn} onClick={onElegir} disabled={!conectado}>{d?.madre ? "Cambiar" : "Elegir carpeta"}</button>}
      </div>

      {d?.propuesta && !d.madre && (
        <div role="status" style={{ background: "var(--color-warning-light)", color: "var(--color-warning-text)", borderRadius: 8, padding: "10px 14px", fontSize: 13, margin: "6px 0 10px" }}>
          Hoy hay carpetas configuradas una por una. A partir de {d.propuesta.desde} ContaFlow propone como carpeta madre <b>«{d.propuesta.nombre}»</b>.
          Hasta que la confirmes se siguen usando las carpetas viejas.
          {isAdmin && <div style={{ marginTop: 8 }}><button style={btnP} onClick={() => post({ accion: "confirmar_propuesta" })}>Confirmar «{d.propuesta.nombre}» como carpeta madre</button></div>}
        </div>
      )}

      {cargando && <div style={{ padding: "8px 0", fontSize: 13, color: "var(--color-text-secondary)" }}><Loader2 size={14} className="animate-spin" /> Leyendo el Drive…</div>}
      {d?.error && <div role="alert" style={{ fontSize: 13, color: "var(--color-negative-text)", padding: "6px 0" }}>{d.error}</div>}

      {est && est.modo === "madre" && (
        <div style={{ marginTop: 6 }}>
          <div style={{ fontSize: 12.5, color: "var(--color-text-secondary)", marginBottom: 6 }}>
            Carpetas que ContaFlow detectó hoy ({est.hoy.fecha}): se revisan los años {est.aniosBuscados.join(" y ")}.
          </div>
          {est.avisos.filter(a => !a.startsWith("Todavía")).map(a => (
            <div key={a} role="alert" style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, color: "var(--color-negative-text)", fontWeight: 600, margin: "4px 0" }}><AlertTriangle size={14} /> {a}</div>
          ))}
          {est.anios.map(a => (
            <div key={a.anio} style={{ borderTop: "0.5px solid var(--color-border)", padding: "10px 0" }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, display: "flex", gap: 6, alignItems: "center" }}><CheckCircle2 size={14} color="var(--color-positive)" /> Año {a.anio}: <span style={{ fontWeight: 400 }}>{a.carpeta.nombre}</span></div>
              <table style={{ borderCollapse: "collapse", width: "100%", marginTop: 6, fontSize: 12.5 }}>
                <tbody>
                  {CLAVES.map(c => {
                    const s = a.subcarpetas[c];
                    return (
                      <tr key={c} style={{ borderTop: "0.5px solid var(--color-border)" }}>
                        <td style={{ padding: "4px 8px", width: 190, color: "var(--color-text-secondary)" }}>{ETIQUETA[c]}</td>
                        <td style={{ padding: "4px 8px" }}>{s ? <>{s.nombre}{s.origen === "manual" && <span style={{ marginLeft: 6, color: "var(--color-warning-text)" }}>(asignada a mano)</span>}</> : <span style={{ color: "var(--color-negative-text)" }}>no encontrada</span>}</td>
                        {isAdmin && (
                          <td style={{ padding: "4px 8px", textAlign: "right" }}>
                            <select aria-label={`Subcarpeta de ${ETIQUETA[c]} ${a.anio}`} value={s?.origen === "manual" ? s.id : ""} onFocus={() => verOpciones(a)}
                              onChange={e => post({ accion: "ajuste", anio: a.anio, clave: c, carpeta_id: e.target.value || null })}
                              style={{ padding: "4px 6px", borderRadius: 6, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", fontSize: 12 }}>
                              <option value="">Detectar por el nombre</option>
                              {(opciones[a.anio] || (s?.origen === "manual" ? [{ id: s.id, name: s.nombre }] : [])).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                            </select>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {a.noReconocidas.length > 0 && <div style={{ fontSize: 12.5, marginTop: 6, color: "var(--color-warning-text)" }}>No reconocidas (se ignoran): {a.noReconocidas.map(n => `«${n.nombre}»`).join(", ")}. Asignalas a mano arriba si corresponde.</div>}
            </div>
          ))}
        </div>
      )}
      {est && est.modo === "carpetas-viejas" && <div style={{ fontSize: 12.5, color: "var(--color-text-secondary)" }}>Carpetas viejas en uso: proveedores «{d?.viejas.proveedores.nombre || d?.viejas.proveedores.id || "—"}», comprobantes «{d?.viejas.comprobantes.nombre || d?.viejas.comprobantes.id || "—"}».</div>}
    </section>
  );
}
