"use client";

import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { formatCurrency, formatDate } from "@/lib/utils";

const pdfUrl = (p: string) => (p ? `/api/pdf/${p.replace(/^facturas-pdf\//, "").split("/").map(encodeURIComponent).join("/")}` : "");
const TIPO: Record<string, string> = { ganancias: "Ganancias (11408)", iibb: "IIBB (11409)" };
const suma = (f: any[], k = "importe") => f.reduce((s, x) => s + Number(x[k] || 0), 0);

function Seccion({ titulo, nota, children, n, total }: { titulo: string; nota?: string; children: any; n: number; total: number }) {
  return (
    <section style={{ marginBottom: 28 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>{titulo} <span style={{ color: "var(--c-text-muted)", fontWeight: 500 }}>· {n} · {formatCurrency(total)}</span></h2>
      {nota && <p style={{ color: "var(--c-text-muted)", fontSize: 12, marginBottom: 8 }}>{nota}</p>}
      <div style={{ overflowX: "auto" }}>{children}</div>
    </section>
  );
}

export default function RetencionesSufridasPage() {
  const [d, setD] = useState<any>(null);
  const [soloCliente, setSoloCliente] = useState("");
  useEffect(() => { fetch("/api/retenciones-sufridas").then(r => r.json()).then(setD); }, []);
  const aPedir = d?.a_pedir?.filter((x: any) => !soloCliente || x.cliente === soloCliente) ?? [];
  return (
    <AppLayout>
      <div style={{ padding: 24 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Retenciones sufridas</h1>
        <p style={{ color: "var(--c-text-muted)", fontSize: 13, marginBottom: 20 }}>
          Retenciones que hacen los clientes al pagar. Las que tienen certificado van a 11408 (Ganancias) o 11409 (IIBB); las que no, quedan en 11413 «Retención sin identificar» hasta que llegue el certificado (igual que en Tango). La clasificación definitiva la confirma la contadora.
        </p>
        {!d ? <p>Cargando…</p> : d.error ? <p>{d.error}</p> : (
          <>
            <Seccion titulo="Certificados cargados (2026)" n={d.certificados.length} total={suma(d.certificados)} nota="Importe exacto de la planilla 09_Retenciones_en_Cobros del paquete, con el PDF del certificado.">
              <table className="table" style={{ width: "100%", fontSize: 12 }}>
                <thead><tr><th>Fecha</th><th>Cliente</th><th>Facturas</th><th>Impuesto</th><th>Certificado</th><th style={{ textAlign: "right" }}>Importe</th><th>Recibo</th><th></th></tr></thead>
                <tbody>{d.certificados.map((x: any) => (
                  <tr key={x.id}><td>{formatDate(x.fecha)}</td><td>{x.cliente}</td><td>{x.facturas}</td><td>{TIPO[x.tipo] || x.tipo}</td><td>{x.certificado_numero}</td>
                    <td style={{ textAlign: "right" }}>{formatCurrency(x.importe)}</td><td>{x.recibo}</td><td><a href={pdfUrl(x.certificado_path)} target="_blank" rel="noreferrer">PDF</a></td></tr>
                ))}</tbody>
              </table>
            </Seccion>
            {d.informadas.length > 0 && (
              <Seccion titulo="Informadas sin certificado cargado" n={d.informadas.length} total={suma(d.informadas)}>
                <table className="table" style={{ width: "100%", fontSize: 12 }}>
                  <thead><tr><th>Fecha</th><th>Cliente</th><th>Facturas</th><th>Impuesto</th><th style={{ textAlign: "right" }}>Importe</th><th>Detalle</th></tr></thead>
                  <tbody>{d.informadas.map((x: any) => (
                    <tr key={x.id}><td>{formatDate(x.fecha)}</td><td>{x.cliente}</td><td>{x.facturas}</td><td>{TIPO[x.tipo] || x.tipo}</td><td style={{ textAlign: "right" }}>{formatCurrency(x.importe)}</td><td>{x.fuente}. {x.observaciones}</td></tr>
                  ))}</tbody>
                </table>
              </Seccion>
            )}
            <Seccion titulo="Certificados a pedir" n={aPedir.length} total={suma(aPedir)} nota="Cobros por menos que la factura sin certificado de retención. Pedirlo al cliente con la factura y la fecha.">
              <div style={{ marginBottom: 10, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <select className="input" style={{ maxWidth: 320 }} value={soloCliente} onChange={e => setSoloCliente(e.target.value)}>
                  <option value="">Todos los clientes</option>
                  {d.por_cliente.map((c: any) => <option key={c.cliente} value={c.cliente}>{c.cliente} · {c.cantidad} · {formatCurrency(c.importe)}</option>)}
                </select>
              </div>
              <table className="table" style={{ width: "100%", fontSize: 12 }}>
                <thead><tr><th>Cliente</th><th>Facturas</th><th>Fecha del cobro</th><th>Recibo</th><th style={{ textAlign: "right" }}>Retención a certificar</th></tr></thead>
                <tbody>{aPedir.map((x: any) => (
                  <tr key={x.recibo_id}><td>{x.cliente}</td><td>{x.facturas}</td><td>{formatDate(x.fecha)}</td><td>{x.recibo}{x.numero_tango ? ` (${x.numero_tango})` : ""}</td><td style={{ textAlign: "right" }}>{formatCurrency(x.importe)}</td></tr>
                ))}</tbody>
              </table>
            </Seccion>
            {d.por_recibo_tango?.length > 0 && (
              <Seccion titulo="Por recibo de Tango, sin factura única (a revisar por Ro)" n={d.por_recibo_tango.length} total={suma(d.por_recibo_tango)} nota="Como en Tango, la retención queda asociada al recibo y a la cuenta de la planilla, aunque no haya una factura única. No genera asiento hasta que se asigne la factura (para no tocar el saldo de Deudores por Ventas).">
                <table className="table" style={{ width: "100%", fontSize: 12 }}>
                  <thead><tr><th>Fecha</th><th>Recibo Tango</th><th>Leyenda</th><th>Cuenta</th><th style={{ textAlign: "right" }}>Importe</th></tr></thead>
                  <tbody>{d.por_recibo_tango.map((x: any) => (
                    <tr key={x.id}><td>{formatDate(x.fecha)}</td><td>{x.recibo_tango}</td><td>{x.leyenda}</td><td>{x.cuenta_codigo}{x.tipo === "ganancias" ? " Ganancias" : x.tipo === "iibb" ? " IIBB" : " sin identificar"}</td><td style={{ textAlign: "right" }}>{formatCurrency(x.importe)}</td></tr>
                  ))}</tbody>
                </table>
              </Seccion>
            )}
            <Seccion titulo="Clasificadas por Tango (2024-2025), sin certificado en el paquete" n={d.tango.length} total={suma(d.tango)} nota="Surgen de los asientos de Tesorería de Tango (Ganancias 11408 / IIBB 11409). Los certificados no están en el paquete.">
              <table className="table" style={{ width: "100%", fontSize: 12 }}>
                <thead><tr><th>Fecha</th><th>Cliente</th><th>Facturas</th><th>Impuesto</th><th style={{ textAlign: "right" }}>Importe</th><th>Recibo</th></tr></thead>
                <tbody>{d.tango.map((x: any) => (
                  <tr key={x.id}><td>{formatDate(x.fecha)}</td><td>{x.cliente}</td><td>{x.facturas}</td><td>{TIPO[x.tipo] || x.tipo}</td><td style={{ textAlign: "right" }}>{formatCurrency(x.importe)}</td><td>{x.recibo}</td></tr>
                ))}</tbody>
              </table>
            </Seccion>
          </>
        )}
      </div>
    </AppLayout>
  );
}
