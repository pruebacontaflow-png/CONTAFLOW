"use client";
import { Fragment, useEffect, useMemo, useState, type CSSProperties } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, ReferenceLine } from "recharts";
import type { MonedaFlujo } from "@/lib/cashflow-proyeccion";

type Filtros = { desde: string; hasta: string; moneda: MonedaFlujo; tc: string };
type Celda = { real: number; proyectado: number; sinConciliar: number; cantidadReal: number; cantidadProy: number };
type Sub = Celda & { sub: string; porMes: Record<string, Celda> };
type Fila = { sentido: "ingreso" | "egreso"; rubro: string; porMes: Record<string, Celda>; subs: Sub[] };
type Mes = {
  id: string; tipo: "cerrado" | "actual" | "futuro";
  real: { ingresos: number; egresos: number; neto: number; sinConciliar: number };
  proyectado: { ingresos: number; egresos: number; neto: number };
  flujo: { ingresos: number; egresos: number; neto: number };
  inicio: number; cierre: number; ajuste: number;
};
type Datos = { moneda: MonedaFlujo; hoy: string; avisos: string[]; saldoInicial: { banco: number; cajas: number; total: number }; control: Record<string, number>; meses: Mes[]; ingresos: Fila[]; egresos: Fila[] };
type Item = { fecha: string; rubro: string; sub: string; flujo: "real" | "proyectado"; estado: string; importe: number; moneda: string; importeOrigen: number; aproximado: boolean; texto: string; extra?: string; href?: string; tipo: string };
type Vista = "flujo" | "real" | "proyectado" | "diferencia";
type Seleccion = { mes: string; sentido: "ingreso" | "egreso"; rubro: string; sub?: string; flujo: "real" | "proyectado" | "ambos"; titulo: string };

