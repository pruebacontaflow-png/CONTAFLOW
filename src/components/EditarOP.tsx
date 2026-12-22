"use client";

import { useEffect, useState } from "react";
import { X, Loader2, RefreshCw } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";

const labelSt: React.CSSProperties = { display: "block", fontSize: "12px", fontWeight: 500, color: "var(--c-text-2)", marginBottom: "5px" };
const btnGris: React.CSSProperties = { background: "var(--color-card)", color: "var(--c-text-2)", border: "0.5px solid var(--color-border-strong)", borderRadius: "8px", padding: "9px 20px", fontSize: "13px", cursor: "pointer", fontFamily: "inherit" };
const btnAzul: React.CSSProperties = { display: "flex", alignItems: "center", gap: "7px", background: "var(--color-primary)", color: "white", border: "none", borderRadius: "8px", padding: "9px 18px", fontSize: "13px", fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };

/** Selector de medio de pago: cuenta bancaria o efectivo (caja de fondo fijo en pesos). */
export function MedioPago({ medio, cuentaId, cajaId, cuentas, cajas, onChange }: {
  medio: string; cuentaId: string; cajaId: string; cuentas: any[]; cajas: any[];
  onChange: (v: { medio: string; cuentaId: string; cajaId: string }) => void;
}) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: "14px" }}>
      <div>
        <label style={labelSt}>Medio de pago</label>
        <select value={medio} onChange={e => onChange({ medio: e.target.value, cuentaId, cajaId })}>
          <option value="transferencia">Transferencia</option>
          <option value="efectivo">Efectivo</option>
        </select>
      </div>
      {medio === "efectivo" ? (
        <div>
          <label style={labelSt}>Caja de fondo fijo *</label>
          <select value={cajaId} onChange={e => onChange({ medio, cuentaId, cajaId: e.target.value })}>
            <option value="">— Elegir caja —</option>
            {cajas.filter(c => (c.moneda || "ARS") === "ARS").map(c => <option key={c.id} value={c.id}>{c.nombre} (saldo {formatCurrency(c.saldo_actual)})</option>)}
          </select>
        </div>
      ) : (
        <div>
          <label style={labelSt}>Cuenta bancaria de egreso</label>
          <select value={cuentaId} onChange={e => onChange({ medio, cuentaId: e.target.value, cajaId })}>
            <option value="">— Sin especificar —</option>
            {cuentas.map((c: any) => <option key={c.id} value={c.id}>{c.banco} – {c.tipo} ({c.moneda})</option>)}
          </select>
        </div>
      )}
    </div>
  );
}

