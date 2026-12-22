"use client";
import { useState, type CSSProperties, type FormEvent } from "react";
import { AppLayout } from "@/components/AppLayout";
import { ProyeccionExcel } from "@/components/ProyeccionExcel";
import { CargarProyeccion, CompararFlujo } from "@/components/CashFlowAnual";
import { CashFlowSistema } from "@/components/CashFlowSistema";
import { mesesDelRango, type MonedaFlujo } from "@/lib/cashflow-proyeccion";



type Filtros = { desde: string; hasta: string; moneda: MonedaFlujo; tc: string };
const year = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
const arMonth = new Intl.DateTimeFormat("en", { month: "numeric",timeZone:"America/Argentina/Buenos_Aires" }).format(new Date());
const planYear = Number(year)+(Number(arMonth)===12?1:0);
const defaults: Filtros = { desde: planYear + "-01-01", hasta: planYear + "-12-31", moneda: "ARS", tc: "" };
const hoyAR = new Date().toLocaleDateString("en-CA",{timeZone:"America/Argentina/Buenos_Aires"});
const button: CSSProperties = { minHeight: 36, padding: "6px 12px", borderRadius: 6, border: "1px solid var(--c-line-2)", background: "var(--color-card)", cursor: "pointer" };

export default function CashFlowPage() {
  const [form, setForm] = useState<Filtros>(defaults);
  const [filtros, setFiltros] = useState<Filtros>(defaults);



  const [fuente,setFuente]=useState<"sistema"|"excel"|"ambas">("sistema");
  const [revision,setRevision]=useState(0);
  const [mostrarReal,setMostrarReal]=useState(false);
  const [mostrarCarga,setMostrarCarga]=useState(false);
  const proyeccionGuardada=(anio:number)=>{
    const filtrosAnio={...filtros,desde:anio+"-01-01",hasta:anio+"-12-31"};
    setForm(filtrosAnio);setFiltros(filtrosAnio);setRevision(n=>n+1);
  };
  const [formError, setFormError] = useState("");

  function aplicar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!mesesDelRango(form.desde, form.hasta)) {
      setFormError("Elegí un período válido de hasta 120 meses. Desde no puede ser posterior a Hasta.");
      return;
    }
    const tc = form.tc.trim().replace(",", ".");
    if (tc && (!/^[0-9]+(?:\.[0-9]+)?$/.test(tc) || Number(tc) < 0.000001 || Number(tc) > 1e9)) {
      setFormError("Ingresá un tipo de cambio válido y mayor que cero.");
      return;
    }
    setFormError("");
    setFiltros({ ...form, tc });
  }

  return (
    <AppLayout>
      <div className="cashflow-compacto cashflow-controles">
        <h1 className="cashflow-sr">Cash Flow</h1>
        <form onSubmit={aplicar} noValidate className="cashflow-barra" aria-label="Filtros del Cash Flow">
          <label>Moneda
            <select value={form.moneda} onChange={e => setForm({ ...form, moneda: e.target.value as MonedaFlujo })}>
              <option value="ARS">ARS</option><option value="USD">USD</option>
            </select>
          </label>
          <label>Desde
            <input type="date" value={form.desde} max={form.hasta || undefined} onChange={e => setForm({ ...form, desde: e.target.value })} />
          </label>
          <label>Hasta
            <input type="date" value={form.hasta} min={form.desde || undefined} onChange={e => setForm({ ...form, hasta: e.target.value })} />
          </label>
          <label>Proyección
            <select value={fuente} onChange={e => setFuente(e.target.value as "sistema"|"excel"|"ambas")}>
              <option value="sistema">Sistema</option><option value="excel">Excel</option><option value="ambas">Sistema y Excel</option>
            </select>
          </label>
          <label>Cambio de prueba
            <input className="cashflow-cambio" type="text" inputMode="decimal" title="Opcional. Si queda vacío, usa las cotizaciones registradas." placeholder="ARS por USD" value={form.tc} onChange={e => setForm({ ...form, tc: e.target.value })} />
          </label>
          <button type="submit" className="cashflow-aplicar">Aplicar</button>
          <button type="button" onClick={() => { setForm(defaults); setFiltros({ ...defaults }); setFormError(""); }}>Restablecer</button>
          <button type="button" className="cashflow-carga-boton" aria-expanded={mostrarCarga} aria-controls="cashflow-cargar-excel" onClick={() => setMostrarCarga(v => !v)}>{mostrarCarga ? "Ocultar carga" : "Cargar Excel (opcional)"} <span aria-hidden="true">{mostrarCarga ? "▴" : "▾"}</span></button>
        </form>
        <div id="cashflow-cargar-excel" hidden={!mostrarCarga}>
          <CargarProyeccion onSaved={proyeccionGuardada} />
        </div>
        {formError && <p role="alert" style={{ color: "var(--color-negative-text)", margin: "8px 0 0", fontSize: 13 }}>{formError}</p>}
      </div>
      <div className="cashflow-compacto" style={{ padding: "10px 28px 24px", flex: 1 }}>
        {fuente!=="excel"&&<CashFlowSistema filtros={filtros} />}
        {fuente!=="sistema"&&<ProyeccionExcel filtros={filtros} revision={revision}>
        {filtros.desde<=hoyAR&&<>
          <button type="button" style={{...button,marginBottom:12}} onClick={()=>setMostrarReal(v=>!v)} aria-expanded={mostrarReal}>{mostrarReal?"Ocultar real bancario":"Ver real bancario por separado"}</button>
          {mostrarReal&&<CompararFlujo filtros={filtros} revision={revision} />}
        </>}
        </ProyeccionExcel>}

      </div>
    </AppLayout>
  );
}
