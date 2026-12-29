"use client";

import { useEffect, useState, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { AppLayout } from "@/components/AppLayout";
import { Topbar } from "@/components/Topbar";
import { HardDrive, RefreshCw, FolderOpen, ChevronRight, ChevronLeft, Loader2, ChevronDown, X, ExternalLink } from "lucide-react";

type Luz = "verde" | "rojo" | "ambar" | "gris";
interface Folder { id: string; name: string }
interface Auto { clave: string; nombre: string; descripcion: string; n8n_flujo: string; activa: number; modo: string; ultima_corrida: string | null; actualizada_por: string }
interface Corrida { id: number; clave: string; inicio: string; fin: string; disparo: string; iniciado_por: string; estado: string; archivos: number; cargadas: number; a_bandeja: number; duplicados: number; ignorados: number; errores: number; resumen: string }
interface Estado {
  drive: { conectado: boolean; escritura: boolean; modo_prueba: boolean; auth_url: string | null; ok?: boolean; cuenta?: string; error?: string };
  claude: { clave_cargada: boolean; modelo: string; ok?: boolean; error?: string };
  tarea_programada: { existe: boolean; estado?: string; proxima?: string; ultima?: string; resultado?: number; detalle?: string; nombre: string };
  raiz_proveedores: { id: string; nombre: string };
  raiz_comprobantes: { id: string; nombre: string };
  prefijo: string; confianza_minima: string;
  automatizaciones: Auto[]; corridas: Corrida[]; es_admin: boolean;
}

const COLOR: Record<Luz, string> = { verde: "var(--color-positive)", rojo: "var(--color-negative)", ambar: "var(--color-warning)", gris: "var(--color-border-strong)" };
const NOMBRE_TAREA: Record<string, string> = { drive_facturas: "Facturas de proveedores", drive_comprobantes: "Comprobantes de pago" };
const card: React.CSSProperties = { background: "var(--color-card)", border: "0.5px solid var(--color-border)", borderRadius: "12px", padding: "18px 22px" };
const h2: React.CSSProperties = { fontSize: "15px", fontWeight: 600, margin: "0 0 4px", color: "var(--color-text)" };
const sub: React.CSSProperties = { fontSize: "12.5px", color: "var(--color-text-secondary)", margin: "0 0 14px" };
const btn: React.CSSProperties = { padding: "7px 14px", borderRadius: "8px", border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", fontSize: "13px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" };
const btnP: React.CSSProperties = { ...btn, background: "var(--color-primary)", color: "#fff", border: "none" };

const fmtFecha = (s?: string | null) => (s ? new Date(s.replace(" ", "T")).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

function Semaforo({ luz, titulo, detalle, accion }: { luz: Luz; titulo: string; detalle: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", padding: "10px 0", borderTop: "0.5px solid var(--color-border)" }}>
      <span role="img" aria-label={luz === "verde" ? "En verde" : luz === "rojo" ? "En rojo" : luz === "ambar" ? "Atención" : "Sin comprobar"}
        style={{ width: 14, height: 14, borderRadius: "50%", background: COLOR[luz], marginTop: 3, flexShrink: 0 }} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: "13.5px", fontWeight: 600, color: "var(--color-text)" }}>{titulo}</div>
        <div style={{ fontSize: "12.5px", color: "var(--color-text-secondary)", marginTop: 2 }}>{detalle}</div>
      </div>
      {accion}
    </div>
  );
}

export default function ConfiguracionDrivePage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [est, setEst] = useState<Estado | null>(null);
  const [probando, setProbando] = useState(false);
  const [error, setError] = useState("");
  const [sincronizando, setSincronizando] = useState(false);
  const [resultado, setResultado] = useState<any>(null);
  const [picker, setPicker] = useState<null | "proveedores" | "comprobantes">(null);
  const [pila, setPila] = useState<Folder[]>([]);
  const [carpetas, setCarpetas] = useState<Folder[]>([]);
  const [cargandoCarpetas, setCargandoCarpetas] = useState(false);
  const [abierta, setAbierta] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<any>(null);
  const [modelo, setModelo] = useState("");
  const [confianza, setConfianza] = useState("");

  const cargar = useCallback(async (probar = false) => {
    if (probar) setProbando(true);
    try {
      const r = await fetch("/api/automatico/estado" + (probar ? "?probar=1" : ""));
      const d = await r.json();
      if (!r.ok) { setError(d.error || "No se pudo leer el estado"); return; }
      setEst(prev => probar || !prev ? d : { ...d, drive: { ...prev.drive, ...d.drive }, claude: { ...prev.claude, ...d.claude } });
      setModelo(m => m || d.claude.modelo); setConfianza(c => c || d.confianza_minima);
    } catch { setError("No se pudo leer el estado"); }
    finally { setProbando(false); }
  }, []);

  useEffect(() => {
    if (status === "loading") return;
    if (!session) { router.push("/login"); return; }
    cargar(false).then(() => cargar(true));
    const p = new URLSearchParams(window.location.search);
    if (p.get("error")) { setError(`Error al conectar: ${p.get("error")}`); window.history.replaceState({}, "", "/configuracion-drive"); }
    else if (p.get("connected")) window.history.replaceState({}, "", "/configuracion-drive");
  }, [status, session, router, cargar]);

  const isAdmin = (session?.user as any)?.role === "admin";

  const abrirPicker = async (tipo: "proveedores" | "comprobantes") => { setPicker(tipo); setPila([]); await listar(); };
  const listar = async (parent?: string) => {
    setCargandoCarpetas(true); setCarpetas([]);
    try {
      const r = await fetch("/api/drive/folders" + (parent ? `?parent_id=${encodeURIComponent(parent)}` : ""));
      const d = await r.json();
      if (Array.isArray(d)) setCarpetas(d); else setError(d.error || "No se pudieron leer las carpetas");
    } catch { setError("No se pudieron leer las carpetas"); }
    finally { setCargandoCarpetas(false); }
  };
  const entrar = (f: Folder) => { setPila(p => [...p, f]); listar(f.id); };
  const volver = () => { const n = pila.slice(0, -1); setPila(n); listar(n.length ? n[n.length - 1].id : undefined); };
  const elegir = async (f: Folder) => {
    const r = await fetch("/api/drive/folders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo: picker, carpeta_id: f.id, carpeta_nombre: f.name }) });
    const d = await r.json();
    if (d.ok) { setPicker(null); cargar(false); } else setError(d.error || "No se pudo guardar la carpeta");
  };

  const sincronizar = async () => {
    const apagadas = est!.automatizaciones.filter(a => ["drive_facturas", "drive_comprobantes"].includes(a.clave) && !a.activa);
    if (apagadas.length && !confirm(`Las tareas «${apagadas.map(a => NOMBRE_TAREA[a.clave]).join("» y «")}» están APAGADAS (siguen a cargo de n8n).\n\nSi seguís, ContaFlow va a leer, cargar y renombrar archivos del Drive de verdad. ¿Continuar?`)) return;
    setSincronizando(true); setResultado(null); setError("");
    try {
      const r = await fetch("/api/drive/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tarea: "todo", forzar: apagadas.length > 0 }) });
      const d = await r.json();
      if (r.ok) setResultado(d); else setError(d.error || "Error en la sincronización");
      cargar(false);
    } catch { setError("No se pudo iniciar la sincronización"); }
    finally { setSincronizando(false); }
  };

  const cambiar = async (body: object) => {
    const r = await fetch("/api/automatico/config", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json();
    if (!r.ok) setError(d.error || "No se pudo guardar"); else { setError(""); cargar(false); }
  };

  const verCorrida = async (id: number) => {
    if (abierta === id) { setAbierta(null); return; }
    setAbierta(id); setDetalle(null);
    const r = await fetch(`/api/automatico/corrida?id=${id}`); setDetalle(await r.json());
  };

  if (!est) return (
    <AppLayout><Topbar title="Google Drive y tareas automáticas" />
      <div style={{ padding: 40, display: "flex", gap: 10, color: "var(--color-text-secondary)" }}><Loader2 size={18} className="animate-spin" /> Cargando…</div>
    </AppLayout>
  );

  const d = est.drive, c = est.claude, t = est.tarea_programada;
  const luzDrive: Luz = probando && d.ok === undefined ? "gris" : !d.conectado ? "rojo" : d.modo_prueba ? "ambar" : d.ok === false ? "rojo" : !d.escritura ? "ambar" : d.ok ? "verde" : "gris";
  const luzClaude: Luz = probando && c.ok === undefined ? "gris" : !c.clave_cargada ? "rojo" : c.ok === false ? "rojo" : c.ok ? "verde" : "gris";
  const luzTarea: Luz = !t.existe ? "rojo" : t.estado === "Disabled" ? "rojo" : "verde";
  const luzCarpeta: Luz = est.raiz_proveedores.id ? "verde" : "rojo";

  return (
    <AppLayout>
      <Topbar title="Google Drive y tareas automáticas" />
      <div style={{ padding: "24px 28px", maxWidth: 980, display: "flex", flexDirection: "column", gap: 18 }}>
        {error && <div role="alert" style={{ ...card, background: "var(--color-negative-light)", color: "var(--color-negative-text)", fontSize: 13 }}>{error} <button onClick={() => setError("")} style={{ ...btn, marginLeft: 8, padding: "2px 8px" }}>Cerrar</button></div>}

        {/* ── Estado de la conexión ── */}
        <section style={card} aria-labelledby="estado-h">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 id="estado-h" style={h2}>Estado de la conexión</h2>
            <button style={btn} onClick={() => cargar(true)} disabled={probando}><RefreshCw size={14} className={probando ? "animate-spin" : ""} /> Volver a comprobar</button>
          </div>
          <p style={sub}>Verde = funciona. Rojo = hay algo para hacer. Cada línea dice qué.</p>

          <Semaforo luz={luzDrive} titulo="Conexión con el Drive de info@itclickmedia.com"
            detalle={!d.conectado ? "No está conectado. Hay que autorizar la cuenta una vez." : d.modo_prueba ? "MODO PRUEBA: usa una carpeta de esta PC, no el Drive real." : d.ok === false ? `La conexión falló: ${d.error}. Reconectá la cuenta.` : d.ok === undefined ? "Comprobando…" : !d.escritura ? `Conectado como ${d.cuenta || "la cuenta"}, pero con permiso de solo lectura: puede leer las facturas pero NO renombrarlas con el prefijo. Reconectá para dar permiso de escritura.` : `Conectado como ${d.cuenta || "la cuenta de la empresa"}, con permiso para leer y renombrar.`}
            accion={isAdmin && d.auth_url && !d.modo_prueba ? <a href={d.auth_url} style={{ ...btnP, textDecoration: "none" }}>{d.conectado ? "Reconectar" : "Conectar con Google"} <ExternalLink size={13} /></a> : undefined} />
          <Semaforo luz={luzClaude} titulo="Clave de la API de Claude"
            detalle={!c.clave_cargada ? "No hay clave. Hay que cargar una nueva en el archivo .env.local (línea ANTHROPIC_API_KEY) y reiniciar ContaFlow. No se carga desde acá ni se manda por chat." : c.ok === false ? `${c.error} Cargá una nueva en .env.local (ANTHROPIC_API_KEY) y reiniciá ContaFlow.` : c.ok === undefined ? "Comprobando…" : `Clave válida. Modelo en uso: ${c.modelo}.`} />
          <Semaforo luz={luzTarea} titulo="Tarea programada de las 00:00 (Programador de tareas de Windows)"
            detalle={!t.existe ? <>No está instalada en esta PC. Se instala con <code>scripts\instalar-tarea-programada.ps1</code> (ver docs/conexion-google-drive.md). Mientras tanto la sincronización corre sola al abrir ContaFlow.</> : t.estado === "Disabled" ? "Está desactivada en Windows." : <>Instalada. Próxima ejecución: {fmtFecha(t.proxima)}. Última: {t.ultima ? fmtFecha(t.ultima) : "todavía no corrió"}. Si la PC está apagada a las 00:00, corre al prenderla o al abrir ContaFlow.</>} />
          <Semaforo luz={luzCarpeta} titulo="Carpeta raíz de proveedores"
            detalle={est.raiz_proveedores.id ? <>Configurada: <b>{est.raiz_proveedores.nombre || est.raiz_proveedores.id}</b>. Se leen todas sus subcarpetas (una por proveedor).</> : "Falta elegirla (abajo, en «Carpetas»)."} />
        </section>

        {/* ── Carpetas ── */}
        <section style={card} aria-labelledby="carp-h">
          <h2 id="carp-h" style={h2}>Carpetas</h2>
          <p style={sub}>Se eligen acá; no están escritas en el código. El Drive tiene que estar conectado.</p>
          {([["proveedores", "Raíz de proveedores", "Cada proveedor sube sus facturas a su propia subcarpeta. Se leen PDF, JPG y PNG.", est.raiz_proveedores], ["comprobantes", "Raíz de comprobantes", "Contiene una carpeta por mes (ENERO, FEBRERO…) con los comprobantes de pago, las OP y los certificados.", est.raiz_comprobantes]] as const).map(([tipo, titulo, desc, v]) => (
            <div key={tipo} style={{ display: "flex", gap: 12, alignItems: "center", padding: "10px 0", borderTop: "0.5px solid var(--color-border)" }}>
              <FolderOpen size={18} color="var(--color-primary-text)" />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{titulo}: <span style={{ fontWeight: 400 }}>{v.id ? (v.nombre || v.id) : "sin elegir"}</span></div>
                <div style={{ fontSize: 12.5, color: "var(--color-text-secondary)" }}>{desc}</div>
              </div>
              {isAdmin && <button style={btn} onClick={() => abrirPicker(tipo)} disabled={!d.conectado}>{v.id ? "Cambiar" : "Elegir carpeta"}</button>}
            </div>
          ))}
          <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--color-text-secondary)" }}>
            Prefijo de «ya cargada»: <b>«{est.prefijo}»</b> (n8n usa «CXP - »; ContaFlow saltea los archivos que empiecen con <b>CXP -</b> o <b>CXP-</b>).
          </div>
        </section>

        {/* ── Sincronizar ahora ── */}
        <section style={card} aria-labelledby="sync-h">
          <h2 id="sync-h" style={h2}>Sincronizar ahora</h2>
          <p style={sub}>Hace lo mismo que la corrida de las 00:00: lee lo nuevo, carga las facturas que validan y deja el resto en la Bandeja de revisión.</p>
          <button style={btnP} onClick={sincronizar} disabled={sincronizando || !isAdmin && (session?.user as any)?.role !== "contador"}>
            {sincronizando ? <><Loader2 size={14} className="animate-spin" /> Sincronizando…</> : <><RefreshCw size={14} /> Sincronizar ahora</>}
          </button>
          {resultado && (
            <div style={{ marginTop: 14, fontSize: 13, display: "flex", flexDirection: "column", gap: 6 }}>
              {resultado.facturas && <div><b>Facturas:</b> {resultado.facturas.resumen}</div>}
              {resultado.comprobantes && <div><b>Comprobantes de pago:</b> {resultado.comprobantes.resumen}</div>}
            </div>
          )}
        </section>

        {/* ── Interruptores ── */}
        <section style={card} aria-labelledby="auto-h">
          <h2 id="auto-h" style={h2}>Tareas automáticas (reemplazan a n8n)</h2>
          <p style={sub}>Cada tarea arranca <b>apagada</b>. Prendela <b>cuando apagues el flujo equivalente de n8n</b>: así nunca corren los dos a la vez. n8n solo envía los mails.</p>
          {est.automatizaciones.map(a => (
            <div key={a.clave} style={{ display: "flex", gap: 14, alignItems: "center", padding: "10px 0", borderTop: "0.5px solid var(--color-border)" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: isAdmin ? "pointer" : "default", minWidth: 96 }}>
                <input type="checkbox" role="switch" checked={!!a.activa} disabled={!isAdmin}
                  onChange={e => {
                    if (e.target.checked && !confirm(`¿Ya apagaste en n8n el flujo «${a.n8n_flujo}»?\n\nSi los dos corren a la vez se duplican renombrados y mails.`)) return;
                    cambiar({ clave: a.clave, activa: e.target.checked });
                  }} />
                <span style={{ fontSize: 12.5, fontWeight: 600, color: a.activa ? "var(--color-positive-text)" : "var(--color-text-secondary)" }}>{a.activa ? "Prendida" : "Apagada"}</span>
              </label>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{a.nombre}</div>
                <div style={{ fontSize: 12.5, color: "var(--color-text-secondary)" }}>
                  {a.descripcion} · Reemplaza el flujo de n8n «{a.n8n_flujo}». Última corrida: {fmtFecha(a.ultima_corrida)}
                </div>
              </div>
              {a.clave !== "drive_facturas" && (
                <select value={a.modo} disabled={!isAdmin} onChange={e => cambiar({ clave: a.clave, modo: e.target.value })} aria-label={`Modo del mail de ${a.nombre}`}
                  style={{ padding: "6px 8px", borderRadius: 8, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", fontSize: 12.5 }}>
                  <option value="borrador">Mail en borrador</option>
                  <option value="envio">Mail se envía</option>
                </select>
              )}
            </div>
          ))}
        </section>

        {/* ── Lectura ── */}
        {isAdmin && (
          <section style={card} aria-labelledby="lec-h">
            <h2 id="lec-h" style={h2}>Lectura de facturas con Claude</h2>
            <p style={sub}>El modelo se cambia acá, sin tocar el código. Si la confianza de lectura queda debajo del mínimo, la factura va a la Bandeja.</p>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-end" }}>
              <label style={{ fontSize: 12.5 }}>Modelo<br /><input value={modelo} onChange={e => setModelo(e.target.value)} style={{ marginTop: 4, padding: "7px 10px", borderRadius: 8, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", width: 240 }} /></label>
              <label style={{ fontSize: 12.5 }}>Confianza mínima (0 a 1)<br /><input value={confianza} onChange={e => setConfianza(e.target.value)} style={{ marginTop: 4, padding: "7px 10px", borderRadius: 8, border: "0.5px solid var(--color-border-strong)", background: "var(--color-card)", color: "var(--color-text)", width: 90 }} /></label>
              <button style={btn} onClick={async () => { await cambiar({ parametro: "claude_modelo_extraccion", valor: modelo }); await cambiar({ parametro: "claude_confianza_minima", valor: confianza }); cargar(true); }}>Guardar y comprobar</button>
            </div>
          </section>
        )}

        {/* ── Historial ── */}
        <section style={card} aria-labelledby="hist-h">
          <h2 id="hist-h" style={h2}>Corridas</h2>
          <p style={sub}>Cada corrida deja fecha, archivos procesados y errores. Tocá una para ver archivo por archivo.</p>
          {est.corridas.length === 0 && <div style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Todavía no hubo corridas.</div>}
          {est.corridas.map(c => (
            <div key={c.id} style={{ borderTop: "0.5px solid var(--color-border)" }}>
              <button onClick={() => verCorrida(c.id)} style={{ all: "unset", display: "flex", gap: 10, alignItems: "center", width: "100%", padding: "9px 0", cursor: "pointer", boxSizing: "border-box" }} aria-expanded={abierta === c.id}>
                {abierta === c.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: COLOR[c.estado === "ok" ? "verde" : c.estado === "parcial" ? "ambar" : c.estado === "en_curso" ? "gris" : "rojo"] }} />
                <span style={{ fontSize: 12.5, minWidth: 130, color: "var(--color-text-secondary)" }}>{fmtFecha(c.inicio)}</span>
                <span style={{ fontSize: 12.5, minWidth: 150, fontWeight: 600 }}>{NOMBRE_TAREA[c.clave] || c.clave} · {c.disparo}</span>
                <span style={{ fontSize: 12.5, flex: 1 }}>{c.resumen || (c.estado === "en_curso" ? "En curso…" : "")}</span>
              </button>
              {abierta === c.id && (
                <div style={{ padding: "4px 0 12px 24px", fontSize: 12.5 }}>
                  {!detalle ? "Cargando…" : (detalle.detalle as any[]).length === 0 ? "Sin archivos nuevos." : (
                    <table style={{ borderCollapse: "collapse", width: "100%" }}>
                      <thead><tr style={{ textAlign: "left", color: "var(--color-text-secondary)" }}><th style={{ padding: "3px 8px" }}>Archivo</th><th>Carpeta</th><th>Resultado</th><th>Detalle</th></tr></thead>
                      <tbody>{(detalle.detalle as any[]).map((x, i) => (
                        <tr key={i} style={{ borderTop: "0.5px solid var(--color-border)" }}>
                          <td style={{ padding: "4px 8px" }}>{x.archivo}</td><td>{x.carpeta}</td>
                          <td style={{ fontWeight: 600, color: x.resultado === "cargada" ? "var(--color-positive-text)" : x.resultado === "error" ? "var(--color-negative-text)" : "var(--color-warning-text)" }}>{x.resultado === "cargada" ? "Cargada" : x.resultado === "bandeja" ? "A la bandeja" : x.resultado === "duplicado" ? "Duplicada" : x.resultado}{x.renombrado ? " · renombrada" : ""}</td>
                          <td>{[...(x.motivos || []), x.aviso, x.error].filter(Boolean).join(" · ")}</td>
                        </tr>))}</tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          ))}
        </section>
      </div>

      {/* ── Selector de carpeta ── */}
      {picker && (
        <div role="dialog" aria-modal="true" aria-label="Elegir carpeta" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 }}>
          <div style={{ ...card, width: 520, maxHeight: "80vh", display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={h2}>Elegir {picker === "proveedores" ? "la raíz de proveedores" : "la raíz de comprobantes"}</h2>
              <button style={{ ...btn, padding: "3px 8px" }} onClick={() => setPicker(null)} aria-label="Cerrar"><X size={14} /></button>
            </div>
            <div style={{ fontSize: 12.5, color: "var(--color-text-secondary)", marginBottom: 8 }}>{["Mi unidad", ...pila.map(p => p.name)].join(" › ")}</div>
            <div style={{ overflow: "auto", flex: 1, border: "0.5px solid var(--color-border)", borderRadius: 8 }}>
              {pila.length > 0 && <button style={{ ...btn, border: "none", width: "100%", borderRadius: 0 }} onClick={volver}><ChevronLeft size={14} /> Volver</button>}
              {cargandoCarpetas ? <div style={{ padding: 16 }}><Loader2 size={16} className="animate-spin" /></div> : carpetas.length === 0 ? <div style={{ padding: 16, fontSize: 13 }}>No hay subcarpetas.</div> :
                carpetas.map(f => (
                  <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 12px", borderTop: "0.5px solid var(--color-border)" }}>
                    <FolderOpen size={15} /><span style={{ flex: 1, fontSize: 13 }}>{f.name}</span>
                    <button style={btn} onClick={() => entrar(f)}>Abrir</button>
                    <button style={btnP} onClick={() => elegir(f)}>Usar esta</button>
                  </div>))}
            </div>
            {pila.length > 0 && <button style={{ ...btnP, marginTop: 10 }} onClick={() => elegir(pila[pila.length - 1])}>Usar «{pila[pila.length - 1].name}» (la carpeta en la que estoy)</button>}
          </div>
        </div>
      )}
    </AppLayout>
  );
}