export function EditarOP({ ordenId, onClose, onSaved }: { ordenId: number; onClose: () => void; onSaved: (avisos: string[]) => void }) {
  const [op, setOp] = useState<any>(null);
  const [fecha, setFecha] = useState("");
  const [obs, setObs] = useState("");
  const [pago, setPago] = useState({ medio: "transferencia", cuentaId: "", cajaId: "" });
  const [bruto, setBruto] = useState("");
  const [facturas, setFacturas] = useState<any[]>([]); // {factura_id, etiqueta, total, sel, importe}
  const [rets, setRets] = useState<any[]>([]);
  const [motivo, setMotivo] = useState("");
  const [cuentas, setCuentas] = useState<any[]>([]);
  const [cajas, setCajas] = useState<any[]>([]);
  const [tocado, setTocado] = useState(false); // cambiaron facturas o retenciones
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const [o, b, c] = await Promise.all([
        fetch(`/api/ordenes-pago/${ordenId}`).then(r => r.json()),
        fetch("/api/bancos").then(r => (r.ok ? r.json() : { cuentas: [] })),
        fetch("/api/fondo-fijo/cajas").then(r => (r.ok ? r.json() : [])),
      ]);
      setOp(o); setFecha(o.fecha); setObs(o.observaciones || ""); setBruto(String(o.importe_bruto));
      setPago({ medio: o.medio_pago || "transferencia", cuentaId: o.cuenta_bancaria_id ? String(o.cuenta_bancaria_id) : "", cajaId: o.caja_id ? String(o.caja_id) : "" });
      setRets(o.retenciones || []);
      setCuentas(b.cuentas || []); setCajas(c);
      const propias = (o.items || []).map((i: any) => ({ factura_id: Number(i.factura_id), etiqueta: `${i.tipo_comprobante} ${i.numero}`, fecha: i.fecha_emision, total: Number(i.importe_total), sel: true, importe: String(i.importe) }));
      let pendientes: any[] = [];
      if (o.proveedor_id && !o.es_anticipo) {
        const r = await fetch(`/api/facturas-recibidas?proveedor_id=${o.proveedor_id}&estado=pendiente_pago`);
        if (r.ok) pendientes = (await r.json())
          .filter((f: any) => !propias.some((p: any) => p.factura_id === Number(f.id)))
          .map((f: any) => ({ factura_id: Number(f.id), etiqueta: `${f.tipo_comprobante} ${f.numero}`, fecha: f.fecha_emision, total: Number(f.importe_total), sel: false, importe: String(Number(f.importe_total) - Number(f.credito_interno || 0)) }));
      }
      setFacturas([...propias, ...pendientes]);
    })().catch(() => setError("No se pudo cargar la orden"));
  }, [ordenId]);

  const sinFacturas = op && (op.es_anticipo || op.origen === "rendicion" || !(op.items || []).length);
  const elegidas = facturas.filter(f => f.sel);
  const brutoNuevo = !op ? 0 : sinFacturas ? Number(bruto) || 0 : tocado ? elegidas.reduce((s, f) => s + (Number(f.importe) || 0), 0) : Number(op.importe_bruto);
  const retTotal = !op ? 0 : tocado ? rets.reduce((s, r) => s + (Number(r.importe) || 0), 0) : Number(op.total_retenciones);
  const neto = !op ? 0 : tocado || (sinFacturas && brutoNuevo !== Number(op.importe_bruto)) ? brutoNuevo - retTotal : Number(op.importe_neto);

  const cambiarFactura = (id: number, cambios: any) => { setTocado(true); setFacturas(fs => fs.map(f => (f.factura_id === id ? { ...f, ...cambios } : f))); };

  const recalcular = async () => {
    setError("");
    const ids = elegidas.map(f => f.factura_id).join(",");
    const r = await fetch(`/api/ordenes-pago/calcular-retenciones?proveedor_id=${op.proveedor_id}&factura_ids=${ids}&fecha=${fecha}&excluir_op=${op.id}`);
    if (!r.ok) { setError("No se pudieron recalcular las retenciones"); return; }
    setRets((await r.json()).retenciones.filter((x: any) => x.importe > 0));
    setTocado(true);
  };

  const guardar = async () => {
    if (!motivo.trim()) { setError("Indicá el motivo de la modificación"); return; }
    setSaving(true); setError("");
    const r = await fetch(`/api/ordenes-pago/${ordenId}/editar`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        motivo, fecha, observaciones: obs, medio_pago: pago.medio, cuenta_bancaria_id: pago.cuentaId || null, caja_id: pago.cajaId || null,
        importe_bruto: sinFacturas ? Number(bruto) : undefined,
        items: elegidas.map(f => ({ factura_id: f.factura_id, importe: Number(f.importe) })),
        retenciones: rets,
      }),
    });
    const d = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) { setError(d.error || "No se pudo guardar"); return; }
    onSaved(d.avisos || []);
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
      <div style={{ position: "relative", background: "var(--color-card)", borderRadius: "14px", padding: "26px", width: "680px", maxWidth: "94vw", maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
          <div style={{ fontSize: "16px", fontWeight: 700 }}>Editar {op?.numero || "orden de pago"}</div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-secondary)" }}><X size={18} /></button>
        </div>
        {!op ? <div style={{ fontSize: "13px", color: "var(--color-text-secondary)" }}>Cargando…</div> : (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ fontSize: "13px", color: "var(--color-text-secondary)" }}>{op.razon_social}</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: "14px" }}>
              <div><label style={labelSt}>Fecha</label><input type="date" value={fecha} onChange={e => setFecha(e.target.value)} /></div>
              <div><label style={labelSt}>Observaciones</label><input value={obs} onChange={e => setObs(e.target.value)} /></div>
            </div>
            <MedioPago {...pago} cuentas={cuentas} cajas={cajas} onChange={setPago} />

            {sinFacturas ? (
              <div><label style={labelSt}>Importe bruto</label><input type="number" value={bruto} onChange={e => setBruto(e.target.value)} style={{ maxWidth: "220px" }} /></div>
            ) : (
              <div>
                <label style={labelSt}>Facturas canceladas</label>
                <div style={{ border: "0.5px solid var(--c-line)", borderRadius: "8px", maxHeight: "200px", overflowY: "auto" }}>
                  {facturas.map(f => (
                    <div key={f.factura_id} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "7px 10px", borderBottom: "0.5px solid var(--c-line-soft)", fontSize: "12px", background: f.sel ? "var(--tint-blue)" : "var(--color-card)" }}>
                      <input type="checkbox" checked={f.sel} onChange={e => cambiarFactura(f.factura_id, { sel: e.target.checked })} />
                      <span style={{ fontFamily: "monospace", fontWeight: 600 }}>{f.etiqueta}</span>
                      <span style={{ color: "var(--color-text-secondary)" }}>{formatDate(f.fecha)}</span>
                      <span style={{ marginLeft: "auto", color: "var(--color-text-secondary)" }}>Total {formatCurrency(f.total)}</span>
                      {f.sel && <input type="number" step="0.01" value={f.importe} onChange={e => cambiarFactura(f.factura_id, { importe: e.target.value })} style={{ width: "120px", textAlign: "right" }} />}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label style={labelSt}>Retenciones</label>
                {!sinFacturas && <button type="button" onClick={recalcular} style={{ ...btnGris, padding: "4px 10px", fontSize: "11px", display: "flex", gap: "5px", alignItems: "center" }}><RefreshCw size={11} /> Recalcular</button>}
              </div>
              {rets.length === 0 && <div style={{ fontSize: "12px", color: "var(--c-text-muted)" }}>Sin retenciones</div>}
              {rets.map((r, i) => (
                <div key={i} style={{ display: "flex", gap: "10px", alignItems: "center", fontSize: "12px", padding: "4px 0" }}>
                  <span style={{ flex: 1 }}>{r.descripcion || r.tipo}</span>
                  <input type="number" step="0.01" value={r.importe} onChange={e => { setTocado(true); setRets(x => x.map((y, j) => (j === i ? { ...y, importe: e.target.value } : y))); }} style={{ width: "120px", textAlign: "right" }} />
                  <button type="button" onClick={() => { setTocado(true); setRets(x => x.filter((_, j) => j !== i)); }} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-negative-text)" }}><X size={13} /></button>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: "24px", justifyContent: "flex-end", background: "var(--c-surface)", borderRadius: "8px", padding: "10px 14px", fontSize: "13px" }}>
              <span>Bruto <strong>{formatCurrency(brutoNuevo)}</strong></span>
              <span>Retenciones <strong style={{ color: "var(--color-negative-text)" }}>{formatCurrency(retTotal)}</strong></span>
              <span>Neto <strong style={{ color: "var(--color-positive-text)" }}>{formatCurrency(neto)}</strong></span>
            </div>

            <div>
              <label style={labelSt}>Motivo de la modificación *</label>
              <input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Queda registrado con tu usuario y la fecha" />
            </div>
            {op.estado === "pagada" && <div style={{ fontSize: "12px", color: "var(--color-warning-text)" }}>Si cambian fecha, importes o medio de pago, el asiento anterior se reversa y se genera uno nuevo.</div>}
            {error && <div style={{ background: "var(--color-negative-light)", color: "var(--color-negative-text)", borderRadius: "8px", padding: "9px 14px", fontSize: "13px" }}>{error}</div>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button onClick={onClose} style={btnGris}>Cancelar</button>
              <button onClick={guardar} disabled={saving} style={btnAzul}>{saving && <Loader2 size={13} />} Guardar cambios</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
