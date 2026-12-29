"use client";

import { TablaFiltrable } from "@/components/TablaFiltrable";
import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "next-auth/react";
import { Plus, Search, Edit2, Trash2, X, FileText, Paperclip } from "lucide-react";
import { VerAsiento } from "@/components/VerAsiento";
import { formatCurrency, formatDate, calcularIVA, getDiasHastaVencimiento, getColorVencimiento } from "@/lib/utils";

const TIPOS_IVA = ['21%', '10.5%', 'exento', 'no_gravado'];
const TIPOS_COMP = ['A', 'B', 'C', 'E', 'M'];
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const ESTADOS = ['cobro_pendiente', 'cobrada', 'a_revisar'];
const ESTADO_LABEL: Record<string, string> = { cobro_pendiente: 'Cobro pendiente', cobrada: 'Cobrada', vencida: 'Vencida', anulada: 'Anulada (NC)', a_revisar: 'A revisar' };
const emptyForm = { cliente_id:'', tipo_comprobante:'A', numero:'', fecha_emision:'', fecha_vencimiento:'', importe_neto:'', tipo_iva:'21%', importe_iva:'', importe_total:'', concepto:'', estado:'cobro_pendiente' };

export default function FacturasEmitidasPage() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === 'admin';
  const [facturas, setFacturas] = useState<any[]>([]);
  const [clientes, setClientes] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number|null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Período por fecha de emisión: año + mes, o desde/hasta (los dos modos no se mezclan)
  const [anio, setAnio] = useState('');
  const [mes, setMes] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [vence7d, setVence7d] = useState(false);
  const [urlLista, setUrlLista] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('estado')) setEstadoFilter(q.get('estado') || '');
    if (q.get('vence') === '7d') setVence7d(true);
    if (q.get('buscar')) setSearch(q.get('buscar') || '');
    const qm = q.get('mes') || '';
    if (/^\d{4}-\d{2}$/.test(qm)) { setAnio(qm.slice(0, 4)); setMes(qm.slice(5)); }
    else if (/^\d{4}$/.test(q.get('anio') || '')) setAnio(q.get('anio') || '');
    if (q.get('desde')) setDesde(q.get('desde') || '');
    if (q.get('hasta')) setHasta(q.get('hasta') || '');
    setUrlLista(true);
  }, []);

  const fetchFacturas = async () => {
    if (!urlLista) return;
    setLoading(true);
    const per = desde || hasta
      ? `${desde ? `&desde=${desde}` : ''}${hasta ? `&hasta=${hasta}` : ''}`
      : anio && mes ? `&mes=${anio}-${mes}` : anio ? `&anio=${anio}` : '';
    const res = await fetch(`/api/facturas-emitidas?search=${encodeURIComponent(search)}&estado=${estadoFilter}${vence7d ? '&vence=7d' : ''}${per}`);
    setFacturas(await res.json());
    setLoading(false);
  };

  useEffect(() => { fetchFacturas(); }, [search, estadoFilter, vence7d, urlLista, anio, mes, desde, hasta]);
  useEffect(() => { fetch('/api/clientes').then(r => r.json()).then(setClientes); }, []);

  const recalcular = (neto: string, tipoIva: string) => {
    const n = parseFloat(neto) || 0;
    const iva = calcularIVA(n, tipoIva);
    return { importe_iva: iva.toFixed(2), importe_total: (n + iva).toFixed(2) };
  };

  const handleNetoChange = (val: string) => {
    const { importe_iva, importe_total } = recalcular(val, form.tipo_iva);
    setForm(f => ({ ...f, importe_neto: val, importe_iva, importe_total }));
  };

  const handleIvaChange = (val: string) => {
    const { importe_iva, importe_total } = recalcular(form.importe_neto, val);
    setForm(f => ({ ...f, tipo_iva: val, importe_iva, importe_total }));
  };

  const openEdit = (f: any) => {
    setForm({ cliente_id: String(f.cliente_id), tipo_comprobante: f.tipo_comprobante, numero: f.numero, fecha_emision: f.fecha_emision, fecha_vencimiento: f.fecha_vencimiento, importe_neto: String(f.importe_neto), tipo_iva: f.tipo_iva, importe_iva: String(f.importe_iva), importe_total: String(f.importe_total), concepto: f.concepto, estado: f.estado });
    setEditId(f.id); setError(''); setShowForm(true);
  };

  const handleSave = async () => {
    setSaving(true); setError('');
    const url = editId ? `/api/facturas-emitidas/${editId}` : '/api/facturas-emitidas';
    const res = await fetch(url, { method: editId ? 'PUT' : 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ ...form, importe_neto: parseFloat(form.importe_neto)||0, importe_iva: parseFloat(form.importe_iva)||0, importe_total: parseFloat(form.importe_total)||0, cliente_id: parseInt(form.cliente_id) }) });
    if (!res.ok) { const e = await res.json(); setError(e.error||'Error'); }
    else { setShowForm(false); fetchFacturas(); }
    setSaving(false);
  };

  // Los totales siguen a lo que se ve (filtros de arriba y filtros de las columnas)
  const [enTabla, setEnTabla] = useState<any[] | null>(null);
  const aTotalizar = enTabla ?? facturas;
  const totales = aTotalizar.reduce((acc, f) => ({ neto: acc.neto+f.importe_neto, iva: acc.iva+f.importe_iva, total: acc.total+f.importe_total }), { neto:0, iva:0, total:0 });

  return (
    <AppLayout>
      <div style={{ background: 'var(--color-card)', borderBottom: '0.5px solid var(--color-border)', padding: '0 28px', height: '56px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div style={{ fontSize: '16px', fontWeight: '600' }}>Facturas Emitidas</div>
        {isAdmin && (
          <button onClick={() => { setForm({...emptyForm}); setEditId(null); setError(''); setShowForm(true); }} style={primaryBtn}>
            <Plus size={15} /> Nueva factura
          </button>
        )}
      </div>

      <div style={{ padding: '24px 28px', flex: 1 }}>
        <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1, maxWidth: '320px' }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--c-text-muted)' }} />
            <input type="text" placeholder="Buscar factura..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ paddingLeft: '36px', fontSize: '13px' }} />
          </div>
          <select value={estadoFilter} onChange={(e) => setEstadoFilter(e.target.value)} style={{ width: '180px', fontSize: '13px' }}>
            <option value="">Todos los estados</option>
            {ESTADOS.map(e => <option key={e} value={e}>{ESTADO_LABEL[e]}</option>)}
          </select>
          <select aria-label="Año" value={anio} onChange={(e) => { setAnio(e.target.value); setDesde(''); setHasta(''); if (!e.target.value) setMes(''); }} style={{ width: '110px', fontSize: '13px' }} disabled={!!(desde || hasta)}>
            <option value="">Todos los años</option>
            {['2024', '2025', '2026', '2027'].map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <select aria-label="Mes" value={mes} onChange={(e) => { setMes(e.target.value); setDesde(''); setHasta(''); }} style={{ width: '130px', fontSize: '13px' }} disabled={!anio || !!(desde || hasta)}>
            <option value="">Todos los meses</option>
            {MESES.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}
          </select>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
            Desde <input type="date" value={desde} onChange={(e) => { setDesde(e.target.value); setAnio(''); setMes(''); }} style={{ width: '140px', fontSize: '13px' }} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
            Hasta <input type="date" value={hasta} onChange={(e) => { setHasta(e.target.value); setAnio(''); setMes(''); }} style={{ width: '140px', fontSize: '13px' }} />
          </label>
          {(anio || desde || hasta) && (
            <button onClick={() => { setAnio(''); setMes(''); setDesde(''); setHasta(''); }} style={{ fontSize: '12px', padding: '6px 12px', borderRadius: '16px', border: '0.5px solid var(--color-border-strong)', background: 'var(--color-card)', color: 'var(--color-text-secondary)', cursor: 'pointer' }}>
              Quitar período ✕
            </button>
          )}
          {vence7d && (
            <button onClick={() => setVence7d(false)} style={{ fontSize: '12px', padding: '6px 12px', borderRadius: '16px', border: '0.5px solid var(--c-negative-border)', background: 'var(--color-negative-light)', color: 'var(--color-negative-text)', cursor: 'pointer' }}>
              Vencen en 7 días ✕
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }}>
          {[
            { label: 'Neto total', val: totales.neto },
            { label: 'IVA total', val: totales.iva },
            { label: 'Total general', val: totales.total, bold: true },
            { label: 'Facturas', val: aTotalizar.length, isCnt: true },
          ].map(t => (
            <div key={t.label} style={{ background: 'var(--color-card)', borderRadius: '8px', padding: '12px 16px', border: '0.5px solid var(--color-border)', minWidth: '140px' }}>
              <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>{t.label}</div>
              <div style={{ fontSize: '16px', fontWeight: t.bold ? '700' : '600', color: t.bold ? 'var(--color-positive-text)' : 'var(--color-text)' }}>
                {t.isCnt ? t.val : formatCurrency(t.val as number)}
              </div>
            </div>
          ))}
        </div>

        <div style={{ background: 'var(--color-card)', borderRadius: '12px', border: '0.5px solid var(--color-border)', overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>Cargando...</div>
          ) : (
            <TablaFiltrable<any>
              filas={facturas}
              rowKey={f => f.id}
              vacio="Sin facturas"
              onFiltradas={setEnTabla}
              columnas={[
                { key: 'numero', titulo: 'Número', valor: f => `${f.tipo_comprobante}-${f.numero}`, render: f => <span style={{ fontFamily: 'monospace', fontSize: '12px', fontWeight: '600' }}>{f.tipo_comprobante}-{f.numero}</span> },
                { key: 'cliente', titulo: 'Cliente', valor: f => f.cliente_nombre, render: f => (
                  <>
                    <div style={{ fontWeight: '500' }}>{f.cliente_nombre}</div>
                    {f.cuit_receptor && <div style={{ fontSize: '10px', color: 'var(--c-text-muted)', fontFamily: 'monospace' }}>{f.cuit_receptor}</div>}
                    {f.concepto && <div style={{ fontSize: '11px', color: 'var(--c-text-muted)' }}>{f.concepto}</div>}
                  </>
                ) },
                { key: 'emision', titulo: 'Fecha emisión', tipo: 'fecha', valor: f => f.fecha_emision, cellStyle: { fontSize: '12px' }, render: f => formatDate(f.fecha_emision) },
                { key: 'vto', titulo: 'Vencimiento', tipo: 'fecha', valor: f => f.fecha_vencimiento, render: f => {
                  const col = getColorVencimiento(getDiasHastaVencimiento(f.fecha_vencimiento));
                  const colMap = { green: 'var(--color-positive-text)', yellow: 'var(--color-warning-text)', red: 'var(--color-negative-text)' };
                  const bgMap = { green: 'var(--color-positive-light)', yellow: 'var(--color-warning-light)', red: 'var(--color-negative-light)' };
                  return (
                    <>
                      {f.estado === 'cobro_pendiente' ? (
                        <span style={{ background: bgMap[col], color: colMap[col], padding: '2px 7px', borderRadius: '10px', fontSize: '11px', fontWeight: '600' }}>
                          {f.fecha_vencimiento ? formatDate(f.fecha_vencimiento) : '—'}
                        </span>
                      ) : <span style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{f.fecha_vencimiento ? formatDate(f.fecha_vencimiento) : '—'}</span>}
                      {f.vencimiento_origen === 'calculado' && (
                        <div title={`La factura no trae vencimiento: se calculó con el plazo del acuerdo o del cliente`} style={{ fontSize: '10px', color: 'var(--color-warning-text)', fontWeight: '600', marginTop: '2px' }}>calculado</div>
                      )}
                    </>
                  );
                } },
                { key: 'iva', titulo: 'IVA', valor: f => f.tipo_iva, cellStyle: { fontSize: '12px' } },
                { key: 'estado', titulo: 'Estado', valor: f => ESTADO_LABEL[f.estado] || f.estado, render: f => {
                  const dias = getDiasHastaVencimiento(f.fecha_vencimiento);
                  return (
                    <>
                      <span className={`badge ${f.estado === 'cobrada' ? 'badge-green' : f.estado === 'vencida' ? 'badge-red' : f.estado === 'a_revisar' ? 'badge-yellow' : 'badge-blue'}`}>
                        {ESTADO_LABEL[f.estado] || f.estado}
                      </span>
                      {f.estado !== 'cobrada' && f.estado !== 'anulada' && f.estado !== 'a_revisar' && f.plazo_dias && Math.abs(dias) > Number(f.plazo_dias) && (
                        <div style={{ fontSize: '10px', color: 'var(--color-negative-text)', fontWeight: '600', marginTop: '2px' }}>⚠ Avisar a legales</div>
                      )}
                    </>
                  );
                } },
                { key: 'neto', titulo: 'Neto', tipo: 'numero', align: 'right', valor: f => Number(f.importe_neto), cellStyle: { fontSize: '13px' }, render: f => <span style={{ color: f.tipo_comprobante?.includes('Crédito') ? 'var(--color-warning-text)' : undefined }}>{formatCurrency(f.importe_neto)}</span> },
                { key: 'total', titulo: 'Total', tipo: 'numero', align: 'right', valor: f => Number(f.importe_total), cellStyle: { fontWeight: '700', fontSize: '13px' }, render: f => (
                  <span style={{ color: f.tipo_comprobante?.includes('Crédito') ? 'var(--color-warning-text)' : undefined }}>{f.tipo_comprobante?.includes('Crédito') ? '− ' : ''}{formatCurrency(f.importe_total)}</span>
                ) },
                { key: 'acc', titulo: '', filtrable: false, render: f => (
                  <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end' }}>
                          {f.pdf_path && (
                            <a
                              href={`/api/pdf/${f.pdf_path.replace(/^facturas-pdf\//, '')}`}
                              target="_blank" rel="noopener noreferrer"
                              title="Ver PDF"
                              style={{ background: 'var(--c-surface)', border: '0.5px solid var(--color-border)', borderRadius: '7px', width: '30px', height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--color-primary-text)', textDecoration: 'none' }}
                            >
                              <FileText size={13} />
                            </a>
                          )}
                          {String(f.pdf_extra_paths || '').split(';').filter(Boolean).map((p: string) => (
                            <a key={p} href={`/api/pdf/${p.replace(/^facturas-pdf\//, '').split('/').map(encodeURIComponent).join('/')}`} target="_blank" rel="noopener noreferrer"
                              title={`Adjunto: ${p.split('/').pop()}`} style={{ ...iconBtn, color: 'var(--color-primary-text)', textDecoration: 'none' }}>
                              <Paperclip size={13} />
                            </a>
                          ))}
                          {isAdmin && (
                            <>
                              <button onClick={() => openEdit(f)} style={iconBtn}><Edit2 size={13} /></button>
                              <VerAsiento tipo="factura_emitida" id={Number(f.id)} compacto />
                              <button onClick={async () => { if (confirm('¿Eliminar?')) { const r = await fetch(`/api/facturas-emitidas/${f.id}`, {method:'DELETE'}); if (!r.ok) { const e = await r.json().catch(() => ({})); alert(e.error || 'No se pudo eliminar'); } fetchFacturas(); } }} style={{ ...iconBtn, color: 'var(--color-negative-text)' }}><Trash2 size={13} /></button>
                            </>
                          )}
                        </div>
                ) },
              ]}
            />
          )}
        </div>
      </div>

      {showForm && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div onClick={() => setShowForm(false)} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)' }} />
          <div style={{ position: 'relative', background: 'var(--color-card)', borderRadius: '12px', padding: '28px', width: '640px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ fontSize: '16px', fontWeight: '700' }}>{editId ? 'Editar factura emitida' : 'Nueva factura emitida'}</div>
              <button onClick={() => setShowForm(false)} style={iconBtn}><X size={18} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Cliente *</label>
                <select value={form.cliente_id} onChange={(e) => setForm(f => ({ ...f, cliente_id: e.target.value }))}>
                  <option value="">— Seleccioná un cliente —</option>
                  {clientes.map(c => <option key={c.id} value={c.id}>{c.razon_social} ({c.cuit})</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Tipo</label>
                <select value={form.tipo_comprobante} onChange={(e) => setForm(f => ({ ...f, tipo_comprobante: e.target.value }))}>
                  {TIPOS_COMP.map(t => <option key={t} value={t}>Tipo {t}</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Número *</label>
                <input value={form.numero} onChange={(e) => setForm(f => ({ ...f, numero: e.target.value }))} placeholder="0001-00003456" />
              </div>
              <div>
                <label style={labelStyle}>Fecha emisión</label>
                <input type="date" value={form.fecha_emision} onChange={(e) => setForm(f => ({ ...f, fecha_emision: e.target.value }))} />
              </div>
              <div>
                <label style={labelStyle}>Fecha vencimiento</label>
                <input type="date" value={form.fecha_vencimiento} onChange={(e) => setForm(f => ({ ...f, fecha_vencimiento: e.target.value }))} />
              </div>
              <div>
                <label style={labelStyle}>Importe neto</label>
                <input type="number" value={form.importe_neto} onChange={(e) => handleNetoChange(e.target.value)} placeholder="0.00" />
              </div>
              <div>
                <label style={labelStyle}>Tipo de IVA</label>
                <select value={form.tipo_iva} onChange={(e) => handleIvaChange(e.target.value)}>
                  {TIPOS_IVA.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>IVA calculado</label>
                <input type="number" value={form.importe_iva} readOnly style={{ background: 'var(--c-surface)', color: 'var(--color-text-secondary)' }} />
              </div>
              <div>
                <label style={labelStyle}>Total</label>
                <input type="number" value={form.importe_total} readOnly style={{ background: 'var(--c-surface)', color: 'var(--color-positive-text)', fontWeight: '700' }} />
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Concepto</label>
                <input value={form.concepto} onChange={(e) => setForm(f => ({ ...f, concepto: e.target.value }))} placeholder="Descripción..." />
              </div>
              <div>
                <label style={labelStyle}>Estado</label>
                <select value={form.estado} onChange={(e) => setForm(f => ({ ...f, estado: e.target.value }))}>
                  {ESTADOS.map(e => <option key={e} value={e}>{ESTADO_LABEL[e]}</option>)}
                </select>
              </div>
            </div>
            {error && <div style={{ color: 'var(--color-negative-text)', fontSize: '13px', marginTop: '12px' }}>{error}</div>}
            <div style={{ display: 'flex', gap: '10px', marginTop: '20px', justifyContent: 'flex-end' }}>
              <button onClick={() => setShowForm(false)} style={cancelBtn}>Cancelar</button>
              <button onClick={handleSave} disabled={saving} style={primaryBtn}>{saving ? 'Guardando...' : 'Guardar factura'}</button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

const labelStyle: React.CSSProperties = { display: 'block', fontSize: '12px', fontWeight: '500', color: 'var(--c-text-2)', marginBottom: '5px' };
const iconBtn: React.CSSProperties = { background: 'var(--c-surface)', border: '0.5px solid var(--color-border)', borderRadius: '7px', width: '30px', height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--color-text-secondary)' };
const primaryBtn: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: '7px', background: 'var(--color-primary)', color: 'white', border: 'none', borderRadius: '8px', padding: '8px 16px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', fontFamily: 'inherit' };
const cancelBtn: React.CSSProperties = { background: 'var(--color-card)', color: 'var(--c-text-2)', border: '0.5px solid var(--color-border-strong)', borderRadius: '8px', padding: '9px 20px', fontSize: '14px', fontWeight: '500', cursor: 'pointer', fontFamily: 'inherit' };
