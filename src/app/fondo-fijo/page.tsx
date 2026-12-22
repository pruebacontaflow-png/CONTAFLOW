"use client";

import { useEffect, useState, useCallback } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "next-auth/react";
import { Plus, Landmark, ArrowUp, ArrowDown, ChevronDown, ChevronUp, Wallet, DollarSign } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

const lbl: React.CSSProperties = { fontSize: 12, color: 'var(--color-text-secondary)', fontWeight: 500, display: 'block', marginBottom: 4 };
const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', border: '1px solid var(--c-line-2)', borderRadius: 7, fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box' };
const primaryBtn: React.CSSProperties = { background: 'var(--color-primary)', color: 'white', border: 'none', borderRadius: 7, padding: '8px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 };
const cancelBtn: React.CSSProperties = { background: 'var(--c-surface-2)', color: 'var(--c-text-2)', border: '1px solid var(--c-line)', borderRadius: 7, padding: '8px 16px', fontSize: 13, cursor: 'pointer' };

const TIPOS_MOV = ['egreso', 'ingreso', 'reposicion', 'retiro_prestamo', 'ajuste'];
const emptyMov = { fecha: '', tipo: 'egreso', importe: '', descripcion: '', proyecto: '', area: '', comprobante_numero: '' };

function formatDate(s: string) { return s ? new Date(s + 'T00:00:00').toLocaleDateString('es-AR') : '—'; }
function fmtARS(m: number) { return formatCurrency(Math.abs(m)); }
function fmtUSD(m: number) { return `USD ${Math.abs(m).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`; }
// Igual que fmtMonto pero conserva el signo (los saldos calculados y las diferencias pueden ser negativos)
function fmtMontoSigno(m: number, moneda: string) { return (m < 0 ? '−' : '') + fmtMonto(m, moneda); }
function fmtMonto(m: number, moneda: string) { return moneda === 'USD' ? fmtUSD(m) : fmtARS(m); }

function mesActual() { return new Date().toISOString().slice(0, 7); }

export default function FondoFijoPage() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === 'admin';

  const [cajas, setCajas] = useState<any[]>([]);
  const [movCombinados, setMovCombinados] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtroMoneda, setFiltroMoneda] = useState('');
  const [filtroMes, setFiltroMes] = useState(mesActual());
  const [expandedCajas, setExpandedCajas] = useState(false);
  const [expandedCaja, setExpandedCaja] = useState<Record<number, boolean>>({});
  const [movimientos, setMovimientos] = useState<Record<number, any[]>>({});
  const [showMovForm, setShowMovForm] = useState<number | null>(null);
  const [movForm, setMovForm] = useState(emptyMov);
  const [saving, setSaving] = useState(false);
  const [editSaldo, setEditSaldo] = useState<{ id: number; saldo: string; fecha: string } | null>(null);

  const loadCajas = useCallback(async () => {
    const r = await fetch('/api/fondo-fijo/cajas').then(r => r.json());
    setCajas(Array.isArray(r) ? r : []);
  }, []);

  const loadMovCombinados = useCallback(async () => {
    const params = new URLSearchParams();
    if (filtroMoneda) params.set('moneda', filtroMoneda);
    if (filtroMes) params.set('mes', filtroMes);
    const r = await fetch(`/api/fondo-fijo/movimientos?${params}`).then(r => r.json());
    setMovCombinados(Array.isArray(r) ? r : []);
  }, [filtroMoneda, filtroMes]);

  useEffect(() => {
    setLoading(true);
    Promise.all([loadCajas(), loadMovCombinados()]).finally(() => setLoading(false));
  }, [loadCajas, loadMovCombinados]);

  const toggleCaja = async (id: number) => {
    const next = !expandedCaja[id];
    setExpandedCaja(e => ({ ...e, [id]: next }));
    if (next && !movimientos[id]) {
      const r = await fetch(`/api/fondo-fijo/cajas/${id}/movimientos`).then(r => r.json());
      setMovimientos(m => ({ ...m, [id]: Array.isArray(r) ? r : [] }));
    }
  };

  const addMov = async (cajaId: number) => {
    if (!movForm.fecha || !movForm.importe) return;
    setSaving(true);
    const caja = cajas.find(c => c.id === cajaId);
    await fetch(`/api/fondo-fijo/cajas/${cajaId}/movimientos`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...movForm, importe: parseFloat(movForm.importe), moneda: caja?.moneda }),
    });
    setSaving(false);
    setShowMovForm(null);
    setMovForm(emptyMov);
    // Invalidar caché de movimientos de esta caja
    setMovimientos(m => { const n = { ...m }; delete n[cajaId]; return n; });
    await Promise.all([loadCajas(), loadMovCombinados()]);
  };

  const guardarSaldoInicial = async () => {
    if (!editSaldo) return;
    if (editSaldo.saldo === '' || !Number.isFinite(Number(editSaldo.saldo))) { alert('Ingresá el saldo inicial (puede ser 0).'); return; }
    setSaving(true);
    const r = await fetch(`/api/fondo-fijo/cajas/${editSaldo.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ saldo_inicial: Number(editSaldo.saldo), fecha_saldo_inicial: editSaldo.fecha }),
    });
    setSaving(false);
    if (!r.ok) { const d = await r.json().catch(() => ({})); alert(d.error || 'No se pudo guardar el saldo inicial'); return; }
    setEditSaldo(null);
    await loadCajas();
  };

  const isIngreso = (tipo: string) => ['ingreso', 'reposicion'].includes(tipo);

  // Totales por moneda
  const totalARS = cajas.filter(c => c.moneda === 'ARS').reduce((s, c) => s + (Number(c.saldo_actual) || 0), 0);
  const totalUSD = cajas.filter(c => c.moneda === 'USD').reduce((s, c) => s + (Number(c.saldo_actual) || 0), 0);

  const sMes = filtroMes ? filtroMes.slice(5, 7) + '/' + filtroMes.slice(0, 4) : '';

  return (
    <AppLayout>
      <div style={{ padding: '32px 40px', maxWidth: 1100 }}>
        {/* Encabezado */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>Fondo Fijo</h1>
            <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', margin: '4px 0 0' }}>Efectivo disponible y movimientos de caja</p>
          </div>
        </div>

        {/* Totales por moneda */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 28 }}>
          <div style={{ background: 'var(--tint-blue)', borderRadius: 12, padding: '20px 24px', border: '1px solid var(--c-primary-border)', display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ background: 'var(--color-primary)', borderRadius: 10, padding: 10 }}>
              <Wallet size={24} color="white" />
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', fontWeight: 600, marginBottom: 4 }}>EFECTIVO ARS</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: totalARS < 0 ? 'var(--color-negative-text)' : 'var(--color-primary-text)' }}>
                {fmtARS(totalARS)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--c-text-muted)', marginTop: 2 }}>
                {cajas.filter(c => c.moneda === 'ARS').map(c => `${c.nombre}: ${fmtARS(c.saldo_actual || 0)}`).join(' · ')}
              </div>
            </div>
          </div>
          <div style={{ background: 'var(--tint-green)', borderRadius: 12, padding: '20px 24px', border: '1px solid var(--c-positive-border)', display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ background: 'var(--color-positive)', borderRadius: 10, padding: 10 }}>
              <DollarSign size={24} color="white" />
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', fontWeight: 600, marginBottom: 4 }}>EFECTIVO USD</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: totalUSD < 0 ? 'var(--color-negative-text)' : 'var(--color-positive-text)' }}>
                {fmtUSD(totalUSD)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--c-text-muted)', marginTop: 2 }}>
                {cajas.filter(c => c.moneda === 'USD').map(c => `${c.nombre}: ${fmtUSD(c.saldo_actual || 0)}`).join(' · ')}
              </div>
            </div>
          </div>
        </div>

        {/* Filtros */}
        <div style={{ background: 'var(--color-card)', borderRadius: 10, border: '1px solid var(--c-line)', padding: '14px 20px', marginBottom: 20, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--c-text-2)', fontWeight: 500 }}>Moneda:</span>
            {['', 'ARS', 'USD'].map(m => (
              <button key={m} onClick={() => setFiltroMoneda(m)} style={{ padding: '4px 12px', borderRadius: 6, fontSize: 13, border: '1px solid', borderColor: filtroMoneda === m ? 'var(--color-primary)' : 'var(--c-line-2)', background: filtroMoneda === m ? 'var(--tint-blue)' : 'var(--color-card)', color: filtroMoneda === m ? 'var(--color-primary-text)' : 'var(--c-text-2)', cursor: 'pointer', fontWeight: filtroMoneda === m ? 600 : 400 }}>
                {m || 'Todas'}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--c-text-2)', fontWeight: 500 }}>Mes:</span>
            <input type="month" value={filtroMes} onChange={e => setFiltroMes(e.target.value)} style={{ padding: '5px 10px', border: '1px solid var(--c-line-2)', borderRadius: 6, fontSize: 13, fontFamily: 'inherit' }} />
            {filtroMes && <button onClick={() => setFiltroMes('')} style={{ fontSize: 12, color: 'var(--color-text-secondary)', background: 'none', border: 'none', cursor: 'pointer' }}>Ver todo</button>}
          </div>
          <span style={{ fontSize: 12, color: 'var(--c-text-muted)', marginLeft: 'auto' }}>{movCombinados.length} movimiento{movCombinados.length !== 1 ? 's' : ''}{sMes ? ` en ${sMes}` : ''}</span>
        </div>

        {/* Tabla de movimientos combinados */}
        <div style={{ background: 'var(--color-card)', borderRadius: 12, border: '1px solid var(--c-line)', marginBottom: 24, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--c-surface)', borderBottom: '1px solid var(--c-line)' }}>
                <th style={{ padding: '10px 16px', textAlign: 'left', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Fecha</th>
                <th style={{ padding: '10px 16px', textAlign: 'left', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Caja</th>
                <th style={{ padding: '10px 16px', textAlign: 'left', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Tipo</th>
                <th style={{ padding: '10px 16px', textAlign: 'left', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Descripción</th>
                <th style={{ padding: '10px 16px', textAlign: 'left', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Comprobante</th>
                <th style={{ padding: '10px 16px', textAlign: 'right', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Importe</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ padding: 24, textAlign: 'center', color: 'var(--c-text-muted)' }}>Cargando...</td></tr>
              ) : movCombinados.length === 0 ? (
                <tr><td colSpan={6} style={{ padding: 24, textAlign: 'center', color: 'var(--c-text-muted)' }}>Sin movimientos en el período seleccionado</td></tr>
              ) : movCombinados.map((m: any, i) => {
                const esIngreso = isIngreso(m.tipo);
                const moneda = m.moneda_mov || m.caja_moneda || 'ARS';
                return (
                  <tr key={`${m.fuente}-${m.id}`} style={{ borderBottom: '1px solid var(--c-line)', background: i % 2 === 0 ? 'var(--color-card)' : 'var(--c-surface)' }}>
                    <td style={{ padding: '8px 16px', whiteSpace: 'nowrap' }}>{formatDate(m.fecha)}</td>
                    <td style={{ padding: '8px 16px', fontSize: 12 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Landmark size={12} color="var(--color-primary-text)" />
                        {m.caja_nombre}
                      </span>
                    </td>
                    <td style={{ padding: '8px 16px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: esIngreso ? 'var(--color-positive-text)' : 'var(--color-negative-text)', background: esIngreso ? 'var(--tint-green)' : 'var(--tint-red)', borderRadius: 4, padding: '2px 8px', fontWeight: 500 }}>
                        {esIngreso ? <ArrowUp size={11} /> : <ArrowDown size={11} />}
                        {m.tipo.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td style={{ padding: '8px 16px', color: 'var(--c-text-2)' }}>{m.descripcion || '—'}</td>
                    <td style={{ padding: '8px 16px', fontSize: 12, color: 'var(--color-text-secondary)' }}>
                      {m.fuente === 'rendicion' ? (
                        <a href={`/ordenes-pago?numero=${m.op_numero}`} style={{ color: 'var(--color-primary-text)', textDecoration: 'none' }}>{m.op_numero}</a>
                      ) : (m.comprobante_numero || '—')}
                    </td>
                    <td style={{ padding: '8px 16px', textAlign: 'right', fontWeight: 600, color: esIngreso ? 'var(--color-positive-text)' : 'var(--color-negative-text)' }}>
                      {esIngreso ? '+' : '−'}{fmtMonto(Number(m.importe), moneda)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Detalle por caja (acordeón) */}
        <div style={{ marginBottom: 12 }}>
          <button onClick={() => setExpandedCajas(x => !x)} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600, color: 'var(--c-text-2)', padding: '8px 0' }}>
            {expandedCajas ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            Detalle por caja
          </button>
        </div>

        {expandedCajas && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {cajas.map((caja: any) => (
              <div key={caja.id} style={{ background: 'var(--color-card)', borderRadius: 12, border: '1px solid var(--c-line)', overflow: 'hidden' }}>
                <div style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 14, cursor: 'pointer' }} onClick={() => toggleCaja(caja.id)}>
                  <Landmark size={18} color="var(--color-primary-text)" style={{ flexShrink: 0 }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{caja.nombre}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{caja.total_movimientos} movimientos · {caja.moneda}{caja.responsable ? ` · ${caja.responsable}` : ''}</div>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 16, color: (caja.saldo_actual || 0) < 0 ? 'var(--color-negative-text)' : 'var(--color-text)' }}>
                    {fmtMonto(caja.saldo_actual || 0, caja.moneda)}
                  </div>
                  {isAdmin && (
                    <button style={{ background: 'var(--tint-blue)', border: '1px solid var(--c-primary-border)', borderRadius: 7, padding: '6px 12px', fontSize: 12, cursor: 'pointer', color: 'var(--color-primary-text)', display: 'flex', alignItems: 'center', gap: 4 }}
                      onClick={e => { e.stopPropagation(); setShowMovForm(caja.id); setMovForm(emptyMov); }}>
                      <Plus size={12} /> Movimiento
                    </button>
                  )}
                  {expandedCaja[caja.id] ? <ChevronUp size={16} color="var(--c-text-muted)" /> : <ChevronDown size={16} color="var(--c-text-muted)" />}
                </div>

                {/* Saldo inicial: de acá parte el control de cuadre (saldo inicial + movimientos = saldo) */}
                <div style={{ borderTop: '1px solid var(--c-line)', padding: '10px 20px', background: 'var(--c-surface)', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', fontSize: 12.5 }} onClick={e => e.stopPropagation()}>
                  {editSaldo && editSaldo.id === caja.id ? (
                    <>
                      <div><label style={lbl}>Saldo inicial</label><input type="number" step="0.01" data-testid="saldo-inicial" style={{ ...inp, width: 160 }} value={editSaldo.saldo} onChange={e => { const v = e.target.value; setEditSaldo(p => p && { ...p, saldo: v }); }} /></div>
                      <div><label style={lbl}>Rige desde</label><input type="date" data-testid="fecha-saldo-inicial" style={{ ...inp, width: 150 }} value={editSaldo.fecha} onChange={e => { const v = e.target.value; setEditSaldo(p => p && { ...p, fecha: v }); }} /></div>
                      <div style={{ display: 'flex', gap: 8, alignSelf: 'flex-end' }}>
                        <button style={primaryBtn} onClick={guardarSaldoInicial} disabled={saving}>{saving ? '...' : 'Guardar'}</button>
                        <button style={cancelBtn} onClick={() => setEditSaldo(null)}>Cancelar</button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span style={{ color: 'var(--color-text-secondary)' }}>Saldo inicial: <strong style={{ color: 'var(--color-text)' }}>{Number(caja.saldo_inicial) || caja.fecha_saldo_inicial ? fmtMontoSigno(Number(caja.saldo_inicial) || 0, caja.moneda) : 'sin cargar'}</strong>{caja.fecha_saldo_inicial ? ` al ${formatDate(caja.fecha_saldo_inicial)}` : ''}</span>
                      <span style={{ color: 'var(--color-text-secondary)' }}>Calculado (inicial + movimientos): <strong style={{ color: 'var(--color-text)' }}>{fmtMontoSigno(Number(caja.saldo_calculado) || 0, caja.moneda)}</strong></span>
                      {Math.abs((Number(caja.saldo_actual) || 0) - (Number(caja.saldo_calculado) || 0)) >= 1
                        ? <span style={{ color: 'var(--color-negative-text)', fontWeight: 600 }}>Diferencia con el saldo: {fmtMontoSigno((Number(caja.saldo_actual) || 0) - (Number(caja.saldo_calculado) || 0), caja.moneda)}</span>
                        : <span style={{ color: 'var(--color-positive-text)', fontWeight: 600 }}>Cuadra</span>}
                      {isAdmin && (
                        <button style={{ ...cancelBtn, padding: '4px 10px', fontSize: 12 }}
                          onClick={() => setEditSaldo({ id: caja.id, saldo: String(Number(caja.saldo_inicial) || ''), fecha: caja.fecha_saldo_inicial || '' })}>
                          {Number(caja.saldo_inicial) || caja.fecha_saldo_inicial ? 'Editar saldo inicial' : 'Cargar saldo inicial'}
                        </button>
                      )}
                    </>
                  )}
                </div>

                {showMovForm === caja.id && (
                  <div style={{ borderTop: '1px solid var(--c-line)', padding: 16, background: 'var(--c-surface)' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 10, alignItems: 'end', marginBottom: 10 }}>
                      <div>
                        <label style={lbl}>Tipo</label>
                        <select style={inp} value={movForm.tipo} onChange={e => setMovForm(f => ({ ...f, tipo: e.target.value }))}>
                          {TIPOS_MOV.map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
                        </select>
                      </div>
                      <div><label style={lbl}>Fecha *</label><input type="date" style={inp} value={movForm.fecha} onChange={e => setMovForm(f => ({ ...f, fecha: e.target.value }))} /></div>
                      <div><label style={lbl}>Importe *</label><input type="number" style={inp} value={movForm.importe} onChange={e => setMovForm(f => ({ ...f, importe: e.target.value }))} /></div>
                      <div><label style={lbl}>Descripción</label><input style={inp} value={movForm.descripcion} onChange={e => setMovForm(f => ({ ...f, descripcion: e.target.value }))} /></div>
                      <div><label style={lbl}>Proyecto</label><input style={inp} value={movForm.proyecto} onChange={e => setMovForm(f => ({ ...f, proyecto: e.target.value }))} /></div>
                      <div><label style={lbl}>Área</label><input style={inp} value={movForm.area} onChange={e => setMovForm(f => ({ ...f, area: e.target.value }))} /></div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button style={primaryBtn} onClick={() => addMov(caja.id)} disabled={saving}>{saving ? '...' : 'Agregar'}</button>
                      <button style={cancelBtn} onClick={() => setShowMovForm(null)}>Cancelar</button>
                    </div>
                  </div>
                )}

                {expandedCaja[caja.id] && (
                  <div style={{ borderTop: '1px solid var(--c-line)' }}>
                    {!movimientos[caja.id] ? (
                      <p style={{ padding: 16, color: 'var(--c-text-muted)', fontSize: 13 }}>Cargando...</p>
                    ) : movimientos[caja.id].length === 0 ? (
                      <p style={{ padding: 16, color: 'var(--c-text-muted)', fontSize: 13 }}>Sin movimientos cargados</p>
                    ) : (
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                          <tr style={{ background: 'var(--c-surface)', borderBottom: '1px solid var(--c-line)' }}>
                            <th style={{ padding: '8px 16px', textAlign: 'left', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Fecha</th>
                            <th style={{ padding: '8px 16px', textAlign: 'left', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Tipo</th>
                            <th style={{ padding: '8px 16px', textAlign: 'left', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Descripción</th>
                            <th style={{ padding: '8px 16px', textAlign: 'left', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Proyecto</th>
                            <th style={{ padding: '8px 16px', textAlign: 'left', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Área</th>
                            <th style={{ padding: '8px 16px', textAlign: 'right', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Importe</th>
                            <th style={{ padding: '8px 16px', textAlign: 'right', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Saldo</th>
                          </tr>
                        </thead>
                        <tbody>
                          {movimientos[caja.id].map((m: any) => (
                            <tr key={m.id} style={{ borderBottom: '1px solid var(--c-line)' }}>
                              <td style={{ padding: '7px 16px' }}>{formatDate(m.fecha)}</td>
                              <td style={{ padding: '7px 16px' }}>
                                <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: isIngreso(m.tipo) ? 'var(--color-positive-text)' : 'var(--color-negative-text)' }}>
                                  {isIngreso(m.tipo) ? <ArrowUp size={11} /> : <ArrowDown size={11} />}
                                  {m.tipo.replace(/_/g, ' ')}
                                </span>
                              </td>
                              <td style={{ padding: '7px 16px', color: 'var(--c-text-2)' }}>{m.descripcion || '—'}</td>
                              <td style={{ padding: '7px 16px', color: 'var(--color-text-secondary)', fontSize: 12 }}>{m.proyecto || '—'}</td>
                              <td style={{ padding: '7px 16px', color: 'var(--color-text-secondary)', fontSize: 12 }}>{m.area || '—'}</td>
                              <td style={{ padding: '7px 16px', textAlign: 'right', fontWeight: 600, color: isIngreso(m.tipo) ? 'var(--color-positive-text)' : 'var(--color-negative-text)' }}>
                                {isIngreso(m.tipo) ? '+' : '−'}{fmtMonto(m.importe, caja.moneda)}
                              </td>
                              <td style={{ padding: '7px 16px', textAlign: 'right', fontFamily: 'monospace', fontSize: 12 }}>{fmtMonto(m.saldo_resultante, caja.moneda)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
