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
            <Tabla titulo="Facturas recibidas a revisar" filas={d.recibidas} vacio="No hay facturas recibidas a revisar." />
            <Tabla titulo="Facturas emitidas a revisar" filas={d.emitidas} vacio="No hay facturas emitidas a revisar." />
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
