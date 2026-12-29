"use client";

import { useEffect, useState, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { AppLayout } from "@/components/AppLayout";
import { Topbar } from "@/components/Topbar";
import { Mail, Paperclip, RefreshCw, ChevronDown, ChevronRight } from "lucide-react";

interface M { id: number; tipo: string; destinatario: string; cc: string; asunto: string; cuerpo_html: string; adjuntos: string[]; modo: string; estado: string; detalle: string; proveedor: string | null; creado_en: string; actualizado_en: string | null }

const TIPOS: Record<string, string> = { aviso_pago: "Aviso de pago", solicitud_factura: "Solicitud de factura", reclamo: "Reclamo", retenciones_sole: "Retenciones a Sole", respuesta_colaborador: "Respuesta a colaborador" };
const ESTADOS: Record<string, { t: string; c: string; bg: string }> = {
  pendiente: { t: "Pendiente", c: "var(--color-warning-text)", bg: "var(--color-warning-light)" },
  borrador_creado: { t: "Borrador creado", c: "var(--color-primary-text)", bg: "var(--color-primary-light)" },
  enviado: { t: "Enviado", c: "var(--color-positive-text)", bg: "var(--color-positive-light)" },
  error: { t: "Error", c: "var(--color-negative-text)", bg: "var(--color-negative-light)" },
  falta_email: { t: "Falta el email", c: "var(--color-negative-text)", bg: "var(--color-negative-light)" },
  descartado: { t: "Descartado", c: "var(--color-text-secondary)", bg: "var(--color-border)" },
};
const btn: React.CSSProperties = { padding: "5px 11px", borderRadius: 7, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", fontSize: 12, cursor: "pointer" };

export default function MailsAEnviarPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [mails, setMails] = useState<M[]>([]);
  const [resumen, setResumen] = useState<{ estado: string; n: number }[]>([]);
  const [estado, setEstado] = useState("");
  const [tipo, setTipo] = useState("");
  const [abierto, setAbierto] = useState<number | null>(null);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [cargando, setCargando] = useState(true);
  const admin = (session?.user as any)?.role === "admin";

  const cargar = useCallback(async () => {
    setCargando(true);
    const r = await fetch(`/api/mails/lista?estado=${estado}&tipo=${tipo}`);
    if (r.ok) { const d = await r.json(); setMails(d.mails); setResumen(d.resumen); }
    setCargando(false);
  }, [estado, tipo]);

  useEffect(() => {
    if (status === "loading") return;
    if (!session) { router.push("/login"); return; }
    cargar();
  }, [status, session, router, cargar]);

  const accion = async (id: number, a: string, extra: object = {}) => {
    const r = await fetch("/api/mails/lista", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, accion: a, ...extra }) });
    const d = await r.json().catch(() => ({}));
    setMsg(r.ok ? "" : d.error || "No se pudo hacer");
    cargar();
  };

  const n = (e: string) => resumen.find(x => x.estado === e)?.n || 0;

  return (
    <AppLayout>
      <Topbar title="Mails a enviar" />
      <div style={{ padding: "24px 28px", maxWidth: 1060, display: "flex", flexDirection: "column", gap: 14 }}>
        <p style={{ fontSize: 13, color: "var(--color-text-secondary)", margin: 0 }}>
          ContaFlow arma los mails; <b>n8n solo los toma de acá</b> y los deja como borrador en Gmail o los envía, según el modo de cada tarea (Configuración → Google Drive y tareas). Los textos son los de siempre y van con la firma de Rocio Spina.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          {Object.entries(ESTADOS).map(([k, v]) => (
            <button key={k} onClick={() => setEstado(estado === k ? "" : k)} aria-pressed={estado === k}
              style={{ ...btn, background: estado === k ? v.bg : "var(--color-card)", color: estado === k ? v.c : "var(--color-text)", fontWeight: estado === k ? 700 : 400 }}>
              {v.t} · {n(k)}
            </button>
          ))}
          <select value={tipo} onChange={e => setTipo(e.target.value)} aria-label="Tipo de mail" style={{ ...btn, padding: "5px 8px" }}>
            <option value="">Todos los tipos</option>
            {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button style={btn} onClick={cargar} aria-label="Actualizar"><RefreshCw size={13} /></button>
        </div>
        {msg && <div role="alert" style={{ color: "var(--color-negative-text)", fontSize: 13 }}>{msg}</div>}

        {cargando ? <div style={{ color: "var(--color-text-secondary)" }}>Cargando…</div> : mails.length === 0 ? (
          <div style={{ padding: 50, textAlign: "center", color: "var(--color-text-secondary)" }}><Mail size={32} style={{ display: "block", margin: "0 auto 10px" }} />No hay mails {estado ? "en ese estado" : "todavía"}.</div>
        ) : mails.map(m => {
          const e = ESTADOS[m.estado] || ESTADOS.pendiente;
          return (
            <div key={m.id} style={{ background: "var(--color-card)", border: "0.5px solid var(--color-border)", borderRadius: 10 }}>
              <button onClick={() => { setAbierto(abierto === m.id ? null : m.id); setEmail(""); }} aria-expanded={abierto === m.id}
                style={{ all: "unset", display: "flex", gap: 12, alignItems: "center", padding: "12px 16px", width: "100%", boxSizing: "border-box", cursor: "pointer" }}>
                {abierto === m.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <span style={{ fontSize: 11.5, fontWeight: 700, padding: "2px 9px", borderRadius: 10, background: e.bg, color: e.c, minWidth: 90, textAlign: "center" }}>{e.t}</span>
                <span style={{ fontSize: 13, fontWeight: 600, minWidth: 150 }}>{TIPOS[m.tipo] || m.tipo}</span>
                <span style={{ fontSize: 13, flex: 1 }}>{m.destinatario || <i style={{ color: "var(--color-negative-text)" }}>sin destinatario</i>}{m.proveedor ? ` · ${m.proveedor}` : ""}</span>
                <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>{m.modo === "envio" ? "Se envía" : "Borrador"}</span>
                {m.adjuntos.length > 0 && <span style={{ fontSize: 12, display: "inline-flex", gap: 3, alignItems: "center", color: "var(--color-text-secondary)" }}><Paperclip size={12} />{m.adjuntos.length}</span>}
              </button>
              {abierto === m.id && (
                <div style={{ padding: "0 16px 16px 42px", fontSize: 13 }}>
                  <div><b>Asunto:</b> {m.asunto}</div>
                  {m.cc && <div><b>Con copia:</b> {m.cc}</div>}
                  {m.adjuntos.length > 0 && <div style={{ marginTop: 4 }}><b>Adjuntos:</b><ul style={{ margin: "2px 0 0 18px", padding: 0, fontSize: 12, color: "var(--color-text-secondary)", wordBreak: "break-all" }}>{m.adjuntos.map(a => <li key={a}>{a}</li>)}</ul></div>}
                  {m.detalle && <div style={{ marginTop: 6, color: "var(--color-negative-text)" }}>{m.detalle}</div>}
                  <div style={{ marginTop: 10, border: "0.5px solid var(--color-border)", borderRadius: 8, padding: "10px 14px", background: "#fff", color: "#111" }} dangerouslySetInnerHTML={{ __html: m.cuerpo_html }} />
                  {admin && (
                    <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      {m.estado === "falta_email" && (
                        <>
                          <input value={email} onChange={x => setEmail(x.target.value)} placeholder="email del proveedor" aria-label="Email del destinatario" style={{ ...btn, width: 240, cursor: "text" }} />
                          <button style={btn} disabled={!email} onClick={() => accion(m.id, "destinatario", { destinatario: email })}>Guardar email</button>
                        </>
                      )}
                      {["pendiente", "falta_email"].includes(m.estado) && <button style={btn} onClick={() => accion(m.id, m.modo === "envio" ? "modo_borrador" : "modo_envio")}>Pasar a {m.modo === "envio" ? "borrador" : "envío directo"}</button>}
                      {["pendiente", "falta_email", "error"].includes(m.estado) && <button style={btn} onClick={() => accion(m.id, "descartar")}>Descartar</button>}
                      {["error", "descartado"].includes(m.estado) && <button style={btn} onClick={() => accion(m.id, "reintentar")}>Volver a pendiente</button>}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </AppLayout>
  );
}
