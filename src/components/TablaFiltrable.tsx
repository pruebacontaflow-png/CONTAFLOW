"use client";

/**
 * Tabla con filtros en los títulos de cada columna, como en Excel (Etapa 11, bloque 6).
 *
 *  - Cada columna tiene un botón ▾ que abre un panel con: orden, rango (fechas o importes), buscador y lista de valores con tildes.
 *  - Se pueden filtrar varias columnas a la vez (se combinan con "y"). La lista de valores de una columna se arma con las filas que
 *    dejan pasar los filtros de las OTRAS columnas, igual que Excel.
 *  - El botón "Quitar filtros" borra todos de una vez. Muestra cuántas filas se ven de cuántas hay.
 *  - Con muchas filas se pagina (por defecto 200 por página) para que la pantalla siga ágil.
 *  - `pie` recibe las filas que pasan los filtros, para mostrar totales que acompañen el filtro.
 */

import { Fragment, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Filter } from "lucide-react";
import { formatDate } from "@/lib/utils";

export type TipoColumna = "texto" | "numero" | "fecha";
export type Columna<T> = {
  key: string;
  titulo: string;
  tipo?: TipoColumna;
  /** Valor para filtrar y ordenar (fechas como AAAA-MM-DD). */
  valor?: (f: T) => string | number | null | undefined;
  /** Cómo se dibuja la celda (por defecto, el valor). */
  render?: (f: T) => ReactNode;
  /** Cómo se muestra un valor en la lista del filtro. */
  etiqueta?: (v: string) => string;
  align?: "left" | "right" | "center";
  /** false = columna sin filtro (por ejemplo, botones o la flecha de expandir). */
  filtrable?: boolean;
  cellStyle?: React.CSSProperties;
  ancho?: number | string;
};

type Filtro = { valores?: Set<string>; desde?: string; hasta?: string };
type Orden = { key: string; dir: 1 | -1 } | null;

const num = (v: unknown) => (typeof v === "number" ? v : Number(String(v ?? "").replace(",", ".")));
const vacio = (v: unknown) => v === null || v === undefined || v === "";
const claveDe = (v: unknown) => (vacio(v) ? "" : String(v));

function etiquetaPorDefecto(tipo: TipoColumna, v: string): string {
  if (v === "") return "(Vacías)";
  if (tipo === "fecha") return formatDate(v);
  if (tipo === "numero") return num(v).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v;
}

function pasa<T>(f: T, c: Columna<T>, fl: Filtro | undefined): boolean {
  if (!fl) return true;
  const v = c.valor ? c.valor(f) : undefined;
  if (fl.valores && !fl.valores.has(claveDe(v))) return false;
  if (fl.desde || fl.hasta) {
    if (vacio(v)) return false;
    if (c.tipo === "numero") {
      const n = num(v);
      if (fl.desde !== undefined && fl.desde !== "" && n < num(fl.desde)) return false;
      if (fl.hasta !== undefined && fl.hasta !== "" && n > num(fl.hasta)) return false;
    } else {
      const s = String(v).slice(0, 10);
      if (fl.desde && s < fl.desde) return false;
      if (fl.hasta && s > fl.hasta) return false;
    }
  }
  return true;
}

const hayFiltro = (fl?: Filtro) => !!fl && (!!fl.valores || !!fl.desde || !!fl.hasta);

