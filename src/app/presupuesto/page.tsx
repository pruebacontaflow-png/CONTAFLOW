"use client";

import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { VistaLinea } from "./VistaLinea";
import { SelectCentroCosto } from "@/components/SelectCentroCosto";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

/** Presupuesto: siempre con el formato del budget de Time Out (sus rubros y su estructura), con filtro por proyecto. */
export default function PresupuestoPage() {
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [mes, setMes] = useState(new Date().getMonth() + 1); // 0 = año completo
  const [proyecto, setProyecto] = useState("");
  const [centro, setCentro] = useState("");
  const [mensual, setMensual] = useState(false);
  const [info, setInfo] = useState<{ proyectos: { clave: string; nombre: string }[]; anios: number[] }>({ proyectos: [], anios: [] });
  const sel: React.CSSProperties = { width: "auto", minWidth: 130 };

  useEffect(() => {
    // Proyectos del año elegido (los rubros comerciales del budget). Si el proyecto elegido no existe ese año, se vuelve a "Todos".
    fetch(`/api/resultados/linea?anio=${anio}`).then(r => (r.ok ? r.json() : null)).then(d => {
      const proyectos = d?.proyectos ?? [];
      setInfo(i => ({ ...i, proyectos }));
      setProyecto(p => (p && !proyectos.some((x: any) => x.clave === p) ? "" : p));
    });
  }, [anio]);
  useEffect(() => {
    fetch("/api/resultados?anio=" + anio).then(r => (r.ok ? r.json() : null)).then(d => setInfo(i => ({ ...i, anios: d?.anios ?? [] })));
  }, []);

  return (
    <AppLayout>
      <div style={{ background: "var(--color-card)", borderBottom: "0.5px solid var(--color-border)", padding: "10px 28px", minHeight: "56px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0, flexWrap: "wrap", gap: "8px" }}>
        <div style={{ fontSize: "16px", fontWeight: 600 }}>Presupuesto vs real · Budget Time Out</div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <select aria-label="Proyecto" value={proyecto} onChange={e => setProyecto(e.target.value)} style={{ ...sel, minWidth: 200 }}>
            <option value="">Todos los proyectos</option>
            {info.proyectos.map(p => <option key={p.clave} value={p.clave}>{p.nombre}</option>)}
          </select>
          <SelectCentroCosto value={centro} onChange={setCentro} style={{ ...sel, minWidth: 200 }} />
          <select aria-label="Mes" value={mes} onChange={e => setMes(Number(e.target.value))} style={sel}>
            <option value={0}>Año completo</option>
            {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <select aria-label="Año" value={anio} onChange={e => setAnio(Number(e.target.value))} style={{ ...sel, minWidth: 100 }}>
            {Array.from(new Set([anio, new Date().getFullYear() + 1, ...info.anios])).sort().reverse().map((a: any) => <option key={a} value={a}>{a}</option>)}
          </select>
          {mes === 0 && (
            <button type="button" onClick={() => setMensual(m => !m)}
              style={{ background: mensual ? "var(--color-primary)" : "var(--color-card)", color: mensual ? "white" : "var(--color-text)", border: "0.5px solid var(--color-border-strong)", borderRadius: 7, padding: "5px 12px", fontSize: 13, cursor: "pointer" }}>
              {mensual ? "Ocultar mes a mes" : "Ver mes a mes"}
            </button>
          )}
        </div>
      </div>
      <div style={{ padding: "24px 28px", overflow: "auto" }}>
        <VistaLinea anio={anio} mes={mes} proyecto={proyecto} centro={centro} mensual={mensual && mes === 0} />
      </div>
    </AppLayout>
  );
}
