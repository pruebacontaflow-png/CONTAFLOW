"use client";

import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { formatCurrency } from "@/lib/utils";

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const suma = (a: number[]) => a.reduce((s, n) => s + n, 0);
const corto = (n: number) => (Math.abs(n) < 0.005 ? "—" : n.toLocaleString("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: 0 }));
const th: React.CSSProperties = { textAlign: "right", whiteSpace: "nowrap" };
const td: React.CSSProperties = { textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };

export default function PyLPage() {
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [datos, setDatos] = useState<any>(null);

  useEffect(() => {
    setDatos(null);
    fetch(`/api/resultados?anio=${anio}`).then(r => (r.ok ? r.json() : null)).then(setDatos);
  }, [anio]);

  const de = (tipo: string) => (datos?.cuentas ?? []).filter((c: any) => c.tipo === tipo && c.real.some((n: number) => n));
  const totales = (lista: any[]) => MESES.map((_, i) => suma(lista.map(c => c.real[i])));
  const ing = de("ingreso"), egr = de("egreso");
  const tIng = totales(ing), tEgr = totales(egr);
  const resultado = tIng.map((n, i) => n - tEgr[i]);

  const filaTotal = (titulo: string, meses: number[], color: string) => (
    <tr style={{ background: "#f7f8fa", fontWeight: 700 }}>
      <td style={{ color }}>{titulo}</td>
      {meses.map((n, i) => <td key={i} style={{ ...td, color: n < 0 ? "#993C1D" : color }}>{corto(n)}</td>)}
      <td style={{ ...td, color: suma(meses) < 0 ? "#993C1D" : color }}>{corto(suma(meses))}</td>
    </tr>
  );
  const filas = (lista: any[]) => lista.map((c: any) => (
    <tr key={c.id}>
      <td style={{ paddingLeft: "22px", whiteSpace: "nowrap" }}><span style={{ fontFamily: "monospace", color: "#9ca3af", marginRight: "8px" }}>{c.codigo}</span>{c.nombre}</td>
      {c.real.map((n: number, i: number) => <td key={i} style={td}>{corto(n)}</td>)}
      <td style={{ ...td, fontWeight: 600 }}>{corto(suma(c.real))}</td>
    </tr>
  ));

  return (
    <AppLayout>
      <div style={{ background: "white", borderBottom: "0.5px solid rgba(0,0,0,0.10)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ fontSize: "16px", fontWeight: 600 }}>P&amp;L — Estado de resultados</div>
        <select value={anio} onChange={e => setAnio(Number(e.target.value))} style={{ width: "120px" }}>
          {Array.from(new Set([anio, ...(datos?.anios ?? [])])).sort().reverse().map((a: any) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      <div style={{ padding: "24px 28px", overflow: "auto" }}>
        {!datos ? <div style={{ color: "#6b7280" }}>Cargando...</div> : (
          <>
            <div style={{ display: "flex", gap: "14px", marginBottom: "16px", flexWrap: "wrap" }}>
              {([["Ingresos", suma(tIng), "#0F6E56"], ["Egresos", suma(tEgr), "#854F0B"], ["Resultado", suma(resultado), suma(resultado) < 0 ? "#993C1D" : "#0F6E56"]] as const).map(([k, v, color]) => (
                <div key={k} style={{ background: "white", border: "0.5px solid rgba(0,0,0,0.10)", borderRadius: "10px", padding: "12px 18px", minWidth: "210px" }}>
                  <div style={{ fontSize: "11px", color: "#6b7280" }}>{k} {anio}</div>
                  <div style={{ fontSize: "18px", fontWeight: 700, color }}>{formatCurrency(v)}</div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: "12px", color: "#854F0B", marginBottom: "12px" }}>
              Sale de los asientos por fecha. {datos.borradores > 0 && `Incluye ${datos.borradores} asientos en borrador (sin confirmar por contabilidad).`} Importes en pesos, sin centavos.
            </div>
            <div style={{ background: "white", borderRadius: "12px", border: "0.5px solid rgba(0,0,0,0.10)", overflowX: "auto" }}>
              <table className="data-table" style={{ fontSize: "12px" }}>
                <thead><tr><th>Cuenta</th>{MESES.map(m => <th key={m} style={th}>{m}</th>)}<th style={th}>Total año</th></tr></thead>
                <tbody>
                  {filaTotal("Ingresos", tIng, "#0F6E56")}
                  {filas(ing)}
                  {filaTotal("Egresos", tEgr, "#854F0B")}
                  {filas(egr)}
                  {filaTotal("Resultado", resultado, "#0F6E56")}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
