"use client";

import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { formatCurrency } from "@/lib/utils";
import { SelectCentroCosto, SIN_CENTRO } from "@/components/SelectCentroCosto";

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const suma = (a: number[]) => a.reduce((s, n) => s + n, 0);
const corto = (n: number) => (Math.abs(n) < 0.005 ? "—" : n.toLocaleString("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: 0 }));
const th: React.CSSProperties = { textAlign: "right", whiteSpace: "nowrap" };
const td: React.CSSProperties = { textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };

export default function PyLPage() {
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [datos, setDatos] = useState<any>(null);
  const [centro, setCentro] = useState("");

  useEffect(() => {
    setDatos(null);
    fetch(`/api/resultados?anio=${anio}&por_centro=1${centro ? `&centro_costo=${encodeURIComponent(centro)}` : ""}`).then(r => (r.ok ? r.json() : null)).then(setDatos);
  }, [anio, centro]);

  const de = (tipo: string) => (datos?.cuentas ?? []).filter((c: any) => c.tipo === tipo && c.real.some((n: number) => n));
  const totales = (lista: any[]) => MESES.map((_, i) => suma(lista.map(c => c.real[i])));
  const ing = de("ingreso"), egr = de("egreso");
  const tIng = totales(ing), tEgr = totales(egr);
  const resultado = tIng.map((n, i) => n - tEgr[i]);

  const filaTotal = (titulo: string, meses: number[], color: string) => (
    <tr style={{ background: "var(--c-surface)", fontWeight: 700 }}>
      <td style={{ color }}>{titulo}</td>
      {meses.map((n, i) => <td key={i} style={{ ...td, color: n < 0 ? "var(--color-negative-text)" : color }}>{corto(n)}</td>)}
      <td style={{ ...td, color: suma(meses) < 0 ? "var(--color-negative-text)" : color }}>{corto(suma(meses))}</td>
    </tr>
  );
  const filas = (lista: any[]) => lista.map((c: any) => (
    <tr key={c.id}>
      <td style={{ paddingLeft: "22px", whiteSpace: "nowrap" }}><span style={{ fontFamily: "monospace", color: "var(--c-text-muted)", marginRight: "8px" }}>{c.codigo}</span>{c.nombre}</td>
      {c.real.map((n: number, i: number) => <td key={i} style={td}>{corto(n)}</td>)}
      <td style={{ ...td, fontWeight: 600 }}>{corto(suma(c.real))}</td>
    </tr>
  ));

  return (
    <AppLayout>
      <div style={{ background: "var(--color-card)", borderBottom: "0.5px solid var(--color-border)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ fontSize: "16px", fontWeight: 600 }}>P&amp;L — Estado de resultados</div>
        <div style={{ display: "flex", gap: "8px" }}>
          <SelectCentroCosto value={centro} onChange={setCentro} style={{ width: "230px" }} />
          <select value={anio} onChange={e => setAnio(Number(e.target.value))} style={{ width: "120px" }}>
            {Array.from(new Set([anio, ...(datos?.anios ?? [])])).sort().reverse().map((a: any) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
      </div>

      <div style={{ padding: "24px 28px", overflow: "auto" }}>
        {!datos ? <div style={{ color: "var(--color-text-secondary)" }}>Cargando...</div> : (
          <>
            <div style={{ display: "flex", gap: "14px", marginBottom: "16px", flexWrap: "wrap" }}>
              {([["Ingresos", suma(tIng), "var(--color-positive-text)"], ["Egresos", suma(tEgr), "var(--color-warning-text)"], ["Resultado", suma(resultado), suma(resultado) < 0 ? "var(--color-negative-text)" : "var(--color-positive-text)"]] as const).map(([k, v, color]) => (
                <div key={k} style={{ background: "var(--color-card)", border: "0.5px solid var(--color-border)", borderRadius: "10px", padding: "12px 18px", minWidth: "210px" }}>
                  <div style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>{k} {anio}</div>
                  <div style={{ fontSize: "18px", fontWeight: 700, color }}>{formatCurrency(v)}</div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: "12px", color: "var(--color-warning-text)", marginBottom: "12px" }}>
              Sale de los asientos por fecha. {datos.borradores > 0 && `Incluye ${datos.borradores} asientos en borrador (sin confirmar por contabilidad).`} Importes en pesos, sin centavos.
              {centro && <> <strong>Centro de costo: {centro === SIN_CENTRO ? "sin centro" : centro}</strong> — se ven solo los egresos de las facturas de proveedores con ese centro; los ingresos no tienen centro de costo.</>}
            </div>
            <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflowX: "auto" }}>
              <table className="data-table" style={{ fontSize: "12px" }}>
                <thead><tr><th>Cuenta</th>{MESES.map(m => <th key={m} style={th}>{m}</th>)}<th style={th}>Total año</th></tr></thead>
                <tbody>
                  {filaTotal("Ingresos", tIng, "var(--color-positive-text)")}
                  {filas(ing)}
                  {filaTotal("Egresos", tEgr, "var(--color-warning-text)")}
                  {filas(egr)}
                  {filaTotal("Resultado", resultado, "var(--color-positive-text)")}
                </tbody>
              </table>
            </div>
            {!centro && (datos.porCentro?.length ?? 0) > 0 && (
              <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", marginTop: "16px", overflowX: "auto" }}>
                <div style={{ padding: "12px 16px", fontWeight: 600, fontSize: "13px" }}>Egresos {anio} por centro de costo</div>
                <table className="data-table" style={{ fontSize: "12px" }}>
                  <thead><tr><th>Centro de costo</th><th style={th}>Egresos</th><th style={th}>% del total</th><th></th></tr></thead>
                  <tbody>
                    {datos.porCentro.map((c: any) => {
                      const tot = suma(datos.porCentro.map((x: any) => x.importe));
                      const etiqueta = c.centro === "__sin_factura__" ? "Egresos que no vienen de una factura de proveedor (rendiciones, sueldos, impuestos, etc.)" : c.centro || "Sin centro de costo";
                      return (
                        <tr key={c.centro || "(sin)"}>
                          <td>{etiqueta}</td>
                          <td style={td}>{formatCurrency(c.importe)}</td>
                          <td style={td}>{tot ? `${Math.round((c.importe / tot) * 1000) / 10}%` : "—"}</td>
                          <td>{c.centro !== "__sin_factura__" && <button className="btn-secondary" style={{ fontSize: "11px", padding: "2px 8px" }} onClick={() => setCentro(c.centro || SIN_CENTRO)}>Ver cuentas</button>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}
