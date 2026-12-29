"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { AppLayout } from "@/components/AppLayout";
import { formatCurrency } from "@/lib/utils";
import { VistaLinea } from "./VistaLinea";
import { SelectCentroCosto } from "@/components/SelectCentroCosto";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const suma = (a: number[]) => a.reduce((s, n) => s + n, 0);
const td: React.CSSProperties = { textAlign: "right", whiteSpace: "nowrap" };

export default function PresupuestoPage() {
  const { data: session } = useSession();
  const admin = (session?.user as any)?.role === "admin";
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [mes, setMes] = useState(new Date().getMonth() + 1); // 0 = año completo
  const [datos, setDatos] = useState<any>(null);
  const [plan, setPlan] = useState<any[]>([]);
  const [agregadas, setAgregadas] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [vista, setVista] = useState<"cuentas" | "linea">("cuentas");
  const [centro, setCentro] = useState("");

  const cargar = () => fetch(`/api/resultados?anio=${anio}${centro ? `&centro_costo=${encodeURIComponent(centro)}` : ""}`).then(r => (r.ok ? r.json() : null)).then(setDatos);
  useEffect(() => { setDatos(null); setAgregadas([]); cargar(); }, [anio, centro]);
  useEffect(() => {
    fetch("/api/plan-cuentas").then(r => (r.ok ? r.json() : [])).then(d => setPlan(Array.isArray(d) ? d.filter((c: any) => ["ingreso", "egreso"].includes(c.tipo)) : []));
  }, []);

  const valor = (c: any, campo: "real" | "presupuesto") => (mes ? c[campo][mes - 1] : suma(c[campo]));
  const enPantalla = (tipo: string) => {
    const lista = (datos?.cuentas ?? []).filter((c: any) => c.tipo === tipo && (valor(c, "real") || valor(c, "presupuesto") || agregadas.includes(c.id)));
    const nuevas = plan.filter(p => p.tipo === tipo && agregadas.includes(Number(p.id)) && !lista.some((c: any) => c.id === Number(p.id)))
      .map(p => ({ id: Number(p.id), codigo: p.codigo, nombre: p.nombre, tipo, real: Array(12).fill(0), presupuesto: Array(12).fill(0) }));
    return [...lista, ...nuevas];
  };

  const guardar = async (cuentaId: number, texto: string, anterior: number) => {
    const importe = Number(texto || 0);
    if (importe === anterior) return;
    setError("");
    const r = await fetch("/api/resultados", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cuenta_id: cuentaId, anio, mes, importe }) });
    if (!r.ok) { const d = await r.json().catch(() => ({})); setError(d.error || "No se pudo guardar"); }
    cargar();
  };

  // En ingresos conviene superar el presupuesto; en egresos, no superarlo
  const desvio = (tipo: string, real: number, presu: number) => {
    if (!presu) return { texto: "—", pct: "—", color: "var(--c-text-muted)" };
    const d = real - presu;
    const malo = tipo === "egreso" ? d > 0 : d < 0;
    return { texto: formatCurrency(d), pct: `${Math.round((real / presu) * 100)}%`, color: Math.abs(d) < 0.01 ? "var(--color-text-secondary)" : malo ? "var(--color-negative-text)" : "var(--color-positive-text)" };
  };

  const seccion = (tipo: "ingreso" | "egreso", titulo: string) => {
    const lista = enPantalla(tipo);
    const tr = suma(lista.map((c: any) => valor(c, "real"))), tp = suma(lista.map((c: any) => valor(c, "presupuesto")));
    const t = desvio(tipo, tr, tp);
    return (
      <>
        <tr style={{ background: "var(--c-surface)", fontWeight: 700 }}>
          <td>{titulo}</td><td style={td}>{formatCurrency(tp)}</td><td style={td}>{formatCurrency(tr)}</td>
          <td style={{ ...td, color: t.color }}>{t.texto}</td><td style={{ ...td, color: t.color }}>{t.pct}</td>
        </tr>
        {lista.map((c: any) => {
          const real = valor(c, "real"), presu = valor(c, "presupuesto"), d = desvio(tipo, real, presu);
          return (
            <tr key={c.id}>
              <td style={{ paddingLeft: "22px" }}><span style={{ fontFamily: "monospace", color: "var(--c-text-muted)", marginRight: "8px" }}>{c.codigo}</span>{c.nombre}</td>
              <td style={td}>
                {mes && admin && !centro ? (
                  <input key={`${anio}-${mes}-${c.id}-${presu}`} type="number" min={0} step="0.01" defaultValue={presu || ""} placeholder="0"
                    onBlur={e => guardar(c.id, e.target.value, presu)} style={{ width: "150px", textAlign: "right" }} />
                ) : formatCurrency(presu)}
              </td>
              <td style={td}>{formatCurrency(real)}</td>
              <td style={{ ...td, color: d.color }}>{d.texto}</td>
              <td style={{ ...td, color: d.color }}>{d.pct}</td>
            </tr>
          );
        })}
      </>
    );
  };

  const yaEstan = [...enPantalla("ingreso"), ...enPantalla("egreso")].map((c: any) => c.id);

  return (
    <AppLayout>
      <div style={{ background: "var(--color-card)", borderBottom: "0.5px solid var(--color-border)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ fontSize: "16px", fontWeight: 600 }}>Presupuesto vs real</div>
        <div style={{ display: "flex", gap: "8px" }}>
          <select value={vista} onChange={e => setVista(e.target.value as "cuentas" | "linea")} style={{ width: "200px" }}>
            <option value="cuentas">Por cuenta contable</option>
            <option value="linea">Time Out (budget)</option>
          </select>
          {vista === "cuentas" && <SelectCentroCosto value={centro} onChange={setCentro} style={{ width: "220px" }} />}
          <select value={mes} onChange={e => setMes(Number(e.target.value))} style={{ width: "160px" }}>
            <option value={0}>Año completo</option>
            {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <select value={anio} onChange={e => setAnio(Number(e.target.value))} style={{ width: "110px" }}>
            {Array.from(new Set([anio, new Date().getFullYear() + 1, ...(datos?.anios ?? [])])).sort().reverse().map((a: any) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
      </div>

      <div style={{ padding: "24px 28px", overflow: "auto" }}>
        {vista === "linea" ? <VistaLinea anio={anio} mes={mes} /> : !datos ? <div style={{ color: "var(--color-text-secondary)" }}>Cargando...</div> : (
          <>
            <div style={{ fontSize: "12px", color: "var(--color-text-secondary)", marginBottom: "12px" }}>
              {centro ? "Con un centro de costo elegido se ve solo el real de sus egresos (facturas de proveedores con ese centro): el presupuesto se carga por cuenta, no por centro. Los ingresos no tienen centro de costo." : <>{mes ? "El presupuesto se guarda al salir de cada casilla." : "Para cargar o corregir el presupuesto elegí un mes."} El real sale de los asientos.</>}
            </div>
            {error && <div style={{ color: "var(--color-negative-text)", fontSize: "13px", marginBottom: "10px" }}>{error}</div>}
            {admin && mes > 0 && !centro && (
              <select value="" onChange={e => e.target.value && setAgregadas(a => [...a, Number(e.target.value)])} style={{ maxWidth: "460px", marginBottom: "12px" }}>
                <option value="">+ Agregar otra cuenta al presupuesto…</option>
                {plan.filter(p => !yaEstan.includes(Number(p.id))).map(p => <option key={p.id} value={p.id}>{p.codigo} · {p.nombre} ({p.tipo})</option>)}
              </select>
            )}
            <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflowX: "auto" }}>
              <table className="data-table">
                <thead><tr><th>Cuenta</th><th style={td}>Presupuesto</th><th style={td}>Real</th><th style={td}>Desvío</th><th style={td}>Real / presupuesto</th></tr></thead>
                <tbody>
                  {seccion("ingreso", "Ingresos")}
                  {seccion("egreso", "Egresos")}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
