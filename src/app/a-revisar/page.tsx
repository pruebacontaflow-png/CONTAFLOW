"use client";

import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { formatCurrency, formatDate } from "@/lib/utils";

const pdfUrl = (p: string) => (p ? `/api/pdf/${p.replace(/^facturas-pdf\//, "").split("/").map(encodeURIComponent).join("/")}` : "");

function Tabla({ titulo, filas, vacio }: { titulo: string; filas: any[]; vacio: string }) {
  const total = filas.reduce((s, f) => s + Number(f.importe_total || 0), 0);
  return (
    <section style={{ marginBottom: 28 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>{titulo} <span style={{ color: "var(--c-text-muted)", fontWeight: 500 }}>· {filas.length} comprobantes · {formatCurrency(total)}</span></h2>
      {filas.length === 0 ? <p style={{ color: "var(--c-text-muted)", fontSize: 13 }}>{vacio}</p> : (
        <div style={{ overflowX: "auto" }}>
          <table className="table" style={{ width: "100%", fontSize: 12 }}>
            <thead><tr><th>Fecha</th><th>Entidad</th><th>Comprobante</th><th style={{ textAlign: "right" }}>Importe</th><th>Motivo</th><th></th></tr></thead>
            <tbody>
              {filas.map(f => (
                <tr key={f.id}>
                  <td>{formatDate(f.fecha_emision)}</td><td>{f.entidad}</td>
                  <td>{f.tipo_comprobante} {f.punto_venta}-{f.numero}</td>
                  <td style={{ textAlign: "right" }}>{formatCurrency(f.importe_total)}</td>
                  <td style={{ maxWidth: 360 }}>{f.motivo_revision || "—"}</td>
                  <td>{f.pdf_path ? <a href={pdfUrl(f.pdf_path)} target="_blank" rel="noreferrer">PDF</a> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const ESTADO_FAC: Record<string, string> = { pagada: "Pagada", pendiente_pago: "Pendiente de pago", anulada: "Anulada", nc_aplicada: "NC aplicada", a_revisar: "A revisar" };

/** Facturas recibidas sin centro de costo («A revisar») y las que se completaron por historial del proveedor. Con filtro. */
function SinCentro({ filas }: { filas: any[] }) {
  const [ver, setVer] = useState<"a_revisar" | "historial" | "todas">("a_revisar");
  const [texto, setTexto] = useState("");
  const [soloVigentes, setSoloVigentes] = useState(false);
  const aRev = filas.filter(f => f.centro_origen === "a_revisar").length, porHist = filas.length - aRev;
  const q = texto.trim().toLowerCase();
  const vis = filas.filter(f => (ver === "todas" || f.centro_origen === ver)
    && (!soloVigentes || !["anulada", "nc_aplicada"].includes(f.estado))
    && (!q || `${f.entidad} ${f.numero} ${f.centro_costo} ${f.centro_nota}`.toLowerCase().includes(q)));
  const total = vis.reduce((s, f) => s + Number(f.importe_total || 0), 0);
  return (
    <section style={{ marginBottom: 28 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Facturas recibidas sin centro de costo <span style={{ color: "var(--c-text-muted)", fontWeight: 500 }}>· {aRev} a revisar · {porHist} asignadas por historial</span></h2>
      <p style={{ color: "var(--c-text-muted)", fontSize: 12, marginBottom: 8 }}>
        «A revisar»: el proveedor usa varios centros o nunca tuvo uno, así que no se asignó ninguno. «Por historial»: el proveedor usa el mismo centro en el 80 % o más de sus facturas, y se completó solo; se puede cambiar editando la factura.
      </p>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
        <select aria-label="Mostrar" value={ver} onChange={e => setVer(e.target.value as any)} style={{ width: "auto", fontSize: 12, padding: "5px 10px" }}>
          <option value="a_revisar">A revisar (sin centro)</option><option value="historial">Asignadas por historial</option><option value="todas">Todas</option>
        </select>
        <input aria-label="Buscar" placeholder="Buscar proveedor, número o centro" value={texto} onChange={e => setTexto(e.target.value)} style={{ width: 240, fontSize: 12, padding: "5px 10px" }} />
        <label style={{ fontSize: 12, display: "flex", gap: 4, alignItems: "center" }}><input type="checkbox" checked={soloVigentes} onChange={e => setSoloVigentes(e.target.checked)} style={{ width: "auto" }} />Ocultar anuladas y NC aplicadas</label>
        <span style={{ fontSize: 12, color: "var(--c-text-muted)" }}>{vis.length} facturas · {formatCurrency(total)}</span>
      </div>
      {vis.length === 0 ? <p style={{ color: "var(--c-text-muted)", fontSize: 13 }}>No hay facturas con ese filtro.</p> : (
        <div style={{ overflowX: "auto", maxHeight: 420, overflowY: "auto" }}>
          <table className="table" style={{ width: "100%", fontSize: 12 }}>
            <thead><tr><th>Fecha</th><th>Proveedor</th><th>Comprobante</th><th>Estado</th><th style={{ textAlign: "right" }}>Importe</th><th>Centro</th><th>Detalle</th></tr></thead>
            <tbody>{vis.map(f => (
              <tr key={f.id}>
                <td>{formatDate(f.fecha_emision)}</td><td>{f.entidad}</td><td>{f.tipo_comprobante} {f.punto_venta}-{f.numero}</td><td>{ESTADO_FAC[f.estado] ?? f.estado}</td>
                <td style={{ textAlign: "right" }}>{formatCurrency(f.importe_total)}</td>
                <td>{f.centro_costo || <span style={{ color: "var(--color-warning-text)", fontWeight: 600 }}>A revisar</span>}</td>
                <td style={{ maxWidth: 420 }}>{f.centro_nota}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function ARevisarPage() {
  const [d, setD] = useState<any>(null);
  useEffect(() => { fetch("/api/a-revisar").then(r => r.json()).then(setD); }, []);
  return (
    <AppLayout>
      <div style={{ padding: 24 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>A revisar</h1>
        <p style={{ color: "var(--c-text-muted)", fontSize: 13, marginBottom: 20 }}>
          Comprobantes del paquete 2024-2026 que no se pueden clasificar como pagados ni como pendientes. No cuentan como deuda ni como cobranza, no entran en lotes de pago ni en el Cash Flow, hasta que se aclaren.
        </p>
        {!d ? <p>Cargando…</p> : d.error ? <p>{d.error}</p> : (
          <>
            {d.a_confirmar?.length > 0 && (
              <section style={{ marginBottom: 28 }}>
                <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>Para confirmar con Ro o la contadora <span style={{ color: "var(--c-text-muted)", fontWeight: 500 }}>· {d.a_confirmar.length}</span></h2>
                <div style={{ overflowX: "auto" }}>
                  <table className="table" style={{ width: "100%", fontSize: 12 }}>
                    <thead><tr><th>Tema</th><th>Referencia</th><th>Detalle</th><th style={{ textAlign: "right" }}>Importe</th></tr></thead>
                    <tbody>{d.a_confirmar.map((x: any) => (
                      <tr key={x.id}><td>{x.area}</td><td>{x.referencia}</td><td style={{ maxWidth: 520 }}>{x.detalle}</td><td style={{ textAlign: "right" }}>{x.importe ? formatCurrency(x.importe) : "—"}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              </section>
            )}
            <SinCentro filas={d.centros ?? []} />
            <Tabla titulo="Facturas recibidas a revisar" filas={d.recibidas} vacio="No hay facturas recibidas a revisar." />
            <Tabla titulo="Facturas emitidas a revisar" filas={d.emitidas} vacio="No hay facturas emitidas a revisar." />
            <section style={{ marginBottom: 28 }}>
              <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>Cobros con diferencia sin certificado <span style={{ color: "var(--c-text-muted)", fontWeight: 500 }}>· {d.cobros_con_diferencia.length} · {formatCurrency(d.cobros_con_diferencia.reduce((s: number, f: any) => s + Number(f.diferencia || 0), 0))}</span></h2>
              <p style={{ color: "var(--c-text-muted)", fontSize: 12, marginBottom: 8 }}>Entró por banco menos que el importe de la factura. La diferencia solo es retención sufrida si hay certificado; como el paquete no los trae, queda como saldo (cuenta 11413) hasta que se cargue el certificado.</p>
              <table className="table" style={{ width: "100%", fontSize: 12 }}>
                <thead><tr><th>Recibo</th><th>Fecha</th><th>Cliente</th><th style={{ textAlign: "right" }}>Entró</th><th style={{ textAlign: "right" }}>Diferencia</th></tr></thead>
                <tbody>{d.cobros_con_diferencia.map((f: any) => <tr key={f.id}><td><a href={`/recibos?buscar=${encodeURIComponent(f.numero)}`} style={{ textDecoration: "underline" }}>{f.numero}</a>{f.numero_tango ? <span style={{ color: "var(--c-text-muted)" }}> · {f.numero_tango}</span> : null}</td><td>{formatDate(f.fecha)}</td><td>{f.cliente}</td><td style={{ textAlign: "right" }}>{formatCurrency(f.importe)}</td><td style={{ textAlign: "right" }}>{formatCurrency(f.diferencia)}</td></tr>)}</tbody>
              </table>
            </section>
            <section style={{ marginBottom: 28 }}>
              <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>Facturas cobradas sin cobro identificado <span style={{ color: "var(--c-text-muted)", fontWeight: 500 }}>· {d.cobradas_sin_recibo.length} · {formatCurrency(d.cobradas_sin_recibo.reduce((s: number, f: any) => s + Number(f.importe_total || 0), 0))}</span></h2>
              <p style={{ color: "var(--c-text-muted)", fontSize: 12, marginBottom: 8 }}>El paquete las da por cobradas pero no trae el cobro (recibo de Tango ni crédito del extracto). No llevan recibo.</p>
              <table className="table" style={{ width: "100%", fontSize: 12 }}>
                <thead><tr><th>Fecha</th><th>Cliente</th><th>Comprobante</th><th style={{ textAlign: "right" }}>Importe</th></tr></thead>
                <tbody>{d.cobradas_sin_recibo.map((f: any) => <tr key={f.id}><td>{formatDate(f.fecha_emision)}</td><td>{f.cliente}</td><td>{f.tipo_comprobante} {f.punto_venta}-{f.numero}</td><td style={{ textAlign: "right" }}>{formatCurrency(f.importe_total)}</td></tr>)}</tbody>
              </table>
            </section>
            <section>
              <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>Pendientes de facturar <span style={{ color: "var(--c-text-muted)", fontWeight: 500 }}>· {d.pendientes_facturar.length} · {formatCurrency(d.pendientes_facturar.reduce((s: number, f: any) => s + Number(f.importe || 0), 0))}</span></h2>
              <p style={{ color: "var(--c-text-muted)", fontSize: 12, marginBottom: 8 }}>Servicios que el paquete marca como «Sin facturar»: todavía no son factura, por eso no están en Facturas emitidas.</p>
              <table className="table" style={{ width: "100%", fontSize: 12 }}>
                <thead><tr><th>Cliente</th><th>Concepto</th><th>Período</th><th style={{ textAlign: "right" }}>Importe</th><th>Fuente</th></tr></thead>
                <tbody>{d.pendientes_facturar.map((f: any) => <tr key={f.id}><td>{f.cliente}</td><td>{f.concepto}</td><td>{f.periodo}</td><td style={{ textAlign: "right" }}>{formatCurrency(f.importe)}</td><td>{f.fuente}</td></tr>)}</tbody>
              </table>
            </section>
          </>
        )}
      </div>
    </AppLayout>
  );
}
