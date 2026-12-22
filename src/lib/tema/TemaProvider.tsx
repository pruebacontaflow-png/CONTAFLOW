"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { CLAVE_TEMA, normalizarTema, resolverTema, type Tema } from "./tema";

type Ctx = {
  /** Lo que eligió el usuario: claro, oscuro o auto. */
  tema: Tema;
  /** Lo que se está pintando ahora (auto ya resuelto). */
  resuelto: "claro" | "oscuro";
  /** Aplica al instante y guarda en la base. Lanza error si no pudo guardar. */
  cambiarTema: (t: Tema) => Promise<void>;
};

const TemaContext = createContext<Ctx>({ tema: "claro", resuelto: "claro", cambiarTema: async () => {} });
export const useTema = () => useContext(TemaContext);

const consultaOscuro = () => window.matchMedia("(prefers-color-scheme: dark)");

function leerCache(): Tema {
  try { return normalizarTema(localStorage.getItem(CLAVE_TEMA)); } catch { return "claro"; }
}
function guardarCache(t: Tema) {
  try { localStorage.setItem(CLAVE_TEMA, t); } catch { /* navegador sin almacenamiento */ }
}

export function TemaProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const idUsuario = (session?.user as any)?.id as string | undefined;
  const [tema, setTemaState] = useState<Tema>("claro");
  const [resuelto, setResuelto] = useState<"claro" | "oscuro">("claro");

  // Pinta el modo que corresponde a la preferencia.
  const aplicar = useCallback((t: Tema) => {
    const r = resolverTema(t, consultaOscuro().matches);
    document.documentElement.setAttribute("data-theme", r);
    setResuelto(r);
  }, []);

  // Al montar: toma lo guardado en el navegador (el <head> ya lo pintó sin parpadeo).
  useEffect(() => {
    const t = leerCache();
    setTemaState(t);
    aplicar(t);
  }, [aplicar]);

  // Con la sesión iniciada: la preferencia del usuario manda (cada usuario tiene la suya).
  useEffect(() => {
    if (status !== "authenticated" || !idUsuario) return;
    let activo = true;
    fetch("/api/usuario/tema")
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!activo || !d) return;
        const t = normalizarTema(d.tema);
        guardarCache(t);
        setTemaState(t);
        aplicar(t);
      })
      .catch(() => { /* sin conexión: queda lo guardado en el navegador */ });
    return () => { activo = false; };
  }, [status, idUsuario, aplicar]);

  // En automático, sigue los cambios de Windows o del navegador.
  useEffect(() => {
    if (tema !== "auto") return;
    const mq = consultaOscuro();
    const alCambiar = () => aplicar("auto");
    mq.addEventListener("change", alCambiar);
    return () => mq.removeEventListener("change", alCambiar);
  }, [tema, aplicar]);

  const cambiarTema = useCallback(async (nuevo: Tema) => {
    const anterior = tema;
    setTemaState(nuevo);
    guardarCache(nuevo);
    aplicar(nuevo);
    const resp = await fetch("/api/usuario/tema", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tema: nuevo }),
    }).catch(() => null);
    if (!resp || !resp.ok) {
      // No se pudo guardar: vuelve a lo anterior para no mostrar algo que no quedó guardado.
      setTemaState(anterior);
      guardarCache(anterior);
      aplicar(anterior);
      throw new Error("No se pudo guardar la apariencia. Probá de nuevo.");
    }
  }, [tema, aplicar]);

  const valor = useMemo(() => ({ tema, resuelto, cambiarTema }), [tema, resuelto, cambiarTema]);
  return <TemaContext.Provider value={valor}>{children}</TemaContext.Provider>;
}
