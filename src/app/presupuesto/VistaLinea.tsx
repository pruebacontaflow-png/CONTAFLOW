"use client";

import { useEffect, useState } from "react";
import { formatCurrency } from "@/lib/utils";

const td: React.CSSProperties = { textAlign: "right", whiteSpace: "nowrap" };
const caja: React.CSSProperties = { background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflowX: "auto", marginBottom: "18px" };
const suma = (a: number[]) => a.reduce((s, n) => s + n, 0);

/** Budget de Time Out por rubro. mes = 0 es el año completo. */
export function VistaLinea({ anio, mes }: { anio: number; mes: number }) {
  const [datos, setDatos] = useState<any>(null);
  useEffect(() => {
    setDatos(null);
    fetch(`/api/resultados/linea?anio=${anio}`).then(r => (r.ok ? r.json() : null)).then(setDatos);
  }, [anio]);

  if (!datos) return <div style={{ color: "var(--color-text-secondary)" }}>Cargando...</div>;
  if (!datos.rubros.length) return <div style={{ color: "var(--color-text-secondary)" }}>No hay budget de Time Out cargado para {anio}.</div>;

  const filas = datos.rubros.filter((r: any) => !mes || r.mes === mes);
  const agrupar = (tipo: string, grupo: string) => {
    const m = new Map<string, { presupuesto: number; planilla: number }>();
    for (const r of filas.filter((x: any) => x.tipo === tipo && x.grupo === grupo)) {
      const a = m.get(r.rubro) ?? { presupuesto: 0, planilla: 0 };
      a.presupuesto += r.presupuesto; a.planilla += r.real_planilla;
      m.set(r.rubro, a);
    }
    return Array.from(m.entries());
  };
  const total = (tipo: string, campo: "presupuesto" | "real_planilla") => suma(filas.filter((r: any) => r.tipo === tipo).map((r: any) => r[campo]));
  const contable = (tipo: "ingreso" | "egreso") => (mes ? datos.real[tipo][mes - 1] : suma(datos.real[tipo]));
  // En ingresos conviene superar el presupuesto; en egresos, no superarlo
  const desvio = (tipo: string, real: number, presu: number) => {
    const d = real - presu;
    const malo = tipo === "egreso" ? d > 0.01 : d < -0.01;
    return <td style={{ ...td, color: Math.abs(d) < 0.01 ? "var(--color-text-secondary)" : malo ? "var(--color-negative-text)" : "var(--color-positive-text)" }}>{formatCurrency(d)}</td>;
  };

  return (
    <>
      <div style={{ fontSize: "12px", color: "var(--color-text-secondary)", marginBottom: "12px" }}>
        Importes sin IVA. El real contable sale de las facturas emitidas de la línea Time Out y de las recibidas de las áreas Comercial y Editorial;
        el real de la planilla es el que anotó el área en el budget.
      </div>
      <div style={caja}>
        <table className="data-table">
          <thead><tr><th>Resumen</th><th style={td}>Presupuesto</th><th style={td}>Real contable</th><th style={td}>Desvío</th><th style={td}>Real planilla</th></tr></thead>
          <tbody>
            {(["ingreso", "egreso"] as const).map(t => (
              <tr key={t} style={{ fontWeight: 600 }}>
                <td>{t === "ingreso" ? "Ingresos" : "Egresos"}</td>
                <td style={td}>{formatCurrency(total(t, "presupuesto"))}</td>
                <td style={td}>{formatCurrency(contable(t))}</td>
                {desvio(t, contable(t), total(t, "presupuesto"))}
                <td style={td}>{formatCurrency(total(t, "real_planilla"))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={caja}>
        <table className="data-table">
          <thead><tr><th>Rubro</th><th style={td}>Presupuesto</th><th style={td}>Real planilla</th><th style={td}>Desvío</th></tr></thead>
          <tbody>
            {[["ingreso", "Comercial", "Ingresos comerciales"], ["egreso", "Comercial", "Costos comerciales"], ["egreso", "Editorial", "Costos editoriales"]].map(([tipo, grupo, titulo]) => {
              const lista = agrupar(tipo, grupo);
              const p = suma(lista.map(([, v]) => v.presupuesto)), r = suma(lista.map(([, v]) => v.planilla));
              return [
                <tr key={titulo} style={{ background: "var(--c-surface)", fontWeight: 700 }}>
                  <td>{titulo}</td><td style={td}>{formatCurrency(p)}</td><td style={td}>{formatCurrency(r)}</td>{desvio(tipo, r, p)}
                </tr>,
                ...lista.map(([rubro, v]) => (
                  <tr key={titulo + rubro}>
                    <td style={{ paddingLeft: "22px" }}>{rubro}</td><td style={td}>{formatCurrency(v.presupuesto)}</td><td style={td}>{formatCurrency(v.planilla)}</td>
                    {desvio(tipo, v.planilla, v.presupuesto)}
                  </tr>
                )),
              ];
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
