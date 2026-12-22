export const TEMAS = ["claro", "oscuro", "auto"] as const;
export type Tema = (typeof TEMAS)[number];
export const CLAVE_TEMA = "contaflow-tema";

export function normalizarTema(valor: unknown): Tema {
  return TEMAS.includes(valor as Tema) ? (valor as Tema) : "claro";
}

/** Convierte la preferencia (claro / oscuro / auto) en el modo que se pinta. */
export function resolverTema(tema: Tema, sistemaOscuro: boolean): "claro" | "oscuro" {
  if (tema === "auto") return sistemaOscuro ? "oscuro" : "claro";
  return tema;
}

/**
 * Script que corre en el <head> antes del primer render, para que no haya
 * parpadeo: lee la preferencia guardada en el navegador y fija data-theme.
 */
export const SCRIPT_TEMA_INICIAL = `(function(){try{var t=localStorage.getItem('${CLAVE_TEMA}');if(t!=='oscuro'&&t!=='auto')t='claro';var o=t==='oscuro'||(t==='auto'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.setAttribute('data-theme',o?'oscuro':'claro');}catch(e){document.documentElement.setAttribute('data-theme','claro');}})();`;
