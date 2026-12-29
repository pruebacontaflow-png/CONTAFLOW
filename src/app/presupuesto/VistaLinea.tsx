"use client";

import { useEffect, useState } from "react";
import { formatCurrency } from "@/lib/utils";
import { mismoProyecto } from "@/lib/proyectos";

const td: React.CSSProperties = { textAlign: "right", whiteSpace: "nowrap" };
const caja: React.CSSProperties = { background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflowX: "auto", marginBottom: "18px" };
const suma = (a: number[]) => a.reduce((s, n) => s + n, 0);
const MESES_CORTO = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const GRUPOS: [string, string, string][] = [["ingreso", "Comercial", "Ingresos comerciales"], ["egreso", "Comercial", "Costos comerciales"], ["egreso", "Editorial", "Costos editoriales"]];

/** Budget de Time Out por rubro (los de la planilla del budget). mes = 0 es el año completo; proyecto = clave del proyecto ("" = todos). */
export function VistaLinea({ anio, mes, proyecto, centro, mensual }: { anio: number; mes: number; proyecto: string; centro: string; mensual: boolean }) {
  const [datos, setDatos] = useState<any>(null);
  useEffect(() => {
    setDatos(null);
    const qs = new URLSearchParams({ anio: String(anio) });
    if (proyecto) qs.set("proyecto", proyecto);
    if (centro) qs.set("centro_costo", centro);
    fetch(`/api/resultados/linea?${qs}`).then(r => (r.ok ? r.json() : null)).then(setDatos);
  }, [anio, proyecto, centro]);

  if (!datos) return <div style={{ color: "var(--color-text-secondary)" }}>Cargando...</div>;
  if (!datos.rubros.length) return <div style={{ color: "var(--color-text-secondary)" }}>No hay budget de Time Out cargado para {anio}.</div>;

  // Con un proyecto elegido quedan solo los rubros comerciales con ese nombre (ingreso y costo)
  const rubros = datos.rubros.filter((r: any) => !proyecto || (r.grupo === "Comercial" && mismoProyecto(r.rubro, proyecto)));
  const filas = rubros.filter((r: any) => !mes || r.mes === mes);
  const nombreProyecto = datos.proyectos.find((p: any) => p.clave === proyecto)?.nombre;

  const agrupar = (tipo: string, grupo: string) => {
    const m = new Map<string, { presupuesto: number; planilla: number; pm: number[]; rm: number[] }>();
    for (const r of rubros.filter((x: any) => x.tipo === tipo && x.grupo === grupo)) {
      const a = m.get(r.rubro) ?? { presupuesto: 0, planilla: 0, pm: Array(12).fill(0), rm: Array(12).fill(0) };
      a.pm[r.mes - 1] += r.presupuesto; a.rm[r.mes - 1] += r.real_planilla;
      if (!mes || r.mes === mes) { a.presupuesto += r.presupuesto; a.planilla += r.real_planilla; }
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
  const sinFacturas = proyecto && datos.facturasDelProyecto === 0;

  return (
    <>
      <div style={{ fontSize: "12px", color: "var(--color-text-secondary)", marginBottom: "12px" }}>
        Importes sin IVA, con los rubros del budget de Time Out. El real contable {proyecto ? <>sale de las facturas emitidas (línea Time Out) y recibidas (áreas Comercial y Editorial) cuyo proyecto es <b>{nombreProyecto}</b></> : "sale de las facturas emitidas de la línea Time Out y de las recibidas de las áreas Comercial y Editorial"};
        el real de la planilla es el que anotó el área en el budget.
        {centro && " Con un centro de costo elegido, el real contable de egresos incluye solo las facturas de ese centro; el budget y la planilla no se cargan por centro y los ingresos no tienen centro de costo."}
      </div>
      {sinFacturas && (
        <div style={{ background: "var(--color-warning-light)", color: "var(--color-warning-text)", borderRadius: 10, padding: "10px 16px", marginBottom: 14, fontSize: 13 }}>
          Ninguna factura del año tiene cargado el proyecto «{nombreProyecto}», por eso el real contable queda en cero. El presupuesto y el real de la planilla sí se muestran.
        </div>
      )}
      <div style={caja}>
        <table className="data-table">
          <thead><tr><th>Resumen{nombreProyecto ? ` · ${nombreProyecto}` : ""}</th><th style={td}>Presupuesto</th><th style={td}>Real contable</th><th style={td}>Desvío</th><th style={td}>Real planilla</th></tr></thead>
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
            <tr style={{ fontWeight: 700, background: "var(--c-surface)" }}>
              <td>Resultado (ingresos − egresos)</td>
              <td style={td}>{formatCurrency(total("ingreso", "presupuesto") - total("egreso", "presupuesto"))}</td>
              <td style={td}>{formatCurrency(contable("ingreso") - contable("egreso"))}</td><td />
              <td style={td}>{formatCurrency(total("ingreso", "real_planilla") - total("egreso", "real_planilla"))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div style={caja}>
        <table className="data-table">
          <thead><tr><th>Rubro</th><th style={td}>Presupuesto</th><th style={td}>Real planilla</th><th style={td}>Desvío</th></tr></thead>
          <tbody>
            {GRUPOS.map(([tipo, grupo, titulo]) => {
              const lista = agrupar(tipo, grupo);
              if (!lista.length) return null;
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
      {mensual && (
        <>
          {([["pm", "Presupuesto mes a mes"], ["rm", "Real de la planilla mes a mes"]] as const).map(([campo, titulo]) => (
            <div key={campo} style={caja}>
              <table className="data-table" style={{ fontSize: 12 }}>
                <thead><tr><th>{titulo}</th>{MESES_CORTO.map(m => <th key={m} style={td}>{m}</th>)}<th style={td}>Total</th></tr></thead>
                <tbody>
                  {GRUPOS.map(([tipo, grupo, tit]) => {
                    const lista = agrupar(tipo, grupo);
                    if (!lista.length) return null;
                    const mesesGrupo = Array.from({ length: 12 }, (_, i) => suma(lista.map(([, v]) => v[campo][i])));
                    return [
                      <tr key={tit} style={{ background: "var(--c-surface)", fontWeight: 700 }}>
                        <td>{tit}</td>{mesesGrupo.map((n, i) => <td key={i} style={td}>{formatCurrency(n)}</td>)}<td style={td}>{formatCurrency(suma(mesesGrupo))}</td>
                      </tr>,
                      ...lista.map(([rubro, v]) => (
                        <tr key={tit + rubro}>
                          <td style={{ paddingLeft: "22px" }}>{rubro}</td>
                          {v[campo].map((n: number, i: number) => <td key={i} style={td}>{n ? formatCurrency(n) : "—"}</td>)}
                          <td style={{ ...td, fontWeight: 600 }}>{formatCurrency(suma(v[campo]))}</td>
                        </tr>
                      )),
                    ];
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </>
      )}
    </>
  );
}
