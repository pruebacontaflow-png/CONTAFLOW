"use client";

import { useEffect, useState, useCallback } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "next-auth/react";
import { Plus, Landmark, ArrowUp, ArrowDown, ChevronDown, ChevronUp, Wallet, DollarSign } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

const lbl: React.CSSProperties = { fontSize: 12, color: '#6b7280', fontWeight: 500, display: 'block', marginBottom: 4 };
const inp: React.CSSProperties = { width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 7, fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box' };
const primaryBtn: React.CSSProperties = { background: '#185fa5', color: 'white', border: 'none', borderRadius: 7, padding: '8px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 };
const cancelBtn: React.CSSProperties = { background: '#f3f4f6', color: '#374151', border: '1px solid #e5e7eb', borderRadius: 7, padding: '8px 16px', fontSize: 13, cursor: 'pointer' };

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
            <h1 style={{ fontSize: 22, fontWeight: 700, color: '#111827', margin: 0 }}>Fondo Fijo</h1>
            <p style={{ fontSize: 13, color: '#6b7280', margin: '4px 0 0' }}>Efectivo disponible y movimientos de caja</p>
          </div>
        </div>

        {/* Totales por moneda */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 28 }}>
          <div style={{ background: '#eff6ff', borderRadius: 12, padding: '20px 24px', border: '1px solid #bfdbfe', display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ background: '#185fa5', borderRadius: 10, padding: 10 }}>
              <Wallet size={24} color="white" />
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#6b7280', fontWeight: 600, marginBottom: 4 }}>EFECTIVO ARS</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: totalARS < 0 ? '#993C1D' : '#185fa5' }}>
                {fmtARS(totalARS)}
              </div>
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>
                {cajas.filter(c => c.moneda === 'ARS').map(c => `${c.nombre}: ${fmtARS(c.saldo_actual || 0)}`).join(' · ')}
              </div>
            </div>
          </div>
          <div style={{ background: '#f0fdf4', borderRadius: 12, padding: '20px 24px', border: '1px solid #bbf7d0', display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ background: '#0F6E56', borderRadius: 10, padding: 10 }}>
              <DollarSign size={24} color="white" />
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#6b7280', fontWeight: 600, marginBottom: 4 }}>EFECTIVO USD</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: totalUSD < 0 ? '#993C1D' : '#0F6E56' }}>
                {fmtUSD(totalUSD)}
              </div>
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>
                {cajas.filter(c => c.moneda === 'USD').map(c => `${c.nombre}: ${fmtUSD(c.saldo_actual || 0)}`).join(' · ')}
              </div>
            </div>
          </div>
        </div>

        {/* Filtros */}
        <div style={{ background: 'white', borderRadius: 10, border: '1px solid #e5e7eb', padding: '14px 20px', marginBottom: 20, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#374151', fontWeight: 500 }}>Moneda:</span>
            {['', 'ARS', 'USD'].map(m => (
              <button key={m} onClick={() => setFiltroMoneda(m)} style={{ padding: '4px 12px', borderRadius: 6, fontSize: 13, border: '1px solid', borderColor: filtroMoneda === m ? '#185fa5' : '#d1d5db', background: filtroMoneda === m ? '#eff6ff' : 'white', color: filtroMoneda === m ? '#185fa5' : '#374151', cursor: 'pointer', fontWeight: filtroMoneda === m ? 600 : 400 }}>
                {m || 'Todas'}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#374151', fontWeight: 500 }}>Mes:</span>
            <input type="month" value={filtroMes} onChange={e => setFiltroMes(e.target.value)} style={{ padding: '5px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, fontFamily: 'inherit' }} />
            {filtroMes && <button onClick={() => setFiltroMes('')} style={{ fontSize: 12, color: '#6b7280', background: 'none', border: 'none', cursor: 'pointer' }}>Ver todo</button>}
          </div>
          <span style={{ fontSize: 12, color: '#9ca3af', marginLeft: 'auto' }}>{movCombinados.length} movimiento{movCombinados.length !== 1 ? 's' : ''}{sMes ? ` en ${sMes}` : ''}</span>
        </div>

        {/* Tabla de movimientos combinados */}
        <div style={{ background: 'white', borderRadius: 12, border: '1px solid #e5e7eb', marginBottom: 24, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                <th style={{ padding: '10px 16px', textAlign: 'left', color: '#6b7280', fontWeight: 600 }}>Fecha</th>
                <th style={{ padding: '10px 16px', textAlign: 'left', color: '#6b7280', fontWeight: 600 }}>Caja</th>
                <th style={{ padding: '10px 16px', textAlign: 'left', color: '#6b7280', fontWeight: 600 }}>Tipo</th>
                <th style={{ padding: '10px 16px', textAlign: 'left', color: '#6b7280', fontWeight: 600 }}>Descripción</th>
                <th style={{ padding: '10px 16px', textAlign: 'left', color: '#6b7280', fontWeight: 600 }}>Comprobante</th>
                <th style={{ padding: '10px 16px', textAlign: 'right', color: '#6b7280', fontWeight: 600 }}>Importe</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ padding: 24, textAlign: 'center', color: '#9ca3af' }}>Cargando...</td></tr>
              ) : movCombinados.length === 0 ? (
                <tr><td colSpan={6} style={{ padding: 24, textAlign: 'center', color: '#9ca3af' }}>Sin movimientos en el período seleccionado</td></tr>
              ) : movCombinados.map((m: any, i) => {
                const esIngreso = isIngreso(m.tipo);
                const moneda = m.moneda_mov || m.caja_moneda || 'ARS';
                return (
                  <tr key={`${m.fuente}-${m.id}`} style={{ borderBottom: '1px solid #f3f4f6', background: i % 2 === 0 ? 'white' : '#fafafa' }}>
                    <td style={{ padding: '8px 16px', whiteSpace: 'nowrap' }}>{formatDate(m.fecha)}</td>
                    <td style={{ padding: '8px 16px', fontSize: 12 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Landmark size={12} color="#185fa5" />
                        {m.caja_nombre}
                      </span>
                    </td>
                    <td style={{ padding: '8px 16px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: esIngreso ? '#0F6E56' : '#993C1D', background: esIngreso ? '#f0fdf4' : '#fff1f0', borderRadius: 4, padding: '2px 8px', fontWeight: 500 }}>
                        {esIngreso ? <ArrowUp size={11} /> : <ArrowDown size={11} />}
                        {m.tipo.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td style={{ padding: '8px 16px', color: '#374151' }}>{m.descripcion || '—'}</td>
                    <td style={{ padding: '8px 16px', fontSize: 12, color: '#6b7280' }}>
                      {m.fuente === 'rendicion' ? (
                        <a href={`/ordenes-pago?numero=${m.op_numero}`} style={{ color: '#185fa5', textDecoration: 'none' }}>{m.op_numero}</a>
                      ) : (m.comprobante_numero || '—')}
                    </td>
                    <td style={{ padding: '8px 16px', textAlign: 'right', fontWeight: 600, color: esIngreso ? '#0F6E56' : '#993C1D' }}>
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
          <button onClick={() => setExpandedCajas(x => !x)} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600, color: '#374151', padding: '8px 0' }}>
            {expandedCajas ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            Detalle por caja
          </button>
        </div>

        {expandedCajas && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {cajas.map((caja: any) => (
              <div key={caja.id} style={{ background: 'white', borderRadius: 12, border: '1px solid #e5e7eb', overflow: 'hidden' }}>
                <div style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 14, cursor: 'pointer' }} onClick={() => toggleCaja(caja.id)}>
                  <Landmark size={18} color="#185fa5" style={{ flexShrink: 0 }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{caja.nombre}</div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>{caja.total_movimientos} movimientos · {caja.moneda}{caja.responsable ? ` · ${caja.responsable}` : ''}</div>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 16, color: (caja.saldo_actual || 0) < 0 ? '#993C1D' : '#111827' }}>
                    {fmtMonto(caja.saldo_actual || 0, caja.moneda)}
                  </div>
                  {isAdmin && (
                    <button style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 7, padding: '6px 12px', fontSize: 12, cursor: 'pointer', color: '#185fa5', display: 'flex', alignItems: 'center', gap: 4 }}
                      onClick={e => { e.stopPropagation(); setShowMovForm(caja.id); setMovForm(emptyMov); }}>
                      <Plus size={12} /> Movimiento
                    </button>
                  )}
                  {expandedCaja[caja.id] ? <ChevronUp size={16} color="#9ca3af" /> : <ChevronDown size={16} color="#9ca3af" />}
                </div>

                {/* Saldo inicial: de acá parte el control de cuadre (saldo inicial + movimientos = saldo) */}
                <div style={{ borderTop: '1px solid #f3f4f6', padding: '10px 20px', background: '#fafbfc', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', fontSize: 12.5 }} onClick={e => e.stopPropagation()}>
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
                      <span style={{ color: '#6b7280' }}>Saldo inicial: <strong style={{ color: '#111827' }}>{Number(caja.saldo_inicial) || caja.fecha_saldo_inicial ? fmtMontoSigno(Number(caja.saldo_inicial) || 0, caja.moneda) : 'sin cargar'}</strong>{caja.fecha_saldo_inicial ? ` al ${formatDate(caja.fecha_saldo_inicial)}` : ''}</span>
                      <span style={{ color: '#6b7280' }}>Calculado (inicial + movimientos): <strong style={{ color: '#111827' }}>{fmtMontoSigno(Number(caja.saldo_calculado) || 0, caja.moneda)}</strong></span>
                      {Math.abs((Number(caja.saldo_actual) || 0) - (Number(caja.saldo_calculado) || 0)) >= 1
                        ? <span style={{ color: '#993C1D', fontWeight: 600 }}>Diferencia con el saldo: {fmtMontoSigno((Number(caja.saldo_actual) || 0) - (Number(caja.saldo_calculado) || 0), caja.moneda)}</span>
                        : <span style={{ color: '#0F6E56', fontWeight: 600 }}>Cuadra</span>}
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
                  <div style={{ borderTop: '1px solid #f3f4f6', padding: 16, background: '#f9fafb' }}>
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
                  <div style={{ borderTop: '1px solid #f3f4f6' }}>
                    {!movimientos[caja.id] ? (
                      <p style={{ padding: 16, color: '#9ca3af', fontSize: 13 }}>Cargando...</p>
                    ) : movimientos[caja.id].length === 0 ? (
                      <p style={{ padding: 16, color: '#9ca3af', fontSize: 13 }}>Sin movimientos cargados</p>
                    ) : (
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                          <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                            <th style={{ padding: '8px 16px', textAlign: 'left', color: '#6b7280', fontWeight: 600 }}>Fecha</th>
                            <th style={{ padding: '8px 16px', textAlign: 'left', color: '#6b7280', fontWeight: 600 }}>Tipo</th>
                            <th style={{ padding: '8px 16px', textAlign: 'left', color: '#6b7280', fontWeight: 600 }}>Descripción</th>
                            <th style={{ padding: '8px 16px', textAlign: 'left', color: '#6b7280', fontWeight: 600 }}>Proyecto</th>
                            <th style={{ padding: '8px 16px', textAlign: 'left', color: '#6b7280', fontWeight: 600 }}>Área</th>
                            <th style={{ padding: '8px 16px', textAlign: 'right', color: '#6b7280', fontWeight: 600 }}>Importe</th>
                            <th style={{ padding: '8px 16px', textAlign: 'right', color: '#6b7280', fontWeight: 600 }}>Saldo</th>
                          </tr>
                        </thead>
                        <tbody>
                          {movimientos[caja.id].map((m: any) => (
                            <tr key={m.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                              <td style={{ padding: '7px 16px' }}>{formatDate(m.fecha)}</td>
                              <td style={{ padding: '7px 16px' }}>
                                <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: isIngreso(m.tipo) ? '#0F6E56' : '#993C1D' }}>
                                  {isIngreso(m.tipo) ? <ArrowUp size={11} /> : <ArrowDown size={11} />}
                                  {m.tipo.replace(/_/g, ' ')}
                                </span>
                              </td>
                              <td style={{ padding: '7px 16px', color: '#374151' }}>{m.descripcion || '—'}</td>
                              <td style={{ padding: '7px 16px', color: '#6b7280', fontSize: 12 }}>{m.proyecto || '—'}</td>
                              <td style={{ padding: '7px 16px', color: '#6b7280', fontSize: 12 }}>{m.area || '—'}</td>
                              <td style={{ padding: '7px 16px', textAlign: 'right', fontWeight: 600, color: isIngreso(m.tipo) ? '#0F6E56' : '#993C1D' }}>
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
