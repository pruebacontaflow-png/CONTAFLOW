"use client";

import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Send, Bot, User, Loader, Mic } from "lucide-react";
import { TarjetaCambio } from "./TarjetaCambio";

interface Message {
  role: "user" | "assistant";
  content: string;
  cambios?: any[];
  /** Avisos de falla: se muestran pero no se mandan al modelo */
  error?: boolean;
}

export function ChatBot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Hola, soy el asistente contable de ContaFlow. Podés preguntarme cosas como:\n• ¿Cuánto le debemos a [proveedor]?\n• ¿Qué facturas tenemos pendientes de cobro?\n• ¿Cuál es el saldo bancario?\n• ¿Qué vencimientos hay esta semana?\n\nTambién podés pedirme cambios (un vencimiento, un email, una gestión de cobranza, un presupuesto): los dejo en borrador y vos confirmás." },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [hayDictado, setHayDictado] = useState(false);
  const [escuchando, setEscuchando] = useState(false);
  const [avisoVoz, setAvisoVoz] = useState("");
  const vozRef = useRef<any>(null);
  const porAudio = useRef(false);

  useEffect(() => {
    const w = window as any;
    setHayDictado(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => vozRef.current?.abort?.();
  }, []);

  // El audio se pasa a texto en el navegador; el pedido se revisa antes de enviarlo
  const dictar = () => {
    if (escuchando) { vozRef.current?.stop(); return; }
    const w = window as any;
    const voz = new (w.SpeechRecognition || w.webkitSpeechRecognition)();
    voz.lang = "es-AR";
    voz.interimResults = false;
    voz.onresult = (e: any) => {
      const dicho = Array.from(e.results as any).map((r: any) => r[0].transcript).join(" ").trim();
      if (dicho) { porAudio.current = true; setInput(prev => (prev ? prev + " " : "") + dicho); }
    };
    voz.onerror = (e: any) => setAvisoVoz(e.error === "not-allowed" ? "El navegador no tiene permiso para usar el micrófono." : "No se pudo entender el audio. Probá de nuevo.");
    voz.onend = () => { setEscuchando(false); inputRef.current?.focus(); };
    vozRef.current = voz;
    setAvisoVoz("");
    setEscuchando(true);
    voz.start();
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 150);
  }, [open]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput("");
    const origen = porAudio.current ? "audio" : "texto";
    porAudio.current = false;
    const newMessages: Message[] = [...messages, { role: "user", content: text }];
    setMessages(newMessages);
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages.filter(m => !m.error).map(m => ({ role: m.role, content: m.content })), origen }),
      });
      const data = await res.json();
      setMessages(m => [...m, { role: "assistant", content: data.message || data.error || "Error al procesar la consulta.", cambios: data.cambios, error: !data.message }]);
    } catch {
      setMessages(m => [...m, { role: "assistant", content: "Error de conexión. Intentá de nuevo.", error: true }]);
    }
    setLoading(false);
  };

  return (
    <>
      {/* Botón flotante */}
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          position: "fixed", bottom: "24px", right: "24px", zIndex: 500,
          width: "52px", height: "52px", borderRadius: "50%",
          background: "var(--color-primary)", color: "white", border: "none",
          display: "flex", alignItems: "center", justifyContent: "center",
          cursor: "pointer", boxShadow: "0 4px 16px rgba(24,95,165,0.35)",
          transition: "transform 0.15s",
        }}
        title="Asistente contable"
      >
        {open ? <X size={22} /> : <MessageCircle size={22} />}
      </button>

      {/* Panel */}
      {open && (
        <div style={{
          position: "fixed", bottom: "84px", right: "24px", zIndex: 499,
          width: "380px", height: "520px",
          background: "var(--color-card)", borderRadius: "16px",
          border: "0.5px solid var(--color-border-strong)",
          boxShadow: "0 8px 32px var(--color-border-strong)",
          display: "flex", flexDirection: "column", overflow: "hidden",
        }}>
          {/* Header */}
          <div style={{ padding: "14px 18px", background: "var(--color-primary)", display: "flex", alignItems: "center", gap: "10px" }}>
            <Bot size={18} color="white" />
            <div>
              <div style={{ fontSize: "14px", fontWeight: "700", color: "white" }}>Asistente ContaFlow</div>
              <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.65)" }}>Consultas sobre datos reales</div>
            </div>
          </div>

          {/* Mensajes */}
          <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px", display: "flex", flexDirection: "column", gap: "12px" }}>
            {messages.map((m, i) => (
              <div key={i} style={{ display: "flex", gap: "8px", alignItems: "flex-start", flexDirection: m.role === "user" ? "row-reverse" : "row" }}>
                <div style={{
                  flexShrink: 0, width: "28px", height: "28px", borderRadius: "50%",
                  background: m.role === "user" ? "var(--color-primary)" : "var(--c-surface-2)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  {m.role === "user" ? <User size={14} color="white" /> : <Bot size={14} color="var(--color-text-secondary)" />}
                </div>
                <div style={{
                  maxWidth: "82%", padding: "10px 12px",
                  background: m.role === "user" ? "var(--color-primary)" : "var(--c-surface)",
                  color: m.role === "user" ? "white" : "var(--color-text)",
                  borderRadius: m.role === "user" ? "12px 4px 12px 12px" : "4px 12px 12px 12px",
                  fontSize: "13px", lineHeight: "1.5", whiteSpace: "pre-wrap", wordBreak: "break-word",
                }}>
                  {m.content}
                  {!!m.cambios?.length && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "8px", whiteSpace: "normal" }}>
                      {m.cambios.map(c => (
                        <TarjetaCambio key={c.id} cambio={c} onResuelto={nuevo => setMessages(lista => lista.map((x, j) => j !== i ? x : { ...x, cambios: x.cambios!.map(y => y.id === nuevo.id ? nuevo : y) }))} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <div style={{ width: "28px", height: "28px", borderRadius: "50%", background: "var(--c-surface-2)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Bot size={14} color="var(--color-text-secondary)" />
                </div>
                <div style={{ padding: "10px 12px", background: "var(--c-surface)", borderRadius: "4px 12px 12px 12px", display: "flex", gap: "4px", alignItems: "center" }}>
                  <Loader size={13} color="var(--c-text-muted)" style={{ animation: "spin 1s linear infinite" }} />
                  <span style={{ fontSize: "12px", color: "var(--c-text-muted)" }}>Consultando...</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {(escuchando || avisoVoz) && <div style={{ padding: "6px 14px", fontSize: "11px", color: escuchando ? "var(--color-primary-text)" : "var(--color-negative-text)" }}>{escuchando ? "Escuchando… hablá y revisá el texto antes de enviarlo." : avisoVoz}</div>}

          {/* Input */}
          <div style={{ padding: "12px 14px", borderTop: "0.5px solid var(--color-border)", display: "flex", gap: "8px" }}>
            <input
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && !e.shiftKey && send()}
              placeholder="Preguntá sobre proveedores, facturas, saldos..."
              disabled={loading}
              style={{ flex: 1, padding: "8px 12px", fontSize: "13px", borderRadius: "8px", border: "0.5px solid var(--c-line)", outline: "none", fontFamily: "inherit" }}
            />
            {hayDictado && (
              <button
                onClick={dictar}
                disabled={loading}
                title="Dictar (el navegador convierte el audio en texto)"
                style={{ width: "36px", height: "36px", borderRadius: "8px", background: escuchando ? "#dc2626" : "var(--color-card)", border: "0.5px solid var(--c-line)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
              >
                <Mic size={15} color={escuchando ? "white" : "var(--color-text-secondary)"} />
              </button>
            )}
            <button
              onClick={send}
              disabled={!input.trim() || loading}
              style={{
                width: "36px", height: "36px", borderRadius: "8px",
                background: input.trim() && !loading ? "var(--color-primary)" : "var(--c-line)",
                border: "none", cursor: input.trim() && !loading ? "pointer" : "not-allowed",
                display: "flex", alignItems: "center", justifyContent: "center",
                flexShrink: 0, transition: "background 0.15s",
              }}
            >
              <Send size={15} color={input.trim() && !loading ? "white" : "var(--c-text-muted)"} />
            </button>
          </div>
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </>
  );
}