export function TablaFiltrable<T>({
  columnas, filas, rowKey, vacio: textoVacio = "Sin datos", filaExtra, onFilaClick, pie, onFiltradas, porPagina = 200, className = "data-table", resumen = true,
}: {
  columnas: Columna<T>[];
  filas: T[];
  rowKey: (f: T) => string | number;
  vacio?: string;
  /** Fila adicional debajo de una fila (por ejemplo, el detalle desplegado). Debe devolver un <tr> o null. */
  filaExtra?: (f: T, columnasTotal: number) => ReactNode;
  onFilaClick?: (f: T) => void;
  /** Filas de pie (<tr>) calculadas con lo que pasa los filtros. */
  pie?: (filtradas: T[], columnasTotal: number) => ReactNode;
  onFiltradas?: (filtradas: T[]) => void;
  porPagina?: number;
  className?: string;
  resumen?: boolean;
}) {
  const [filtros, setFiltros] = useState<Record<string, Filtro>>({});
  const [orden, setOrden] = useState<Orden>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [pagina, setPagina] = useState(0);

  const activos = columnas.filter(c => hayFiltro(filtros[c.key])).length;

  // `columnas` suele armarse en cada render del padre: se lee por ref para que `filtradas` solo cambie con los datos, los filtros o el orden
  const columnasRef = useRef(columnas);
  columnasRef.current = columnas;
  const filtradas = useMemo(() => {
    const columnas = columnasRef.current;
    let r = filas.filter(f => columnas.every(c => pasa(f, c, filtros[c.key])));
    if (orden) {
      const c = columnas.find(x => x.key === orden.key);
      if (c?.valor) {
        const esNum = c.tipo === "numero";
        r = [...r].sort((a, b) => {
          const x = c.valor!(a), y = c.valor!(b);
          if (vacio(x) && vacio(y)) return 0;
          if (vacio(x)) return 1;
          if (vacio(y)) return -1;
          const d = esNum ? num(x) - num(y) : String(x).localeCompare(String(y), "es", { numeric: true, sensitivity: "base" });
          return d * orden.dir;
        });
      }
    }
    return r;
  }, [filas, filtros, orden]);

  // Solo avisa cuando cambia el contenido (no la identidad del arreglo): si el padre guarda lo avisado en su estado, no puede entrar en bucle
  const avisadas = useRef<T[] | null>(null);
  useEffect(() => {
    const a = avisadas.current;
    if (a && a.length === filtradas.length && a.every((x, i) => x === filtradas[i])) return;
    avisadas.current = filtradas;
    onFiltradas?.(filtradas);
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [filtradas]);
  // Al cambiar los datos o los filtros se vuelve a la primera página
  useEffect(() => { setPagina(0); }, [filas, filtros, orden]);

  const paginas = Math.max(1, Math.ceil(filtradas.length / porPagina));
  const visibles = filtradas.slice(pagina * porPagina, (pagina + 1) * porPagina);
  const total = columnas.length;

  const quitarTodos = () => { setFiltros({}); setOrden(null); setAbierta(null); };
  const ponerFiltro = (key: string, fl: Filtro | undefined) =>
    setFiltros(prev => { const n = { ...prev }; if (hayFiltro(fl)) n[key] = fl!; else delete n[key]; return n; });
  const alternarOrden = (key: string, dir?: 1 | -1) =>
    setOrden(o => (dir ? { key, dir } : o?.key !== key ? { key, dir: 1 } : o.dir === 1 ? { key, dir: -1 } : null));

  return (
    <div>
      {resumen && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 4px", fontSize: 12, color: "var(--c-text-muted)", flexWrap: "wrap" }}>
          <span aria-live="polite">
            {activos > 0 || filtradas.length !== filas.length ? <>Mostrando <strong>{filtradas.length}</strong> de {filas.length}</> : <>{filas.length} {filas.length === 1 ? "fila" : "filas"}</>}
            {activos > 0 && <> · {activos} {activos === 1 ? "filtro activo" : "filtros activos"}</>}
          </span>
          <button type="button" onClick={quitarTodos} disabled={activos === 0 && !orden}
            style={{ fontSize: 12, padding: "3px 10px", borderRadius: 6, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--c-text-2)", cursor: activos || orden ? "pointer" : "default", opacity: activos || orden ? 1 : 0.5 }}>
            Quitar filtros
          </button>
        </div>
      )}
      <table className={className}>
        <thead>
          <tr>
            {columnas.map(c => {
              const activo = hayFiltro(filtros[c.key]);
              const ord = orden?.key === c.key ? orden.dir : 0;
              const filtrable = c.filtrable !== false && !!c.valor;
              return (
                <th key={c.key} scope="col" aria-sort={ord === 1 ? "ascending" : ord === -1 ? "descending" : undefined}
                  style={{ textAlign: c.align ?? "left", whiteSpace: "nowrap", width: c.ancho, position: "relative" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, flexDirection: c.align === "right" ? "row-reverse" : "row" }}>
                    {c.valor && c.filtrable !== false ? (
                      <button type="button" onClick={() => alternarOrden(c.key)} title="Ordenar" style={{ all: "unset", cursor: "pointer", fontWeight: "inherit" }}>
                        {c.titulo}{ord === 1 ? " ▲" : ord === -1 ? " ▼" : ""}
                      </button>
                    ) : c.titulo}
                    {filtrable && (
                      <BotonFiltro activo={activo} abierto={abierta === c.key} titulo={c.titulo} onClick={() => setAbierta(abierta === c.key ? null : c.key)}>
                        {abierta === c.key && (
                          <PanelFiltro columna={c} columnas={columnas} filas={filas} filtros={filtros} actual={filtros[c.key]} orden={orden}
                            onAplicar={fl => { ponerFiltro(c.key, fl); setAbierta(null); }}
                            onOrden={dir => { alternarOrden(c.key, dir); setAbierta(null); }}
                            onCerrar={() => setAbierta(null)} />
                        )}
                      </BotonFiltro>
                    )}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {visibles.length === 0 ? (
            <tr><td colSpan={total} style={{ textAlign: "center", padding: 32, color: "var(--c-text-muted)" }}>{filas.length === 0 ? textoVacio : "Ninguna fila cumple los filtros"}</td></tr>
          ) : visibles.map(f => (
            <Fragment key={rowKey(f)}>
              <tr onClick={onFilaClick ? () => onFilaClick(f) : undefined} style={onFilaClick ? { cursor: "pointer" } : undefined}>
                {columnas.map(c => (
                  <td key={c.key} style={{ textAlign: c.align ?? "left", ...c.cellStyle }}>
                    {c.render ? c.render(f) : (() => { const v = c.valor?.(f); return vacio(v) ? "" : c.tipo === "fecha" ? formatDate(String(v)) : String(v); })()}
                  </td>
                ))}
              </tr>
              {filaExtra?.(f, total)}
            </Fragment>
          ))}
        </tbody>
        {pie && filas.length > 0 && <tfoot>{pie(filtradas, total)}</tfoot>}
      </table>
      {paginas > 1 && (
        <div style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "flex-end", padding: "10px 4px", fontSize: 12 }}>
          <button type="button" disabled={pagina === 0} onClick={() => setPagina(p => p - 1)} style={btnPag}>‹ Anterior</button>
          <span>Página {pagina + 1} de {paginas}</span>
          <button type="button" disabled={pagina >= paginas - 1} onClick={() => setPagina(p => p + 1)} style={btnPag}>Siguiente ›</button>
        </div>
      )}
    </div>
  );
}

const btnPag: React.CSSProperties = { fontSize: 12, padding: "4px 10px", borderRadius: 6, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--c-text-2)", cursor: "pointer" };

function BotonFiltro({ activo, abierto, titulo, onClick, children }: { activo: boolean; abierto: boolean; titulo: string; onClick: () => void; children: ReactNode }) {
  return (
    <span style={{ position: "relative", display: "inline-flex" }}>
      <button type="button" aria-label={`Filtrar ${titulo}`} aria-haspopup="dialog" aria-expanded={abierto} aria-pressed={activo} onClick={onClick}
        style={{ all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", padding: "1px 3px", borderRadius: 4,
          color: activo ? "var(--color-primary-text)" : "var(--c-text-muted)", background: activo ? "var(--color-primary-light)" : "transparent" }}>
        {activo ? <Filter size={12} fill="currentColor" /> : <ChevronDown size={13} />}
      </button>
      {children}
    </span>
  );
}

/** Panel del filtro de una columna. Se posiciona fijo para no quedar cortado por el contenedor de la tabla. */
function PanelFiltro<T>({ columna: c, columnas, filas, filtros, actual, orden, onAplicar, onOrden, onCerrar }: {
  columna: Columna<T>; columnas: Columna<T>[]; filas: T[]; filtros: Record<string, Filtro>; actual?: Filtro; orden: Orden;
  onAplicar: (f: Filtro | undefined) => void; onOrden: (dir: 1 | -1) => void; onCerrar: () => void;
}) {
  const tipo = c.tipo ?? "texto";
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [buscar, setBuscar] = useState("");
  const [desde, setDesde] = useState(actual?.desde ?? "");
  const [hasta, setHasta] = useState(actual?.hasta ?? "");

  // Valores disponibles: filas que pasan los filtros de las OTRAS columnas (como Excel)
  const lista = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const f of filas) {
      if (columnas.every(col => col.key === c.key || pasa(f, col, filtros[col.key]))) {
        const k = claveDe(c.valor?.(f));
        cuenta.set(k, (cuenta.get(k) ?? 0) + 1);
      }
    }
    const claves = Array.from(cuenta.keys());
    claves.sort((a, b) => (a === "" ? 1 : b === "" ? -1 : tipo === "numero" ? num(a) - num(b) : a.localeCompare(b, "es", { numeric: true, sensitivity: "base" })));
    return { claves, cuenta };
  }, [filas, columnas, filtros, c, tipo]);

  const [marcados, setMarcados] = useState<Set<string>>(() => new Set(actual?.valores ?? lista.claves));

  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const ancho = 300;
    setPos({ top: Math.min(r.bottom + 4, window.innerHeight - 380 > 0 ? window.innerHeight - 380 : 8), left: Math.max(8, Math.min(r.left, window.innerWidth - ancho - 12)) });
  }, []);
  useEffect(() => {
    const fuera = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.("[aria-haspopup='dialog']")) onCerrar(); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    document.addEventListener("mousedown", fuera); document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", tecla); };
  }, [onCerrar]);

  const etiqueta = (k: string) => (c.etiqueta && k !== "" ? c.etiqueta(k) : etiquetaPorDefecto(tipo, k));
  const q = buscar.trim().toLowerCase();
  const mostrados = lista.claves.filter(k => !q || etiqueta(k).toLowerCase().includes(q) || k.toLowerCase().includes(q));
  const MAX = 300;
  const recorte = mostrados.slice(0, MAX);
  const todosMarcados = mostrados.length > 0 && mostrados.every(k => marcados.has(k));

  const aplicar = () => {
    const todos = lista.claves.every(k => marcados.has(k));
    onAplicar({ valores: todos ? undefined : new Set(lista.claves.filter(k => marcados.has(k))), desde: desde || undefined, hasta: hasta || undefined });
  };
  const rango = tipo === "fecha" ? "fecha" : tipo === "numero" ? "importe" : null;
  const inputSt: React.CSSProperties = { width: "100%", fontSize: 12, padding: "4px 6px", borderRadius: 6, border: "0.5px solid var(--color-border-strong)", fontFamily: "inherit", boxSizing: "border-box" };
  const lnk: React.CSSProperties = { all: "unset", cursor: "pointer", fontSize: 12, color: "var(--color-primary-text)" };

  return (
    <div ref={ref} role="dialog" aria-label={`Filtro de ${c.titulo}`}
      style={{ position: "fixed", top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: 300, zIndex: 500, background: "var(--color-card)", border: "0.5px solid var(--color-border-strong)", borderRadius: 10, boxShadow: "0 8px 28px rgba(0,0,0,.22)", padding: 12, textAlign: "left", fontWeight: 400, fontSize: 12, textTransform: "none", letterSpacing: "normal", color: "var(--color-text)", whiteSpace: "normal" }}
      onClick={e => e.stopPropagation()}>
      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        <button type="button" onClick={() => onOrden(1)} style={{ ...btnPag, flex: 1, fontWeight: orden?.key === c.key && orden.dir === 1 ? 700 : 400 }}>{tipo === "texto" ? "Ordenar A → Z" : tipo === "fecha" ? "Más antiguas primero" : "Menor a mayor"}</button>
        <button type="button" onClick={() => onOrden(-1)} style={{ ...btnPag, flex: 1, fontWeight: orden?.key === c.key && orden.dir === -1 ? 700 : 400 }}>{tipo === "texto" ? "Ordenar Z → A" : tipo === "fecha" ? "Más recientes primero" : "Mayor a menor"}</button>
      </div>
      {rango && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
          <label style={{ fontSize: 11, color: "var(--c-text-muted)" }}>{tipo === "fecha" ? "Desde" : "Mínimo"}
            <input type={tipo === "fecha" ? "date" : "number"} step={tipo === "numero" ? "0.01" : undefined} value={desde} onChange={e => setDesde(e.target.value)} style={inputSt} />
          </label>
          <label style={{ fontSize: 11, color: "var(--c-text-muted)" }}>{tipo === "fecha" ? "Hasta" : "Máximo"}
            <input type={tipo === "fecha" ? "date" : "number"} step={tipo === "numero" ? "0.01" : undefined} value={hasta} onChange={e => setHasta(e.target.value)} style={inputSt} />
          </label>
        </div>
      )}
      <input type="search" value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar en la lista…" aria-label={`Buscar valores de ${c.titulo}`} style={{ ...inputSt, marginBottom: 8 }} autoFocus />
      <div style={{ maxHeight: 200, overflowY: "auto", border: "0.5px solid var(--c-line-soft)", borderRadius: 6, padding: "4px 6px" }}>
        {mostrados.length === 0 ? <div style={{ fontSize: 12, color: "var(--c-text-muted)", padding: 6 }}>Sin resultados</div> : (
          <>
            <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, padding: "3px 0", fontWeight: 600 }}>
              <input type="checkbox" checked={todosMarcados} style={{ width: "auto" }}
                onChange={e => setMarcados(prev => { const n = new Set(prev); mostrados.forEach(k => (e.target.checked ? n.add(k) : n.delete(k))); return n; })} />
              {q ? "Seleccionar todos los resultados" : "(Seleccionar todo)"}
            </label>
            {recorte.map(k => (
              <label key={k || "(vacio)"} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, padding: "2px 0" }}>
                <input type="checkbox" checked={marcados.has(k)} style={{ width: "auto" }}
                  onChange={e => setMarcados(prev => { const n = new Set(prev); e.target.checked ? n.add(k) : n.delete(k); return n; })} />
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={etiqueta(k)}>{etiqueta(k)}</span>
                <span style={{ color: "var(--c-text-muted)" }}>{lista.cuenta.get(k)}</span>
              </label>
            ))}
            {mostrados.length > MAX && <div style={{ fontSize: 11, color: "var(--c-text-muted)", padding: "4px 0" }}>Se muestran {MAX} de {mostrados.length}: usá el buscador para acotar.</div>}
          </>
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
        <button type="button" style={lnk} onClick={() => onAplicar(undefined)}>Quitar este filtro</button>
        <span style={{ display: "flex", gap: 6 }}>
          <button type="button" onClick={onCerrar} style={btnPag}>Cancelar</button>
          <button type="button" onClick={aplicar} style={{ ...btnPag, background: "var(--color-primary)", color: "white", border: "none", fontWeight: 600 }}>Aceptar</button>
        </span>
      </div>
    </div>
  );
}
