"use client";

import { useEffect, useMemo, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { formatCurrency, formatDate } from "@/lib/utils";
import { TablaFiltrable } from "@/components/TablaFiltrable";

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

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const selSt: React.CSSProperties = { padding: "6px 10px", border: "0.5px solid var(--c-line)", borderRadius: 8, background: "var(--color-card)", color: "var(--color-text)", fontSize: 13 };
const importeSt: React.CSSProperties = { textAlign: "right" };
const filaTotal = (n: number, total: number, cols: number, antes: number) => (
  <tr style={{ fontWeight: 700, background: "var(--c-surface)" }}>
    <td colSpan={antes} style={{ textAlign: "right" }}>Total de las {n} filas que se ven</td>
    <td style={importeSt}>{formatCurrency(total)}</td>
    <td colSpan={cols - antes - 1}></td>
  </tr>
);

export default function RetencionesSufridasPage() {
  const [d, setD] = useState<any>(null);
  const [soloCliente, setSoloCliente] = useState("");
  // Período: año, mes y/o desde-hasta (se combinan). Sin nada elegido se ve todo.
  const [anio, setAnio] = useState("");
  const [mes, setMes] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  useEffect(() => { fetch("/api/retenciones-sufridas").then(r => r.json()).then(setD); }, []);

  const enPeriodo = (fecha: string) => {
    const f = String(fecha || "").slice(0, 10);
    if (anio && f.slice(0, 4) !== anio) return false;
    if (mes && f.slice(5, 7) !== mes) return false;
    if (desde && f < desde) return false;
    if (hasta && f > hasta) return false;
    return true;
  };
  const hayPeriodo = !!(anio || mes || desde || hasta);
  const quitarPeriodo = () => { setAnio(""); setMes(""); setDesde(""); setHasta(""); };
  const filtrar = (lista: any[] | undefined, campo = "fecha") => (lista ?? []).filter(x => enPeriodo(x[campo]));

  const anios: string[] = useMemo(() => {
    const todas = [...(d?.certificados ?? []), ...(d?.informadas ?? []), ...(d?.tango ?? []), ...(d?.por_recibo_tango ?? []), ...(d?.a_pedir ?? [])];
    return Array.from(new Set<string>(todas.map(x => String(x.fecha || "").slice(0, 4)).filter(Boolean))).sort().reverse();
  }, [d]);

  const certificados = filtrar(d?.certificados), informadas = filtrar(d?.informadas), tango = filtrar(d?.tango), porRecibo = filtrar(d?.por_recibo_tango);
  const aPedir = filtrar(d?.a_pedir).filter((x: any) => !soloCliente || x.cliente === soloCliente);
  // Retenciones efectivamente informadas en el período (los certificados a pedir todavía no son una retención confirmada)
  const todas = [...certificados, ...informadas, ...tango, ...porRecibo];
  const porTipo = (t: string) => suma(todas.filter(x => x.tipo === t));

  const colsComunes = (conFacturas = true) => [
    { key: "fecha", titulo: "Fecha", tipo: "fecha" as const, valor: (x: any) => x.fecha, render: (x: any) => formatDate(x.fecha) },
    { key: "cliente", titulo: "Cliente", valor: (x: any) => x.cliente },
    ...(conFacturas ? [{ key: "facturas", titulo: "Facturas", valor: (x: any) => x.facturas }] : []),
    { key: "tipo", titulo: "Impuesto", valor: (x: any) => TIPO[x.tipo] || x.tipo },
  ];
  const colImporte = { key: "importe", titulo: "Importe", tipo: "numero" as const, align: "right" as const, valor: (x: any) => Number(x.importe), render: (x: any) => formatCurrency(x.importe) };

  return (
    <AppLayout>
      <div style={{ padding: 24 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Retenciones sufridas</h1>
        <p style={{ color: "var(--c-text-muted)", fontSize: 13, marginBottom: 16 }}>
          Retenciones que hacen los clientes al pagar. Las que tienen certificado van a 11408 (Ganancias) o 11409 (IIBB); las que no, quedan en 11413 «Retención sin identificar» hasta que llegue el certificado (igual que en Tango).
        </p>
        <div role="group" aria-label="Período" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
          <select aria-label="Año" value={anio} onChange={e => setAnio(e.target.value)} style={selSt}>
            <option value="">Todos los años</option>
            {anios.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <select aria-label="Mes" value={mes} onChange={e => setMes(e.target.value)} style={selSt}>
            <option value="">Todos los meses</option>
            {MESES.map((m, i) => <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>)}
          </select>
          <label style={{ fontSize: 12, display: "inline-flex", gap: 6, alignItems: "center" }}>Desde <input type="date" value={desde} onChange={e => setDesde(e.target.value)} style={selSt} /></label>
          <label style={{ fontSize: 12, display: "inline-flex", gap: 6, alignItems: "center" }}>Hasta <input type="date" value={hasta} onChange={e => setHasta(e.target.value)} style={selSt} /></label>
          {hayPeriodo && <button type="button" onClick={quitarPeriodo} style={{ ...selSt, cursor: "pointer" }}>Quitar período</button>}
        </div>
        {!d ? <p>Cargando…</p> : d.error ? <p>{d.error}</p> : (
          <>
            <div role="status" style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 22 }}>
              {([["Retenciones informadas" + (hayPeriodo ? " del período" : ""), `${todas.length}`, formatCurrency(suma(todas))], ["Ganancias (11408)", "", formatCurrency(porTipo("ganancias"))], ["IIBB (11409)", "", formatCurrency(porTipo("iibb"))], ["Certificados a pedir", `${aPedir.length}`, formatCurrency(suma(aPedir))]] as const).map(([k, n, v]) => (
                <div key={k} style={{ background: "var(--color-card)", border: "0.5px solid var(--color-border)", borderRadius: 10, padding: "10px 16px", minWidth: 190 }}>
                  <div style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>{k}{n ? ` · ${n}` : ""}</div>
                  <div style={{ fontSize: 17, fontWeight: 700 }}>{v}</div>
                </div>
              ))}
            </div>
            <Seccion titulo="Certificados cargados (2026)" n={certificados.length} total={suma(certificados)} nota="Importe exacto de la planilla 09_Retenciones_en_Cobros del paquete, con el PDF del certificado.">
              <TablaFiltrable<any> filas={certificados} rowKey={x => x.id} vacio="Sin certificados en el período"
                columnas={[...colsComunes(), { key: "cert", titulo: "Certificado", valor: (x: any) => x.certificado_numero }, colImporte, { key: "recibo", titulo: "Recibo", valor: (x: any) => x.recibo },
                  { key: "pdf", titulo: "", filtrable: false, render: (x: any) => <a href={pdfUrl(x.certificado_path)} target="_blank" rel="noreferrer">PDF</a> }]}
                pie={(f, n) => filaTotal(f.length, suma(f), n, 5)} />
            </Seccion>
            {informadas.length > 0 && (
              <Seccion titulo="Informadas sin certificado cargado" n={informadas.length} total={suma(informadas)}>
                <TablaFiltrable<any> filas={informadas} rowKey={x => x.id}
                  columnas={[...colsComunes(), colImporte, { key: "detalle", titulo: "Detalle", valor: (x: any) => `${x.fuente || ""}. ${x.observaciones || ""}` }]}
                  pie={(f, n) => filaTotal(f.length, suma(f), n, 4)} />
              </Seccion>
            )}
            <Seccion titulo="Certificados a pedir" n={aPedir.length} total={suma(aPedir)} nota="Cobros por menos que la factura sin certificado de retención. Pedirlo al cliente con la factura y la fecha.">
              <div style={{ marginBottom: 10, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <select className="input" style={{ maxWidth: 320 }} value={soloCliente} onChange={e => setSoloCliente(e.target.value)}>
                  <option value="">Todos los clientes</option>
                  {d.por_cliente.map((c: any) => <option key={c.cliente} value={c.cliente}>{c.cliente} · {c.cantidad} · {formatCurrency(c.importe)}</option>)}
                </select>
              </div>
              <TablaFiltrable<any> filas={aPedir} rowKey={x => x.recibo_id}
                columnas={[{ key: "cliente", titulo: "Cliente", valor: (x: any) => x.cliente }, { key: "facturas", titulo: "Facturas", valor: (x: any) => x.facturas },
                  { key: "fecha", titulo: "Fecha del cobro", tipo: "fecha", valor: (x: any) => x.fecha, render: (x: any) => formatDate(x.fecha) },
                  { key: "recibo", titulo: "Recibo", valor: (x: any) => x.recibo, render: (x: any) => `${x.recibo}${x.numero_tango ? ` (${x.numero_tango})` : ""}` },
                  { key: "importe", titulo: "Retención a certificar", tipo: "numero", align: "right", valor: (x: any) => Number(x.importe), render: (x: any) => formatCurrency(x.importe) }]}
                pie={(f, n) => filaTotal(f.length, suma(f), n, 4)} />
            </Seccion>
            {porRecibo.length > 0 && (
              <Seccion titulo="Por recibo de Tango, sin factura única (a revisar por Ro)" n={porRecibo.length} total={suma(porRecibo)} nota="Como en Tango, la retención queda asociada al recibo y a la cuenta de la planilla, aunque no haya una factura única. No genera asiento hasta que se asigne la factura (para no tocar el saldo de Deudores por Ventas).">
                <TablaFiltrable<any> filas={porRecibo} rowKey={x => x.id}
                  columnas={[{ key: "fecha", titulo: "Fecha", tipo: "fecha", valor: (x: any) => x.fecha, render: (x: any) => formatDate(x.fecha) },
                    { key: "recibo", titulo: "Recibo Tango", valor: (x: any) => x.recibo_tango }, { key: "leyenda", titulo: "Leyenda", valor: (x: any) => x.leyenda },
                    { key: "cuenta", titulo: "Cuenta", valor: (x: any) => `${x.cuenta_codigo}${x.tipo === "ganancias" ? " Ganancias" : x.tipo === "iibb" ? " IIBB" : " sin identificar"}` }, colImporte]}
                  pie={(f, n) => filaTotal(f.length, suma(f), n, 4)} />
              </Seccion>
            )}
            <Seccion titulo="Clasificadas por Tango (2024-2025), sin certificado en el paquete" n={tango.length} total={suma(tango)} nota="Surgen de los asientos de Tesorería de Tango (Ganancias 11408 / IIBB 11409). Los certificados no están en el paquete.">
              <TablaFiltrable<any> filas={tango} rowKey={x => x.id}
                columnas={[...colsComunes(), colImporte, { key: "recibo", titulo: "Recibo", valor: (x: any) => x.recibo }]}
                pie={(f, n) => filaTotal(f.length, suma(f), n, 4)} />
            </Seccion>
          </>
        )}
      </div>
    </AppLayout>
  );
}
