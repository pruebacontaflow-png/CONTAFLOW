"use client";

import { TablaFiltrable } from "@/components/TablaFiltrable";
import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { formatCurrency, formatDate } from "@/lib/utils";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const pdfUrl = (p: string) => (p ? `/api/pdf/${p.replace(/^facturas-pdf\//, "").split("/").map(encodeURIComponent).join("/")}` : "");
const sel: React.CSSProperties = { padding: "6px 10px", border: "0.5px solid var(--c-line)", borderRadius: 8, background: "var(--color-card)", color: "var(--color-text)", fontSize: 13 };

/** Retenciones practicadas a proveedores: pantalla de solo lectura para la contadora (con exportación a Excel si la quiere). */
export default function RetencionesPracticadasPage() {
  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState<number>(hoy.getMonth() + 1);
  const [quincena, setQuincena] = useState<number>(0);
  const [d, setD] = useState<any>(null);
  const [cargando, setCargando] = useState(false);

  const qs = `anio=${anio}${mes ? `&mes=${mes}` : ""}${quincena ? `&quincena=${quincena}` : ""}`;
  useEffect(() => {
    setCargando(true);
    fetch(`/api/retenciones/practicadas?${qs}`).then(r => r.json()).then(x => { setD(x); setCargando(false); }).catch(() => setCargando(false));
  }, [qs]);

  const link = (p: string, t: string) => p ? <a href={pdfUrl(p)} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>{t}</a> : null;

  return (
    <AppLayout>
      <div style={{ padding: 24 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Retenciones practicadas</h1>
        <p style={{ color: "var(--c-text-muted)", fontSize: 13, marginBottom: 16 }}>
          Retenciones que ContaFlow le hace a los proveedores al pagar, por fecha de pago. Pantalla de consulta: no se modifica nada desde acá.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
          <select aria-label="Año" style={sel} value={anio} onChange={e => setAnio(Number(e.target.value))}>
            {[2024, 2025, 2026, 2027].map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <select aria-label="Mes" style={sel} value={mes} onChange={e => setMes(Number(e.target.value))}>
            <option value={0}>Todo el año</option>
            {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <select aria-label="Quincena" style={sel} value={quincena} onChange={e => setQuincena(Number(e.target.value))}>
            <option value={0}>Todo el mes</option>
            <option value={1}>1ª quincena (1 al 15)</option>
            <option value={2}>2ª quincena (16 a fin de mes)</option>
          </select>
          <a href={`/api/retenciones/excel?${qs}`} className="btn-secondary" style={{ ...sel, textDecoration: "none", fontWeight: 600 }}>Exportar a Excel</a>
        </div>

        {!d || cargando ? <p>Cargando…</p> : d.error ? <p>{d.error}</p> : (
          <>
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap", marginBottom: 16, fontSize: 13 }}>
              <div><div style={{ color: "var(--c-text-muted)" }}>Retenciones</div><b style={{ fontSize: 18 }}>{d.totales.cantidad}</b></div>
              <div><div style={{ color: "var(--c-text-muted)" }}>Base</div><b style={{ fontSize: 18 }}>{formatCurrency(d.totales.base)}</b></div>
              <div><div style={{ color: "var(--c-text-muted)" }}>Total retenido</div><b style={{ fontSize: 18 }}>{formatCurrency(d.totales.importe)}</b></div>
              {Object.entries(d.totales.por_regimen as Record<string, any>).map(([k, v]) => (
                <div key={k}><div style={{ color: "var(--c-text-muted)" }}>{k}</div><b>{formatCurrency(v.importe)}</b> <span style={{ color: "var(--c-text-muted)" }}>({v.cantidad})</span></div>
              ))}
            </div>
            {d.filas.length === 0 ? <p style={{ color: "var(--c-text-muted)" }}>No hay retenciones en ese período.</p> : (
              <div style={{ overflowX: "auto" }}>
                <TablaFiltrable<any> filas={d.filas} rowKey={x => x.id} className="table"
                  columnas={[
                    { key: "fecha", titulo: "Fecha de pago", tipo: "fecha", valor: x => x.fecha_pago, render: x => formatDate(x.fecha_pago) },
                    { key: "proveedor", titulo: "Proveedor", valor: x => x.proveedor },
                    { key: "cuit", titulo: "CUIT", valor: x => x.cuit },
                    { key: "facturas", titulo: "Factura", valor: x => x.facturas || "", render: x => x.facturas || "—" },
                    { key: "op", titulo: "OP", valor: x => x.op_numero },
                    { key: "regimen", titulo: "Régimen", valor: x => `${x.codigo_regimen ? `${x.codigo_regimen} · ` : ""}${x.regimen}` },
                    { key: "base", titulo: "Base", tipo: "numero", align: "right", valor: x => Number(x.base), render: x => formatCurrency(x.base) },
                    { key: "alicuota", titulo: "Alícuota", tipo: "numero", align: "right", valor: x => Number(x.alicuota), render: x => Number(x.alicuota) > 0 ? `${Number(x.alicuota).toLocaleString("es-AR", { maximumFractionDigits: 4 })} %` : "—" },
                    { key: "importe", titulo: "Retención", tipo: "numero", align: "right", valor: x => Number(x.importe), cellStyle: { fontWeight: 600 }, render: x => formatCurrency(x.importe) },
                    { key: "cert", titulo: "Certificado", valor: x => x.certificado || "", render: x => x.certificado || "—" },
                    { key: "docs", titulo: "Documentos", filtrable: false, cellStyle: { whiteSpace: "nowrap" }, render: x => (
                      <>
                        {link(x.certificado_path, "Certificado")}
                        {x.op_pdf ? link(x.op_pdf, "OP") : <a href={`/api/ordenes-pago/${x.op_id}/pdf`} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>OP</a>}
                        {link(x.comprobante_path, "Comprobante")}
                        {link(x.factura_pdf, "Factura")}
                      </>
                    ) },
                  ]}
                  pie={(f, n) => (
                    <tr style={{ fontWeight: 700, background: "var(--c-surface)" }}>
                      <td colSpan={6} style={{ textAlign: "right" }}>Total de las {f.length} retenciones que se ven</td>
                      <td style={{ textAlign: "right" }}>{formatCurrency(f.reduce((a, x) => a + Number(x.base || 0), 0))}</td>
                      <td></td>
                      <td style={{ textAlign: "right" }}>{formatCurrency(f.reduce((a, x) => a + Number(x.importe || 0), 0))}</td>
                      <td colSpan={n - 9}></td>
                    </tr>
                  )} />
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}
