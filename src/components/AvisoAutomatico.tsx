"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Inbox, X, AlertTriangle, CheckCircle2 } from "lucide-react";

interface Corrida { id: number; clave: string; inicio: string; disparo: string; estado: string; cargadas: number; a_bandeja: number; duplicados: number; errores: number; resumen: string }
interface SinRevisar { id: number; tipo_comprobante: string; punto_venta: string; numero: string; fecha_emision: string; importe_total: number; pdf_path: string; proveedor: string | null }
interface Aviso { avisos_drive?: string[]; documentos_drive?: number; corridas: Corrida[]; bandeja: number; comprobantes_sin_vincular: number; sin_revisar: SinRevisar[] }

const NOMBRE: Record<string, string> = { drive_facturas: "Facturas de proveedores", drive_comprobantes: "Comprobantes de pago", drive_documentos: "Ventas, impuestos y legal" };
const fmt = (s: string) => new Date(s.replace(" ", "T")).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Resumen de lo que cargó solo ContaFlow desde el Drive: cuántas entraron, cuántas quedaron en la Bandeja y por qué. */
export function AvisoAutomatico() {
  const { data: session } = useSession();
  const rol = (session?.user as any)?.role;
  const [a, setA] = useState<Aviso | null>(null);
  const [ver, setVer] = useState(false);

  useEffect(() => {
    if (!["admin", "contador"].includes(rol)) return;
    fetch("/api/automatico/aviso").then(r => r.ok ? r.json() : null).then(setA).catch(() => {});
  }, [rol]);

  if (!a || !["admin", "contador"].includes(rol)) return null;
  const hay = a.corridas.length > 0;
  const avisosDrive = a.avisos_drive || [];
  if (!hay && !a.bandeja && !a.comprobantes_sin_vincular && !a.sin_revisar.length && !avisosDrive.length && !a.documentos_drive) return null;
  const cerrar = async () => { await fetch("/api/automatico/aviso", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: "todas" }) }); setA({ ...a, corridas: [] }); };
  const problema = a.corridas.some(c => c.estado === "error") || avisosDrive.length > 0;

  return (
    <section aria-label="Resumen de la sincronización con el Drive" style={{ background: "var(--color-card)", border: "0.5px solid var(--color-border)", borderLeft: `4px solid ${problema ? "var(--color-negative)" : "var(--color-primary)"}`, borderRadius: 12, padding: "14px 18px", marginBottom: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 14, fontWeight: 600, display: "flex", gap: 8, alignItems: "center" }}>
          {problema ? <AlertTriangle size={16} color="var(--color-negative-text)" /> : <CheckCircle2 size={16} color="var(--color-positive-text)" />}
          Lo que entró solo desde el Drive
        </div>
        {hay && <button onClick={cerrar} aria-label="Marcar como visto" style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--color-text-secondary)", fontSize: 12, display: "flex", gap: 4, alignItems: "center" }}><X size={14} /> Marcar como visto</button>}
      </div>
      {avisosDrive.map(m => (
        <div key={m} role="alert" style={{ fontSize: 13, marginTop: 8, fontWeight: 600, color: "var(--color-negative-text)" }}>{m}. Mientras tanto ContaFlow sigue con la carpeta del año anterior; creala en el Drive (mismos nombres que el año pasado, cambiando solo el año).</div>
      ))}
      {a.corridas.map(c => (
        <div key={c.id} style={{ fontSize: 13, marginTop: 8, color: "var(--color-text)" }}>
          <span style={{ color: "var(--color-text-secondary)" }}>{fmt(c.inicio)} · {NOMBRE[c.clave] || c.clave} ({c.disparo}):</span> {c.resumen}
        </div>
      ))}
      <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 10, fontSize: 13 }}>
        {a.bandeja > 0 && <Link href="/bandeja" style={{ display: "inline-flex", gap: 6, alignItems: "center", color: "var(--color-primary-text)", fontWeight: 600 }}><Inbox size={14} /> {a.bandeja} en la Bandeja de revisión</Link>}
        {(a.documentos_drive || 0) > 0 && <Link href="/bandeja" style={{ color: "var(--color-primary-text)", fontWeight: 600 }}>{a.documentos_drive} documentos del Drive para confirmar (ventas, impuestos, legal)</Link>}
        {a.comprobantes_sin_vincular > 0 && <Link href="/bandeja" style={{ color: "var(--color-primary-text)", fontWeight: 600 }}>{a.comprobantes_sin_vincular} comprobantes de pago sin vincular</Link>}
        {a.sin_revisar.length > 0 && <button onClick={() => setVer(v => !v)} aria-expanded={ver} style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--color-primary-text)", fontWeight: 600, fontSize: 13, padding: 0 }}>{a.sin_revisar.length} cargadas automáticamente, sin revisar {ver ? "▲" : "▼"}</button>}
      </div>
      {ver && (
        <div style={{ marginTop: 10, borderTop: "0.5px solid var(--color-border)" }}>
          {a.sin_revisar.map(f => (
            <div key={f.id} style={{ display: "flex", gap: 12, alignItems: "center", padding: "6px 0", fontSize: 12.5, borderBottom: "0.5px solid var(--color-border)" }}>
              <span style={{ flex: 1 }}><b>{f.proveedor || "—"}</b> · {f.tipo_comprobante} {f.punto_venta}-{f.numero} · {f.fecha_emision} · {Number(f.importe_total).toLocaleString("es-AR", { style: "currency", currency: "ARS" })}</span>
              {f.pdf_path && <a href={`/api/pdf/${f.pdf_path.replace(/^facturas-pdf\//, "").split("/").map(encodeURIComponent).join("/")}`} target="_blank" rel="noreferrer" style={{ color: "var(--color-primary-text)" }}>Ver PDF</a>}
              <button onClick={async () => { await fetch("/api/automatico/aviso", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revisada: f.id }) }); setA({ ...a, sin_revisar: a.sin_revisar.filter(x => x.id !== f.id) }); }} style={{ padding: "3px 10px", borderRadius: 6, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", cursor: "pointer", fontSize: 12 }}>Marcar revisada</button>
            </div>
          ))}
          <button onClick={async () => { await fetch("/api/automatico/aviso", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revisada: "todas" }) }); setA({ ...a, sin_revisar: [] }); setVer(false); }} style={{ marginTop: 8, padding: "4px 12px", borderRadius: 6, border: "none", background: "var(--color-primary)", color: "#fff", cursor: "pointer", fontSize: 12 }}>Marcar todas como revisadas</button>
        </div>
      )}
    </section>
  );
}
