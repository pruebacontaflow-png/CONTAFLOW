"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";

interface Item { id: number; categoria: "ventas" | "impuestos" | "legal"; anio: number; nombre: string; carpeta: string; drive_url: string; modificado: string; motivo: string; propuesta: string }
interface Cand { tipo: string; id: number; descripcion: string }

const btn: React.CSSProperties = { padding: "6px 12px", borderRadius: 8, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", fontSize: 12.5, cursor: "pointer" };
const btnP: React.CSSProperties = { ...btn, background: "var(--color-primary)", color: "#fff", border: "none" };
const campo: React.CSSProperties = { padding: "5px 8px", borderRadius: 6, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", fontSize: 12.5 };
const CAT: Record<string, string> = { ventas: "Facturación y ventas", impuestos: "Impuestos y contabilidad", legal: "Legal y societario" };

/** Documentos de la carpeta del año (ventas, impuestos, legal) que esperan que una persona confirme a dónde van. Nunca se cargan solos. */
export function DocumentosDrive({ onChange, onAviso }: { onChange: () => void; onAviso: (m: string) => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [cargado, setCargado] = useState(false);
  const [tipos, setTipos] = useState<string[]>([]);
  const [abierto, setAbierto] = useState<number | null>(null);
  const [cands, setCands] = useState<Cand[]>([]);
  const [sel, setSel] = useState("");
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState("");
  const [fecha, setFecha] = useState("");
  const [busy, setBusy] = useState(false);

  const cargar = useCallback(async () => {
    const d = await fetch("/api/documentos-drive").then(r => r.json()).catch(() => null);
    if (d?.items) { setItems(d.items); setTipos(d.tipos_legajo || []); }
    setCargado(true);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const buscar = async (id: number, texto = "") => {
    const r = await fetch(`/api/documentos-drive?candidatas=${id}&q=${encodeURIComponent(texto)}`); const d = await r.json();
    setCands(Array.isArray(d) ? d : []); setSel(Array.isArray(d) && d.length === 1 ? `${d[0].tipo}:${d[0].id}` : "");
  };
  const abrir = (it: Item) => {
    if (abierto === it.id) { setAbierto(null); return; }
    setAbierto(it.id); setCands([]); setSel(""); setQ("");
    const p = (() => { try { return JSON.parse(it.propuesta || "{}"); } catch { return {}; } })();
    setTipo(p.tipo || ""); setFecha((it.modificado || "").slice(0, 10));
    if (it.categoria !== "legal") buscar(it.id);
  };
  const enviar = async (it: Item, accion: "confirmar" | "descartar") => {
    setBusy(true);
    const [dt, di] = sel.split(":");
    const body: any = { id: it.id, accion };
    if (accion === "confirmar") Object.assign(body, it.categoria === "legal" ? { tipo, fecha } : { destino_tipo: dt, destino_id: Number(di) });
    else body.motivo = prompt("Motivo (opcional)") || "";
    const r = await fetch("/api/documentos-drive", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({})); setBusy(false);
    if (!r.ok) { onAviso(d.error || "No se pudo guardar"); return; }
    onAviso(d.aviso || "Descartado"); setAbierto(null); cargar(); onChange();
  };

  if (!cargado) return <div style={{ padding: 40, textAlign: "center", color: "var(--color-text-secondary)" }}>Cargando…</div>;
  if (!items.length) return <div style={{ padding: 40, textAlign: "center", color: "var(--color-text-secondary)", fontSize: 14 }}>No hay documentos del Drive para confirmar.</div>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ fontSize: 12.5, color: "var(--color-text-secondary)" }}>Archivos de Facturación y Ventas, Impuestos y Legal que ContaFlow no pudo (o no debe) vincular solo. Confirmá a dónde va cada uno; nada se carga sin tu OK.</div>
      {items.map(it => (
        <div key={it.id} style={{ border: "0.5px solid var(--color-border)", borderRadius: 10, background: "var(--color-card)", padding: "10px 14px" }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>{it.nombre} {it.drive_url && <a href={it.drive_url} target="_blank" rel="noreferrer" aria-label="Abrir en el Drive"><ExternalLink size={12} /></a>}</div>
              <div style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>{CAT[it.categoria]} · {it.carpeta}</div>
              <div style={{ fontSize: 12.5, marginTop: 2 }}>{it.motivo}</div>
            </div>
            <button style={btn} onClick={() => abrir(it)}>{abierto === it.id ? "Cerrar" : "Resolver"}</button>
          </div>
          {abierto === it.id && (
            <div style={{ marginTop: 10, borderTop: "0.5px solid var(--color-border)", paddingTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
              {it.categoria === "legal" ? (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <label style={{ fontSize: 12.5 }}>Tipo <select value={tipo} onChange={e => setTipo(e.target.value)} style={campo}><option value="">Elegir…</option>{tipos.map(t => <option key={t}>{t}</option>)}</select></label>
                  <label style={{ fontSize: 12.5 }}>Fecha del documento <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} style={campo} /></label>
                </div>
              ) : (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <select value={sel} onChange={e => setSel(e.target.value)} aria-label="Destino" style={{ ...campo, minWidth: 360 }}>
                    <option value="">{cands.length ? "Elegir destino…" : "Sin candidatos: buscá a mano"}</option>
                    {cands.map(c => <option key={c.tipo + c.id} value={`${c.tipo}:${c.id}`}>{c.descripcion}</option>)}
                  </select>
                  <input value={q} onChange={e => setQ(e.target.value)} placeholder={it.categoria === "ventas" ? "N.º de factura" : "Impuesto o período"} style={campo} aria-label="Buscar destino" />
                  <button style={btn} onClick={() => buscar(it.id, q)}>Buscar</button>
                </div>
              )}
              <div style={{ display: "flex", gap: 8 }}>
                <button style={btnP} disabled={busy || (it.categoria === "legal" ? !tipo || !fecha : !sel)} onClick={() => enviar(it, "confirmar")}>{it.categoria === "legal" ? "Sumar al Legajo" : "Vincular"}</button>
                <button style={btn} disabled={busy} onClick={() => enviar(it, "descartar")}>Descartar</button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
