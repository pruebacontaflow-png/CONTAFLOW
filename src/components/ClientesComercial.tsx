"use client";

/**
 * Clientes comerciales (Etapa 11, bloque 7): por cliente, lo proyectado (acuerdos y planilla de presupuesto) contra lo real
 * (facturado y cobrado), los gastos comerciales y el saldo, con filtro por período y detalle al hacer clic.
 * Lo usan la pantalla "Clientes comerciales" y el Dashboard comercial.
 */

import { useEffect, useMemo, useState } from "react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { TablaFiltrable } from "@/components/TablaFiltrable";
import { VerAcuerdo } from "@/components/VerAcuerdo";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MUTED = "var(--color-text-secondary)";
const BORDE = "0.5px solid var(--color-border)";

const ultimoDia = (a: number, m: number) => new Date(a, m, 0).getDate();
const pct = (n: number | null | undefined) => (n == null ? "—" : `${Number(n).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`);
const colorPct = (n: number | null | undefined) => (n == null ? MUTED : n >= 96 ? "var(--color-positive-text)" : n >= 61 ? "var(--color-warning-text)" : "var(--color-negative-text)");

export function ClientesComercial({ compacto = false, anios }: { compacto?: boolean; anios?: string[] }) {
  const hoy = new Date();
  const [anio, setAnio] = useState(String(hoy.getFullYear()));
  const [mesDesde, setMesDesde] = useState(1);
  const [mesHasta, setMesHasta] = useState(hoy.getMonth() + 1);
  const [data, setData] = useState<any>(null);
  const [cargando, setCargando] = useState(true);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<any>(null);

  const desde = `${anio}-${String(mesDesde).padStart(2, "0")}-01`;
  const hasta = `${anio}-${String(mesHasta).padStart(2, "0")}-${String(ultimoDia(Number(anio), mesHasta)).padStart(2, "0")}`;
  const qs = `desde=${desde}&hasta=${hasta}`;

  useEffect(() => {
    setCargando(true); setAbierto(null); setDetalle(null);
    fetch(`/api/comercial/clientes?${qs}`).then(r => r.ok ? r.json() : null).then(d => { setData(d); setCargando(false); });
  }, [qs]);

  const abrir = async (clave: string, param: "detalle" | "proyecto") => {
    const id = `${param}:${clave}`;
    if (abierto === id) { setAbierto(null); setDetalle(null); return; }
    setAbierto(id); setDetalle(null);
    const r = await fetch(`/api/comercial/clientes?${qs}&${param}=${encodeURIComponent(clave)}`);
    setDetalle(r.ok ? await r.json() : { error: true });
  };

  const aniosOpc = useMemo(() => Array.from(new Set([String(hoy.getFullYear()), ...(anios ?? []), ...(data?.anios ?? []), "2025", "2026"])).sort().reverse(), [anios, data?.anios]);
  const sel: React.CSSProperties = { width: "auto", padding: "5px 10px", fontSize: 13, borderRadius: 7, border: "0.5px solid var(--c-line)", background: "var(--color-card)", color: "var(--color-text)" };
  const btnSec: React.CSSProperties = { background: "var(--color-card)", color: "var(--color-text)", border: "0.5px solid var(--color-border-strong)", borderRadius: 7, padding: "5px 12px", fontSize: 12, cursor: "pointer" };
  const th: React.CSSProperties = { textAlign: "left", padding: "4px 8px", fontSize: 11, color: MUTED, fontWeight: 600 };
  const td: React.CSSProperties = { padding: "5px 8px", fontSize: 12 };
  const num: React.CSSProperties = { textAlign: "right", fontFamily: "monospace" };

  const clientes: any[] = data?.clientes ?? [];
  const planilla: any[] = data?.planilla ?? [];
  const tot = data?.totales;

  const panelCliente = (c: any) => (
    <tr><td colSpan={12} style={{ background: "var(--c-surface)", padding: "14px 18px" }}>
      {abierto !== `detalle:${c.key}` ? null : !detalle ? <span style={{ fontSize: 12, color: MUTED }}>Cargando…</span> : detalle.error ? <span style={{ fontSize: 12 }}>No se pudo cargar el detalle.</span> : (
        <div style={{ display: "grid", gridTemplateColumns: compacto ? "1fr" : "1fr 1fr", gap: 20 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Acuerdos ({detalle.acuerdos.length})</div>
            {detalle.acuerdos.length === 0 ? <div style={{ fontSize: 12, color: MUTED }}>Sin acuerdos cargados.</div> : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Acuerdo</th><th style={th}>Vigencia</th><th style={{ ...th, textAlign: "right" }}>Mensual</th><th style={{ ...th, textAlign: "right" }}>Meses</th><th style={{ ...th, textAlign: "right" }}>Proyectado</th><th /></tr></thead>
                <tbody>{detalle.acuerdos.map((a: any) => (
                  <tr key={a.id} style={{ borderTop: BORDE }}>
                    <td style={td}>{a.descripcion}<div style={{ fontSize: 10, color: MUTED }}>{a.comercial || "sin comercial"}</div></td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{a.desde ? formatDate(a.desde) : "s/f"} → {a.hasta ? formatDate(a.hasta) : "abierto"}</td>
                    <td style={{ ...td, ...num }}>{a.importe_mensual ? `${a.moneda && !/^ARS/i.test(a.moneda) ? a.moneda + " " : ""}${formatCurrency(a.importe_mensual)}` : "—"}</td>
                    <td style={{ ...td, ...num }}>{a.meses}</td>
                    <td style={{ ...td, ...num }}>{a.proyectado == null ? "no en $" : formatCurrency(a.proyectado)}</td>
                    <td style={td}><VerAcuerdo id={Number(a.id)} texto="Ver" /></td>
                  </tr>))}</tbody>
              </table>
            )}
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Facturas del período ({detalle.facturas.length})</div>
            {detalle.facturas.length === 0 ? <div style={{ fontSize: 12, color: MUTED }}>Sin facturas en el período.</div> : (
              <div style={{ maxHeight: 260, overflowY: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr><th style={th}>Comprobante</th><th style={th}>Emisión</th><th style={{ ...th, textAlign: "right" }}>Neto</th><th style={{ ...th, textAlign: "right" }}>Total</th><th style={th}>Cobro</th></tr></thead>
                  <tbody>{detalle.facturas.map((f: any) => (
                    <tr key={f.id} style={{ borderTop: BORDE }}>
                      <td style={{ ...td, fontFamily: "monospace" }}>{f.tipo_comprobante?.replace("Factura ", "F-").replace("Nota de Crédito ", "NC-").replace("Nota de Débito ", "ND-")} {f.numero}</td>
                      <td style={td}>{formatDate(f.fecha_emision)}</td>
                      <td style={{ ...td, ...num }}>{formatCurrency(f.neto)}</td>
                      <td style={{ ...td, ...num }}>{formatCurrency(f.total)}</td>
                      <td style={{ ...td, color: f.estado_cobro === "Cobrado" ? "var(--color-positive-text)" : f.estado_cobro === "No cobrado" ? "var(--color-warning-text)" : MUTED }}>
                        {f.estado_cobro === "Cobrado" ? `Cobrada ${formatDate(f.fecha_cobro)}` : f.estado_cobro === "No cobrado" ? "Pendiente" : f.estado}
                      </td>
                    </tr>))}</tbody>
                </table>
              </div>
            )}
            {detalle.cobros?.length > 0 && <div style={{ fontSize: 11, color: MUTED, marginTop: 6 }}>Cobrado en el período: {detalle.cobros.length} comprobante(s) por {formatCurrency(detalle.cobros.reduce((a: number, x: any) => a + Number(x.total || 0), 0))} (incluye facturas de períodos anteriores).</div>}
          </div>
        </div>
      )}
    </td></tr>
  );

  const panelProyecto = (x: any) => (
    <tr><td colSpan={8} style={{ background: "var(--c-surface)", padding: "14px 18px" }}>
      {abierto !== `proyecto:${x.nombre}` ? null : !detalle ? <span style={{ fontSize: 12, color: MUTED }}>Cargando…</span> : detalle.error ? <span style={{ fontSize: 12 }}>No se pudo cargar el detalle.</span> : (
        <div style={{ display: "grid", gridTemplateColumns: compacto ? "1fr" : "1fr 1fr", gap: 20 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Mes a mes (planilla de comisiones)</div>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th style={th}>Mes</th><th style={{ ...th, textAlign: "right" }}>Proyectado</th><th style={{ ...th, textAlign: "right" }}>Real</th><th style={{ ...th, textAlign: "right" }}>Gastos comerciales</th></tr></thead>
              <tbody>{detalle.meses.map((m: any) => (
                <tr key={m.periodo} style={{ borderTop: BORDE }}><td style={td}>{MESES[Number(m.periodo.slice(5, 7)) - 1]} {m.periodo.slice(0, 4)}</td>
                  <td style={{ ...td, ...num }}>{formatCurrency(m.proyectado || 0)}</td><td style={{ ...td, ...num }}>{m.real == null ? <span style={{ color: MUTED }} title="El real aparece cuando el mes termina">—</span> : formatCurrency(m.real)}</td><td style={{ ...td, ...num }}>{formatCurrency(m.gastos || 0)}</td></tr>))}</tbody>
            </table>
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Facturas del proyecto en el sistema ({detalle.facturas.length})</div>
            {detalle.facturas.length === 0 ? <div style={{ fontSize: 12, color: MUTED }}>Ninguna factura emitida tiene este proyecto en el período.</div> : (
              <div style={{ maxHeight: 240, overflowY: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr><th style={th}>Comprobante</th><th style={th}>Cliente</th><th style={{ ...th, textAlign: "right" }}>Neto</th><th style={th}>Cobro</th></tr></thead>
                  <tbody>{detalle.facturas.map((f: any) => (
                    <tr key={f.id} style={{ borderTop: BORDE }}><td style={{ ...td, fontFamily: "monospace" }}>{f.numero}<div style={{ fontSize: 10, color: MUTED }}>{formatDate(f.fecha_emision)}</div></td>
                      <td style={td}>{f.cliente}</td><td style={{ ...td, ...num }}>{formatCurrency(f.neto)}</td>
                      <td style={td}>{f.estado_cobro === "Cobrado" ? `Cobrada ${formatDate(f.fecha_cobro)}` : f.estado_cobro === "No cobrado" ? "Pendiente" : f.estado}</td></tr>))}</tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </td></tr>
  );

  const caja = (titulo: string, valor: string, color?: string, nota?: string) => (
    <div style={{ background: "var(--color-card)", border: BORDE, borderRadius: 10, padding: "10px 14px" }}>
      <div style={{ fontSize: 11, color: MUTED }}>{titulo}</div>
      <div style={{ fontSize: 17, fontWeight: 700, color }}>{valor}</div>
      {nota && <div style={{ fontSize: 10, color: MUTED }}>{nota}</div>}
    </div>
  );

  return (
    <div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
        <span style={{ fontSize: 12, color: MUTED }}>Período:</span>
        <select aria-label="Año" value={anio} onChange={e => setAnio(e.target.value)} style={sel}>{aniosOpc.map(a => <option key={a} value={a}>{a}</option>)}</select>
        <select aria-label="Desde el mes" value={mesDesde} onChange={e => { const v = Number(e.target.value); setMesDesde(v); if (v > mesHasta) setMesHasta(v); }} style={sel}>{MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
        <span style={{ fontSize: 12, color: MUTED }}>a</span>
        <select aria-label="Hasta el mes" value={mesHasta} onChange={e => { const v = Number(e.target.value); setMesHasta(v); if (v < mesDesde) setMesDesde(v); }} style={sel}>{MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
        <button style={btnSec} onClick={() => { setMesDesde(1); setMesHasta(12); }}>Año completo</button>
        <button style={btnSec} onClick={() => { setMesDesde(1); setMesHasta(anio === String(hoy.getFullYear()) ? hoy.getMonth() + 1 : 12); }}>Hasta hoy</button>
      </div>

      {cargando ? <div style={{ padding: 30, color: MUTED }}>Cargando…</div> : !data ? <div style={{ padding: 30 }}>No se pudo cargar.</div> : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, marginBottom: 16 }}>
            {caja("Proyectado (acuerdos)", formatCurrency(tot.proyectado), undefined, "sin IVA, solo acuerdos en pesos")}
            {caja("Facturado (sin IVA)", formatCurrency(tot.facturado_neto), "var(--color-primary-text)", `con IVA ${formatCurrency(tot.facturado_total)}`)}
            {caja("Cobrado en el período", formatCurrency(tot.cobrado), "var(--color-positive-text)", "por fecha de cobro")}
            {caja("Saldo a cobrar hoy", formatCurrency(tot.saldo), "var(--color-warning-text)", "facturas aún no cobradas")}
            {data.planilla_total && caja("Gastos comerciales (planilla)", formatCurrency(data.planilla_total.gastos), undefined, "del área, en el período")}
          </div>

          <div style={{ background: "var(--color-card)", borderRadius: 12, border: BORDE, overflow: "auto", marginBottom: 18 }}>
            <div style={{ padding: "10px 14px", fontSize: 13, fontWeight: 700 }}>Por cliente · proyectado (acuerdos) vs real (facturado y cobrado) <span style={{ fontWeight: 400, fontSize: 11, color: MUTED }}>— clic en un cliente para ver el detalle</span></div>
            <TablaFiltrable<any>
              filas={clientes} rowKey={c => c.key} vacio="Sin clientes con acuerdos o facturación en el período"
              onFilaClick={c => abrir(c.key, "detalle")}
              filaExtra={c => (abierto === `detalle:${c.key}` ? panelCliente(c) : null)}
              columnas={[
                { key: "nombre", titulo: "Cliente", valor: c => c.nombre, render: c => <span style={{ fontWeight: 600 }}>{abierto === `detalle:${c.key}` ? "▾ " : "▸ "}{c.nombre}</span> },
                { key: "acuerdos", titulo: "Acuerdos", tipo: "numero", align: "right", valor: c => c.acuerdos, render: c => c.acuerdos ? `${c.acuerdos_vigentes} vigentes / ${c.acuerdos}` : <span style={{ color: MUTED }}>sin acuerdo</span> },
                { key: "comercial", titulo: "Comercial", valor: c => c.comerciales.join(", "), render: c => c.comerciales.join(", ") || "—" },
                { key: "proyectado", titulo: "Proyectado", tipo: "numero", align: "right", valor: c => c.proyectado, render: c => c.proyectado ? formatCurrency(c.proyectado) : "—" },
                { key: "fact", titulo: "Facturado s/IVA", tipo: "numero", align: "right", valor: c => c.facturado_neto, render: c => formatCurrency(c.facturado_neto) },
                { key: "pct", titulo: "% cumpl.", tipo: "numero", align: "right", valor: c => c.pct, render: c => <span style={{ color: colorPct(c.pct), fontWeight: 600 }}>{pct(c.pct)}</span> },
                { key: "factt", titulo: "Facturado c/IVA", tipo: "numero", align: "right", valor: c => c.facturado_total, render: c => formatCurrency(c.facturado_total) },
                { key: "cobrado", titulo: "Cobrado", tipo: "numero", align: "right", valor: c => c.cobrado, render: c => formatCurrency(c.cobrado) },
                { key: "saldo", titulo: "Saldo", tipo: "numero", align: "right", valor: c => c.saldo, render: c => c.saldo ? <b style={{ color: "var(--color-warning-text)" }}>{formatCurrency(c.saldo)}</b> : "—" },
              ]}
              pie={(f) => (
                <tr style={{ fontWeight: 700, background: "var(--c-surface)" }}>
                  <td colSpan={3}>Total de los {f.length} clientes que se ven</td>
                  <td style={{ textAlign: "right" }}>{formatCurrency(f.reduce((a, c) => a + c.proyectado, 0))}</td>
                  <td style={{ textAlign: "right" }}>{formatCurrency(f.reduce((a, c) => a + c.facturado_neto, 0))}</td><td />
                  <td style={{ textAlign: "right" }}>{formatCurrency(f.reduce((a, c) => a + c.facturado_total, 0))}</td>
                  <td style={{ textAlign: "right" }}>{formatCurrency(f.reduce((a, c) => a + c.cobrado, 0))}</td>
                  <td style={{ textAlign: "right" }}>{formatCurrency(f.reduce((a, c) => a + c.saldo, 0))}</td>
                </tr>
              )}
            />
            <div style={{ padding: "8px 14px", fontSize: 11, color: MUTED }}>
              El proyectado de los acuerdos es el importe mensual × los meses del período dentro de su vigencia (solo pesos; un acuerdo sin fecha de inicio o en otra moneda no se suma). Un cliente sin acuerdo cargado muestra “—”: no se estima.
            </div>
          </div>

          <div style={{ background: "var(--color-card)", borderRadius: 12, border: BORDE, overflow: "auto" }}>
            <div style={{ padding: "10px 14px", fontSize: 13, fontWeight: 700 }}>Planilla de presupuesto comercial · proyectado, real y gastos comerciales por proyecto <span style={{ fontWeight: 400, fontSize: 11, color: MUTED }}>— clic para ver mes a mes</span></div>
            <TablaFiltrable<any>
              filas={planilla} rowKey={x => x.nombre} vacio="Sin datos de la planilla en el período"
              onFilaClick={x => abrir(x.nombre, "proyecto")}
              filaExtra={x => (abierto === `proyecto:${x.nombre}` ? panelProyecto(x) : null)}
              columnas={[
                { key: "nombre", titulo: "Proyecto", valor: x => x.nombre, render: x => <span style={{ fontWeight: 600 }}>{abierto === `proyecto:${x.nombre}` ? "▾ " : "▸ "}{x.nombre}</span> },
                { key: "proy", titulo: "Proyectado", tipo: "numero", align: "right", valor: x => x.proyectado, render: x => formatCurrency(x.proyectado) },
                { key: "real", titulo: "Real (planilla)", tipo: "numero", align: "right", valor: x => x.real, render: x => x.real == null ? <span style={{ color: MUTED }} title="El real aparece cuando el mes termina">—</span> : formatCurrency(x.real) },
                { key: "pct", titulo: "% cumpl.", tipo: "numero", align: "right", valor: x => x.pct, render: x => <span style={{ color: colorPct(x.pct), fontWeight: 600 }}>{pct(x.pct)}</span> },
                { key: "gastos", titulo: "Gastos comerciales", tipo: "numero", align: "right", valor: x => x.gastos, render: x => formatCurrency(x.gastos) },
                { key: "fs", titulo: "Facturado en el sistema", tipo: "numero", align: "right", valor: x => x.facturado_sistema, render: x => x.facturado_sistema == null ? <span style={{ color: MUTED }}>sin facturas con este proyecto</span> : formatCurrency(x.facturado_sistema) },
              ]}
              pie={(f) => (
                <tr style={{ fontWeight: 700, background: "var(--c-surface)" }}>
                  <td>Total de los {f.length} proyectos que se ven</td>
                  <td style={{ textAlign: "right" }}>{formatCurrency(f.reduce((a, x) => a + x.proyectado, 0))}</td>
                  <td style={{ textAlign: "right" }}>{formatCurrency(f.reduce((a, x) => a + (x.real ?? 0), 0))}</td><td />
                  <td style={{ textAlign: "right" }}>{formatCurrency(f.reduce((a, x) => a + x.gastos, 0))}</td><td />
                </tr>
              )}
            />
            <div style={{ padding: "8px 14px", fontSize: 11, color: MUTED }}>Datos de la planilla de comisiones del área comercial. “Facturado en el sistema” suma las facturas emitidas cuyo proyecto coincide con el nombre.</div>
          </div>
        </>
      )}
    </div>
  );
}
