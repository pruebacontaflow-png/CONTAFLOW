"use client";

import { useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { Topbar } from "@/components/Topbar";
import { useTema } from "@/lib/tema/TemaProvider";
import type { Tema } from "@/lib/tema/tema";

/** Vista previa chica de cada opción. Usa colores propios (no el tema activo) para mostrar cómo se ve cada modo. */
const PALETAS = {
  claro: { fondo: "#f1f3f6", tarjeta: "#ffffff", linea: "#e5e7eb", texto: "#1a1a2e", barra: "#0f2340", acento: "#185fa5" },
  oscuro: { fondo: "#0d1b2e", tarjeta: "#152338", linea: "#1e3350", texto: "#e2e8f0", barra: "#08121f", acento: "#3b82f6" },
};

function Miniatura({ p }: { p: typeof PALETAS.claro }) {
  return (
    <div aria-hidden="true" style={{ display: "flex", width: "100%", height: "100%", background: p.fondo }}>
      <div style={{ width: "22%", background: p.barra }} />
      <div style={{ flex: 1, padding: "8px", display: "flex", flexDirection: "column", gap: "5px" }}>
        <div style={{ height: "6px", width: "45%", borderRadius: "3px", background: p.texto, opacity: 0.85 }} />
        <div style={{ background: p.tarjeta, border: `1px solid ${p.linea}`, borderRadius: "5px", padding: "5px", display: "flex", flexDirection: "column", gap: "4px" }}>
          <div style={{ height: "4px", width: "70%", borderRadius: "2px", background: p.texto, opacity: 0.55 }} />
          <div style={{ height: "4px", width: "50%", borderRadius: "2px", background: p.texto, opacity: 0.3 }} />
          <div style={{ height: "8px", width: "30%", borderRadius: "3px", background: p.acento, marginTop: "2px" }} />
        </div>
      </div>
    </div>
  );
}

const OPCIONES: { valor: Tema; titulo: string; detalle: string }[] = [
  { valor: "claro", titulo: "Claro", detalle: "Fondo claro, como se vio siempre el sistema." },
  { valor: "oscuro", titulo: "Oscuro", detalle: "Fondo oscuro, con el estilo del Dashboard Comercial." },
  { valor: "auto", titulo: "Automático", detalle: "Sigue la configuración de Windows o del navegador." },
];

/** Cada bloque de la pantalla es una sección. Para sumar más opciones, agregar otra entrada acá. */
function SeccionApariencia() {
  const { tema, resuelto, cambiarTema } = useTema();
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function elegir(t: Tema) {
    if (t === tema || guardando) return;
    setError("");
    setGuardando(true);
    try { await cambiarTema(t); }
    catch (e: any) { setError(e?.message || "No se pudo guardar la apariencia."); }
    finally { setGuardando(false); }
  }

  return (
    <section aria-labelledby="cfg-apariencia" style={{ background: "var(--color-card)", border: "0.5px solid var(--color-border)", borderRadius: "12px", padding: "20px 24px" }}>
      <h2 id="cfg-apariencia" style={{ fontSize: "16px", fontWeight: 600, margin: 0, color: "var(--color-text)" }}>Apariencia</h2>
      <p style={{ fontSize: "13px", color: "var(--color-text-secondary)", margin: "4px 0 16px" }}>
        Elegí cómo se ve ContaFlow. Se aplica al instante y queda guardado para tu usuario.
        Los PDF (órdenes de pago, retenciones, recibos, legajos) y los Excel siempre salen en claro.
      </p>
      <div role="radiogroup" aria-labelledby="cfg-apariencia" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px" }}>
        {OPCIONES.map(o => {
          const activa = tema === o.valor;
          return (
            <button
              key={o.valor}
              type="button"
              role="radio"
              aria-checked={activa}
              disabled={guardando}
              onClick={() => elegir(o.valor)}
              style={{
                textAlign: "left", padding: "10px", borderRadius: "10px", cursor: guardando ? "wait" : "pointer",
                background: "var(--color-card)", color: "var(--color-text)", fontFamily: "inherit",
                border: activa ? "2px solid var(--color-primary)" : "2px solid var(--color-border)",
              }}
            >
              <div style={{ height: "92px", borderRadius: "6px", overflow: "hidden", border: "1px solid var(--color-border)" }}>
                {o.valor === "auto" ? (
                  <div style={{ position: "relative", height: "100%" }}>
                    <Miniatura p={PALETAS.claro} />
                    <div style={{ position: "absolute", inset: 0, clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }}><Miniatura p={PALETAS.oscuro} /></div>
                  </div>
                ) : <Miniatura p={PALETAS[o.valor]} />}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "10px" }}>
                <span aria-hidden="true" style={{ width: "14px", height: "14px", borderRadius: "50%", flexShrink: 0, border: "2px solid var(--color-primary)", background: activa ? "var(--color-primary)" : "transparent", boxShadow: activa ? "inset 0 0 0 2px var(--color-card)" : "none" }} />
                <span style={{ fontSize: "14px", fontWeight: 600 }}>{o.titulo}</span>
              </div>
              <div style={{ fontSize: "12px", color: "var(--color-text-secondary)", margin: "4px 0 0 22px" }}>{o.detalle}</div>
            </button>
          );
        })}
      </div>
      {tema === "auto" && (
        <p style={{ fontSize: "12px", color: "var(--color-text-secondary)", margin: "12px 0 0" }}>
          Ahora se ve en modo {resuelto === "oscuro" ? "oscuro" : "claro"} porque así está configurado tu equipo.
        </p>
      )}
      <div role="status" aria-live="polite" style={{ minHeight: "20px", marginTop: "10px", fontSize: "13px", color: "var(--color-negative-text)" }}>{error}</div>
    </section>
  );
}

export default function ConfiguracionPage() {
  return (
    <AppLayout>
      <Topbar title="Configuración" />
      <div style={{ padding: "24px 28px", maxWidth: "900px", display: "flex", flexDirection: "column", gap: "18px" }}>
        <SeccionApariencia />
      </div>
    </AppLayout>
  );
}