const nombresMes = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const card: CSSProperties = { background: "var(--color-card)", borderRadius: 12, border: "1px solid var(--color-border)", padding: 16, marginBottom: 16, minWidth: 0 };
const col: CSSProperties = { textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const name: CSSProperties = { position: "sticky", left: 0, minWidth: 220, zIndex: 1, boxShadow: "2px 0 0 var(--c-line)" };
const celdaBtn: CSSProperties = { background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", textDecoration: "underline dotted", textUnderlineOffset: 3 };
const etiquetaEstado: Record<string, string> = {
  conciliado: "Conciliado", sin_conciliar: "Sin conciliar", sin_comprobante: "Sin comprobante", caja: "Caja",
  pendiente: "Pendiente", vencido: "Vencido", esperado: "Esperado", estimado: "Estimado",
};
const textoTipoMes = (t: Mes["tipo"]) => (t === "cerrado" ? "Real" : t === "actual" ? "Real + proyección" : "Proyección");

export function CashFlowSistema({ filtros }: { filtros: Filtros }) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [vista, setVista] = useState<Vista>("flujo");
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});
  const [sel, setSel] = useState<Seleccion | null>(null);
  const [detalle, setDetalle] = useState<{ items: Item[]; total: number } | null>(null);
  const [errorDetalle, setErrorDetalle] = useState("");

  const query = useMemo(() => {
    const q = new URLSearchParams({ desde: filtros.desde, hasta: filtros.hasta, moneda: filtros.moneda });
    if (filtros.tc) q.set("tc", filtros.tc);
    return q;
  }, [filtros]);

  useEffect(() => {
    const abort = new AbortController();
    setDatos(null); setError(""); setSel(null); setDetalle(null);
    fetch("/api/cashflow/sistema?" + query, { cache: "no-store", signal: abort.signal }).then(async r => {
      const v = await r.json();
      if (!r.ok || !Array.isArray(v.meses)) throw new Error(v.error || "No se pudo calcular el Cash Flow.");
      if (!abort.signal.aborted) setDatos(v);
    }).catch(e => { if (!abort.signal.aborted) setError(e.message); });
    return () => abort.abort();
  }, [query]);

  useEffect(() => {
    if (!sel) { setDetalle(null); return; }
    const abort = new AbortController();
    setDetalle(null); setErrorDetalle("");
    const q = new URLSearchParams(query);
    q.set("detalle", "1"); q.set("mes", sel.mes); q.set("sentido", sel.sentido); q.set("rubro", sel.rubro); q.set("flujo", sel.flujo);
    if (sel.sub !== undefined) q.set("sub", sel.sub);
    fetch("/api/cashflow/sistema?" + q, { cache: "no-store", signal: abort.signal }).then(async r => {
      const v = await r.json();
      if (!r.ok || !Array.isArray(v.items)) throw new Error(v.error || "No se pudo leer el detalle.");
      if (!abort.signal.aborted) setDetalle(v);
    }).catch(e => { if (!abort.signal.aborted) setErrorDetalle(e.message); });
    return () => abort.abort();
  }, [sel, query]);

  const fmt = new Intl.NumberFormat("es-AR", { style: "currency", currency: filtros.moneda, currencyDisplay: "code" });
  const money = (v: number | null | undefined) => (v === null || v === undefined ? "—" : fmt.format(v));
  const etiquetaMes = (id: string) => nombresMes[Number(id.slice(5)) - 1] + (datos && datos.meses.some(m => m.id.slice(0, 4) !== datos.meses[0].id.slice(0, 4)) ? " " + id.slice(2, 4) : "");

  /** Valor de una celda de rubro según la vista y el tipo de mes; null = no aplica. */
  function valor(c: Celda | undefined, m: Mes): number | null {
    const real = c?.real ?? 0, proy = c?.proyectado ?? 0;
    if (vista === "real") return m.tipo === "futuro" ? null : real;
    if (vista === "proyectado") return proy;
    if (vista === "diferencia") return m.tipo === "futuro" ? null : real - proy;
    return m.tipo === "cerrado" ? real : m.tipo === "actual" ? real + proy : proy;
  }
  function flujoDe(m: Mes): "real" | "proyectado" | "ambos" {
    if (vista === "real") return "real";
    if (vista === "proyectado") return "proyectado";
    if (vista === "diferencia") return "ambos";
    return m.tipo === "cerrado" ? "real" : m.tipo === "actual" ? "ambos" : "proyectado";
  }
  function totalesMes(m: Mes, s: "ingresos" | "egresos"): number | null {
    const fil = (s === "ingresos" ? datos!.ingresos : datos!.egresos);
    let t = 0, alguno = false;
    for (const f of fil) { const v = valor(f.porMes[m.id], m); if (v !== null) { t += v; alguno = true; } }
    return alguno || vista === "flujo" ? t : null;
  }

  async function exportar() {
    if (!datos) return;
    const XLSX = await import("xlsx");
    const filas: (string | number | null)[][] = [["Concepto", ...datos.meses.map(m => m.id), "Total"]];
    const lineaTot = (arr: (number | null)[]) => arr.reduce<number>((a, v) => a + (v ?? 0), 0);
    filas.push(["Saldo inicial", ...datos.meses.map(m => m.inicio), null]);
    for (const [titulo, filasR] of [["INGRESOS", datos.ingresos], ["EGRESOS", datos.egresos]] as const) {
      filas.push([titulo]);
      for (const f of filasR) { const v = datos.meses.map(m => valor(f.porMes[m.id], m)); filas.push([f.rubro, ...v, lineaTot(v)]); }
    }
    filas.push(["Flujo neto", ...datos.meses.map(m => (totalesMes(m, "ingresos") ?? 0) - (totalesMes(m, "egresos") ?? 0)), null]);
    filas.push(["Saldo al cierre", ...datos.meses.map(m => m.cierre), null]);
    const ws = XLSX.utils.aoa_to_sheet(filas), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Cash Flow");
    XLSX.writeFile(wb, `cashflow-sistema-${filtros.desde}-${filtros.hasta}-${filtros.moneda}.xlsx`);
  }

  if (error) return <p role="alert" style={card}>{error}</p>;
  if (!datos) return <p role="status" style={card}>Calculando el Cash Flow con los datos del sistema…</p>;
  const meses = datos.meses;
  const grafico = meses.map(m => ({ label: etiquetaMes(m.id), ingresos: totalesMes(m, "ingresos"), egresos: totalesMes(m, "egresos") }));
  const ajustes = meses.filter(m => Math.abs(m.ajuste) >= 1);
  const descuadres = Object.entries(datos.control).filter(([, d]) => Math.abs(d) >= 1);
  const colorCelda = (v: number | null) => (v === null ? undefined : v < 0 ? "var(--color-negative-text)" : undefined);

  function celdaImporte(c: Celda | undefined, m: Mes, sentido: "ingreso" | "egreso", rubro: string, sub?: string) {
    const v = valor(c, m);
    if (v === null || (v === 0 && !c)) return <span style={{ color: "var(--c-text-muted)" }}>{v === null ? "—" : money(0)}</span>;
    const cant = (c?.cantidadReal ?? 0) + (c?.cantidadProy ?? 0);
    if (!cant) return <span>{money(v)}</span>;
    return <button type="button" style={{ ...celdaBtn, color: colorCelda(v) }}
      title="Ver los comprobantes que forman este importe"
      onClick={() => setSel({ mes: m.id, sentido, rubro, sub, flujo: flujoDe(m), titulo: `${rubro}${sub !== undefined ? " · " + sub : ""} — ${m.id}` })}>{money(v)}</button>;
  }

  const bloque = (titulo: string, sentido: "ingreso" | "egreso", filas: Fila[]) => {
    const clave = sentido === "ingreso" ? "ingresos" : "egresos";
    return <Fragment key={sentido}>
      <tr className={"cashflow-destacado plan-seccion plan-bloque-" + clave}><th scope="row" style={{ ...name, fontWeight: 700 }}>{titulo}</th>{meses.map(m => <td key={m.id} />)}<td /></tr>
      {filas.filter(f => meses.some(m => (valor(f.porMes[m.id], m) ?? 0) !== 0)).map(f => {
        const id = sentido + "|" + f.rubro, abierto = !!abiertos[id];
        const tot = meses.reduce((a, m) => a + (valor(f.porMes[m.id], m) ?? 0), 0);
        return <Fragment key={id}>
          <tr className={"plan-detalle plan-bloque-" + clave}>
            <th scope="row" style={{ ...name, paddingLeft: 14 }}>
              <button type="button" className="plan-grupo-control" aria-expanded={abierto} onClick={() => setAbiertos(p => ({ ...p, [id]: !p[id] }))}>
                <span className="plan-grupo-flecha" aria-hidden="true">{abierto ? "▾" : "▸"}</span>{f.rubro}
              </button>
            </th>
            {meses.map(m => <td key={m.id} style={col}>{celdaImporte(f.porMes[m.id], m, sentido, f.rubro)}</td>)}
            <td style={col}>{money(tot)}</td>
          </tr>
          {abierto && f.subs.map(s => {
            const totS = meses.reduce((a, m) => a + (valor(s.porMes[m.id], m) ?? 0), 0);
            return <tr key={id + "|" + s.sub} className={"plan-detalle plan-hijo plan-bloque-" + clave}>
              <th scope="row" style={{ ...name, paddingLeft: 38, fontWeight: 400 }}>{s.sub}</th>
              {meses.map(m => <td key={m.id} style={col}>{celdaImporte(s.porMes[m.id], m, sentido, f.rubro, s.sub)}</td>)}
              <td style={col}>{money(totS)}</td>
            </tr>;
          })}
        </Fragment>;
      })}
      <tr className={"cashflow-destacado plan-" + clave} style={{ fontWeight: 700 }}>
        <th scope="row" style={name}>Total {clave}</th>
        {meses.map(m => <td key={m.id} style={col}>{money(totalesMes(m, clave))}</td>)}
        <td style={col}>{money(meses.reduce((a, m) => a + (totalesMes(m, clave) ?? 0), 0))}</td>
      </tr>
    </Fragment>;
  };

  const netoMes = (m: Mes) => { const i = totalesMes(m, "ingresos"), e = totalesMes(m, "egresos"); return i === null || e === null ? null : i - e; };

  return <section aria-label="Cash Flow del sistema">
    <div style={card}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, justifyContent: "space-between" }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Cash Flow del sistema</h2>
        <div role="group" aria-label="Qué mostrar" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {([["flujo", "Flujo (real + proyección)"], ["real", "Real"], ["proyectado", "Proyectado"], ["diferencia", "Real − proyectado"]] as const).map(([v, t]) =>
            <button key={v} type="button" aria-pressed={vista === v} onClick={() => { setVista(v); setSel(null); }}
              style={{ minHeight: 32, padding: "4px 10px", borderRadius: 6, border: "1px solid " + (vista === v ? "var(--color-primary)" : "var(--c-line-2)"), background: vista === v ? "var(--color-primary)" : "var(--color-card)", color: vista === v ? "#fff" : "var(--color-text)", cursor: "pointer", fontSize: 13 }}>{t}</button>)}
          <button type="button" onClick={() => void exportar()} className="plan-exportar">Descargar XLSX</button>
        </div>
      </div>
      <p style={{ fontSize: 12, color: "var(--c-text-2)", margin: "8px 0 0" }}>
        Sale de lo cargado en ContaFlow (extractos, OP, recibos, facturas, lotes, vencimientos, cajas); no necesita ningún Excel.
        Los meses cerrados muestran lo real; el mes actual, lo real más lo pendiente; los meses que vienen, la proyección.
        En los meses cerrados, «Proyectado» es lo que vencía ese mes. Hacé clic en un importe para ver los comprobantes.
      </p>
      {datos.avisos.map(a => <p key={a} role="status" style={{ fontSize: 12, color: "var(--color-warning-text)", margin: "6px 0 0" }}>{a}</p>)}
      {ajustes.map(m => <p key={m.id} role="status" style={{ fontSize: 12, color: "var(--color-warning-text)", margin: "6px 0 0" }}>
        {m.id}: el saldo real de los extractos al cierre difiere en {money(m.ajuste)} de lo que da el movimiento cargado; faltan movimientos entre extractos. El saldo se reajustó al real.
      </p>)}
      {descuadres.map(([id, d]) => <p key={id} role="alert" style={{ fontSize: 12, color: "var(--color-negative-text)", margin: "6px 0 0" }}>
        {id}: el real armado por rubro difiere en {money(d)} del movimiento neto de bancos y cajas.
      </p>)}
    </div>

    <div role="group" aria-label="Ingresos y egresos por mes" style={{ ...card, padding: "7px 10px", marginBottom: 10 }}>
      <div style={{ fontSize: 10, textAlign: "right" }}><span style={{ color: "var(--color-positive-text)" }}>● Ingresos</span>{"  "}<span style={{ color: "var(--color-negative-text)" }}>● Egresos</span></div>
      <ResponsiveContainer width="100%" height={110}>
        <BarChart data={grafico} margin={{ top: 4, right: 6, bottom: 0, left: 0 }}>
          <XAxis dataKey="label" height={16} tick={{ fontSize: 9 }} /><YAxis width={40} tickCount={3} tick={{ fontSize: 9 }} tickFormatter={v => new Intl.NumberFormat("es-AR", { notation: "compact" }).format(v)} />
          <Tooltip formatter={v => money(Number(v))} /><ReferenceLine y={0} stroke="var(--c-line-2)" />
          <Bar dataKey="ingresos" name="Ingresos" fill="var(--chart-positive)" /><Bar dataKey="egresos" name="Egresos" fill="var(--chart-negative)" />
        </BarChart>
      </ResponsiveContainer>
    </div>

    <div style={{ ...card, overflowX: "auto", padding: 0 }}>
      <table className="data-table plan-tabla" aria-label="Cash Flow por mes y rubro">
        <thead><tr>
          <th scope="col" style={name}>Concepto</th>
          {meses.map(m => <th key={m.id} scope="col" style={{ ...col, textAlign: "center" }} title={textoTipoMes(m.tipo)}>{etiquetaMes(m.id)}<div style={{ fontSize: 10, fontWeight: 400 }}>{textoTipoMes(m.tipo)}</div></th>)}
          <th scope="col" style={col}>Total</th>
        </tr></thead>
        <tbody>
          <tr className="cashflow-destacado plan-saldo" style={{ fontWeight: 700 }}><th scope="row" style={name}>Saldo inicial (bancos + cajas)</th>
            {meses.map(m => <td key={m.id} style={col}>{vista === "flujo" ? money(m.inicio) : "—"}</td>)}<td style={col}>{vista === "flujo" ? money(meses[0]?.inicio) : "—"}</td></tr>
          {bloque("INGRESOS", "ingreso", datos.ingresos)}
          {bloque("EGRESOS", "egreso", datos.egresos)}
          <tr className="cashflow-destacado plan-neto" style={{ fontWeight: 700 }}><th scope="row" style={name}>{vista === "diferencia" ? "Diferencia neta" : "Flujo de caja neto"}</th>
            {meses.map(m => { const v = netoMes(m); return <td key={m.id} style={{ ...col, color: colorCelda(v) }}>{money(v)}</td>; })}
            <td style={col}>{money(meses.reduce((a, m) => a + (netoMes(m) ?? 0), 0))}</td></tr>
          {vista === "flujo" && ajustes.length > 0 && <tr><th scope="row" style={{ ...name, fontWeight: 400 }}>Ajuste por extractos faltantes</th>
            {meses.map(m => <td key={m.id} style={col}>{Math.abs(m.ajuste) >= 1 ? money(m.ajuste) : ""}</td>)}<td style={col}>{money(ajustes.reduce((a, m) => a + m.ajuste, 0))}</td></tr>}
          {vista === "flujo" && <tr className="cashflow-destacado plan-saldo" style={{ fontWeight: 700 }}><th scope="row" style={name}>Saldo al cierre</th>
            {meses.map(m => <td key={m.id} style={col}>{money(m.cierre)}</td>)}<td style={col}>{money(meses[meses.length - 1]?.cierre)}</td></tr>}
        </tbody>
      </table>
    </div>

    {sel && <div style={card} role="region" aria-label="Detalle del importe">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, fontSize: 14 }}>{sel.titulo}</h3>
        <button type="button" className="plan-exportar" onClick={() => setSel(null)}>Cerrar detalle</button>
      </div>
      {errorDetalle && <p role="alert" style={{ color: "var(--color-negative-text)" }}>{errorDetalle}</p>}
      {!detalle && !errorDetalle && <p role="status">Buscando los comprobantes…</p>}
      {detalle && <div style={{ overflowX: "auto", marginTop: 8 }}>
        <table className="data-table"><thead><tr><th>Fecha</th><th>Comprobante</th><th>Origen</th><th>Estado</th><th style={col}>Importe</th></tr></thead>
          <tbody>{detalle.items.map((i, k) => <tr key={k}>
            <td style={{ whiteSpace: "nowrap" }}>{i.fecha.split("-").reverse().join("/")}</td>
            <td>{i.href ? <a href={i.href} style={{ color: "var(--color-primary-text)" }}>{i.texto}</a> : i.texto}</td>
            <td style={{ fontSize: 12, color: "var(--c-text-2)" }}>{i.flujo === "real" ? "Real" : "Proyectado"}{i.extra ? " · " + i.extra : ""}</td>
            <td><span className={"badge " + (i.estado === "sin_conciliar" || i.estado === "sin_comprobante" || i.estado === "vencido" ? "badge-yellow" : "badge-blue")}>{etiquetaEstado[i.estado] ?? i.estado}</span></td>
            <td style={col}>{money(i.importe)}{i.moneda !== filtros.moneda && <small style={{ display: "block", color: "var(--c-text-2)" }}>{i.moneda} {new Intl.NumberFormat("es-AR").format(i.importeOrigen)}{i.aproximado ? " · cotización aproximada" : ""}</small>}</td>
          </tr>)}</tbody>
          <tfoot><tr><th colSpan={4} style={{ textAlign: "right" }}>Total ({detalle.items.length} comprobantes)</th><th style={col}>{money(detalle.total)}</th></tr></tfoot></table>
      </div>}
    </div>}
  </section>;
}
