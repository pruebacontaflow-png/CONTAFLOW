"use client";

import { SelectCentroCosto } from "@/components/SelectCentroCosto";
import { TablaFiltrable } from "@/components/TablaFiltrable";
import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "next-auth/react";
import { NotaInterna } from '@/components/NotaInterna';
import { VerAsiento } from "@/components/VerAsiento";
import { Plus, Search, Edit2, Trash2, X, FileText, ExternalLink, ClipboardCheck } from "lucide-react";
import { formatCurrency, formatDate, calcularIVA, getDiasHastaVencimiento, getColorVencimiento, TRAMOS_VENCIDA, diasVencida } from "@/lib/utils";

const TIPOS_IVA = ['21%', '10.5%', 'exento', 'no_gravado'];
const TIPOS_COMP = ['A', 'B', 'C', 'E', 'M', 'Nota de Crédito A', 'Nota de Crédito B', 'Nota de Crédito C'];
const esTipoNC = (t: string) => /nota\s+de\s+cr[eé]dito/i.test(t || '');
const ESTADOS = ['pendiente_revision', 'requiere_revision', 'pendiente_pago', 'pagada', 'anulada', 'anulada_nc', 'nc_aplicada', 'a_revisar', 'observada', 'rechazada'];
const ESTADO_LABEL: Record<string, string> = {
  pendiente_revision: 'Pendiente revisión',
  requiere_revision:  'Requiere revisión',
  pendiente_pago: 'Pendiente de pago',
  pagada: 'Pagada',
  anulada: 'Anulada',
  anulada_nc: 'Anulada (NC)',
  nc_aplicada: 'NC aplicada',
  a_revisar: 'A revisar',
  observada: 'Observada',
  rechazada: 'Rechazada',
};

const emptyForm = {
  proveedor_id: '', tipo_comprobante: 'A', numero: '',
  fecha_emision: '', fecha_vencimiento: '',
  importe_neto: '', tipo_iva: '21%',
  importe_iva: '', importe_total: '',
  concepto: '', estado: 'pendiente_pago', nc_imputa_id: '', centro_costo: '',
};

export default function FacturasRecibidasPage() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === 'admin';

  const [facturas, setFacturas] = useState<any[]>([]);
  const [proveedores, setProveedores] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('');
  const [tramoFilter, setTramoFilter] = useState('');
  const [centroFilter, setCentroFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number|null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [revisionModal, setRevisionModal] = useState<any>(null);
  const [revisionAcion, setRevisionAccion] = useState<'aprobar'|'observar'>('aprobar');
  const [revisionComentario, setRevisionComentario] = useState('');
  const [revisionSaving, setRevisionSaving] = useState(false);
  // Facturas del proveedor a las que se puede imputar una nota de crédito (sin pagar ni anular)
  const [imputables, setImputables] = useState<any[]>([]);

  const handleRevisar = async () => {
    if (!revisionModal) return;
    setRevisionSaving(true);
    const res = await fetch(`/api/facturas-recibidas/${revisionModal.id}/revisar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: revisionAcion, comentario: revisionComentario }),
    });
    if (res.ok) {
      setRevisionModal(null);
      setRevisionComentario('');
      fetchFacturas();
    }
    setRevisionSaving(false);
  };

  const [soloVencidas, setSoloVencidas] = useState(false);
  const [urlLista, setUrlLista] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('estado')) setEstadoFilter(q.get('estado') || '');
    if (q.get('vencida') === '1') setSoloVencidas(true);
    if (q.get('tramo')) setTramoFilter(q.get('tramo') || '');
    setUrlLista(true);
  }, []);

  const fetchFacturas = async () => {
    if (!urlLista) return;
    setLoading(true);
    const res = await fetch(`/api/facturas-recibidas?search=${encodeURIComponent(search)}&estado=${estadoFilter}${soloVencidas ? '&vencida=1' : ''}${tramoFilter ? `&tramo=${tramoFilter}` : ''}${centroFilter ? `&centro_costo=${encodeURIComponent(centroFilter)}` : ''}`);
    setFacturas(await res.json());
    setLoading(false);
  };

  const fetchProveedores = async () => {
    const res = await fetch('/api/proveedores');
    setProveedores(await res.json());
  };

  useEffect(() => { fetchFacturas(); }, [search, estadoFilter, soloVencidas, tramoFilter, centroFilter, urlLista]);
  useEffect(() => { fetchProveedores(); }, []);

  const recalcular = (neto: string, tipoIva: string) => {
    const n = parseFloat(neto) || 0;
    const iva = calcularIVA(n, tipoIva);
    return { importe_iva: iva.toFixed(2), importe_total: (n + iva).toFixed(2) };
  };

  const [nota, setNota] = useState<'ndi' | 'nci' | null>(null);
  const [anularNota, setAnularNota] = useState<any>(null);
  const [motivoAnula, setMotivoAnula] = useState('');

  const handleNetoChange = (val: string) => {
    const { importe_iva, importe_total } = recalcular(val, form.tipo_iva);
    setForm(f => ({ ...f, importe_neto: val, importe_iva, importe_total }));
  };

  useEffect(() => {
    if (!showForm || editId || !esTipoNC(form.tipo_comprobante) || !form.proveedor_id) { setImputables([]); return; }
    let vivo = true;
    fetch(`/api/facturas-recibidas?proveedor_id=${form.proveedor_id}`).then(r => r.json()).then(d => {
      if (!vivo) return;
      const lista = Array.isArray(d) ? d : (d.facturas || []);
      setImputables(lista.filter((x: any) => !esTipoNC(x.tipo_comprobante) && !['pagada', 'anulada', 'anulada_nc', 'rechazada', 'nc_aplicada'].includes(x.estado)));
    }).catch(() => vivo && setImputables([]));
    return () => { vivo = false; };
  }, [showForm, editId, form.tipo_comprobante, form.proveedor_id]);

  const handleIvaChange = (val: string) => {
    const { importe_iva, importe_total } = recalcular(form.importe_neto, val);
    setForm(f => ({ ...f, tipo_iva: val, importe_iva, importe_total }));
  };

  const openCreate = () => {
    setForm({ ...emptyForm });
    setEditId(null);
    setError('');
    setShowForm(true);
  };

  const openEdit = (f: any) => {
    setForm({
      proveedor_id: String(f.proveedor_id),
      tipo_comprobante: f.tipo_comprobante,
      numero: f.numero,
      fecha_emision: f.fecha_emision,
      fecha_vencimiento: f.fecha_vencimiento,
      importe_neto: String(f.importe_neto),
      tipo_iva: f.tipo_iva,
      importe_iva: String(f.importe_iva),
      importe_total: String(f.importe_total),
      concepto: f.concepto,
      estado: f.estado,
      nc_imputa_id: '',
      centro_costo: f.centro_costo || '',
    });
    setEditId(f.id);
    setError('');
    setShowForm(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const url = editId ? `/api/facturas-recibidas/${editId}` : '/api/facturas-recibidas';
      const method = editId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          // Las notas de crédito se guardan en negativo (igual que las importadas): restan del saldo del proveedor
          importe_neto: (esTipoNC(form.tipo_comprobante) ? -1 : 1) * Math.abs(parseFloat(form.importe_neto) || 0),
          importe_iva: (esTipoNC(form.tipo_comprobante) ? -1 : 1) * Math.abs(parseFloat(form.importe_iva) || 0),
          importe_total: (esTipoNC(form.tipo_comprobante) ? -1 : 1) * Math.abs(parseFloat(form.importe_total) || 0),
          proveedor_id: parseInt(form.proveedor_id),
          nc_imputa_id: esTipoNC(form.tipo_comprobante) && form.nc_imputa_id ? parseInt(form.nc_imputa_id) : null,
        }),
      });
      if (!res.ok) {
        const e = await res.json();
        setError(e.error || 'Error al guardar');
      } else {
        setShowForm(false);
        fetchFacturas();
      }
    } catch { setError('Error de conexión'); }
    setSaving(false);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Eliminar esta factura?')) return;
    const res = await fetch(`/api/facturas-recibidas/${id}`, { method: 'DELETE' });
    if (!res.ok) { const e = await res.json().catch(() => ({})); alert(e.error || 'No se pudo eliminar'); }
    fetchFacturas();
  };

  const accionNota = async (id: number, accion: 'aprobar' | 'anular', motivo?: string) => {
    const res = await fetch('/api/notas-internas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion, id, motivo }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) alert(j.error || 'No se pudo completar');
    else if (j.aviso) alert(j.aviso);
    setAnularNota(null);
    setMotivoAnula('');
    fetchFacturas();
  };

  // Los totales siguen a lo que se ve (filtros de arriba y filtros de las columnas)
  const [enTabla, setEnTabla] = useState<any[] | null>(null);
  const aTotalizar = enTabla ?? facturas;
  const totales = aTotalizar.reduce((acc, f) => ({
    neto: acc.neto + f.importe_neto,
    iva: acc.iva + f.importe_iva,
    total: acc.total + f.importe_total,
  }), { neto: 0, iva: 0, total: 0 });

  return (
    <AppLayout>
      <div style={{
        background: 'var(--color-card)', borderBottom: '0.5px solid var(--color-border)',
        padding: '0 28px', height: '56px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0,
      }}>
        <div style={{ fontSize: '16px', fontWeight: '600', color: 'var(--color-text)' }}>Facturas Recibidas</div>
        {isAdmin && (
          <div style={{ display: 'flex', gap: '8px' }}>
            <button onClick={() => setNota('ndi')} style={{ ...primaryBtn, background: 'var(--color-warning)' }}>
              <Plus size={15} /> NDI
            </button>
            <button onClick={() => setNota('nci')} style={{ ...primaryBtn, background: 'var(--color-positive)' }}>
              <Plus size={15} /> NCI
            </button>
            <button onClick={openCreate} style={primaryBtn}>
              <Plus size={15} /> Nueva factura
            </button>
          </div>
        )}
      </div>

      <div style={{ padding: '24px 28px', flex: 1 }}>
        {/* Filtros */}
        <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, maxWidth: '320px' }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--c-text-muted)' }} />
            <input type="text" placeholder="Buscar factura..."
              value={search} onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: '36px', fontSize: '13px' }} />
          </div>
          <select value={estadoFilter} onChange={(e) => setEstadoFilter(e.target.value)}
            style={{ width: '180px', fontSize: '13px', padding: '8px 12px' }}>
            <option value="">Todos los estados</option>
            {ESTADOS.map(e => <option key={e} value={e}>{ESTADO_LABEL[e]}</option>)}
          </select>
          <select aria-label="Días de vencida" value={tramoFilter} onChange={(e) => setTramoFilter(e.target.value)}
            style={{ width: '170px', fontSize: '13px', padding: '8px 12px' }}>
            <option value="">Días de vencida: todos</option>
            {TRAMOS_VENCIDA.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
          <SelectCentroCosto value={centroFilter} onChange={setCentroFilter} style={{ width: '200px', fontSize: '13px', padding: '8px 12px' }} />
          {soloVencidas && (
            <button onClick={() => setSoloVencidas(false)} style={{ fontSize: '12px', padding: '6px 12px', borderRadius: '16px', border: '0.5px solid var(--c-negative-border)', background: 'var(--color-negative-light)', color: 'var(--color-negative-text)', cursor: 'pointer' }}>
              Solo vencidas ✕
            </button>
          )}
        </div>

        {/* Totales */}
        <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }}>
          {[
            { label: 'Neto total', val: totales.neto },
            { label: 'IVA total', val: totales.iva },
            { label: 'Total general', val: totales.total, bold: true },
          ].map(t => (
            <div key={t.label} style={{
              background: 'var(--color-card)', borderRadius: '8px', padding: '12px 16px',
              border: '0.5px solid var(--color-border)', minWidth: '160px',
            }}>
              <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>{t.label}</div>
              <div style={{ fontSize: '16px', fontWeight: t.bold ? '700' : '600', color: t.bold ? 'var(--color-negative-text)' : 'var(--color-text)' }}>
                {formatCurrency(t.val)}
              </div>
            </div>
          ))}
          <div style={{ background: 'var(--color-card)', borderRadius: '8px', padding: '12px 16px', border: '0.5px solid var(--color-border)' }}>
            <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Facturas</div>
            <div style={{ fontSize: '16px', fontWeight: '600' }}>{aTotalizar.length}</div>
          </div>
        </div>

        {/* Tabla */}
        <div style={{ background: 'var(--color-card)', borderRadius: '12px', border: '0.5px solid var(--color-border)', overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>Cargando...</div>
          ) : (
            <TablaFiltrable<any>
              filas={facturas}
              rowKey={f => f.id}
              vacio={`Sin facturas${search ? ' para esa búsqueda' : ''}`}
              onFiltradas={setEnTabla}
              columnas={[
                { key: 'numero', titulo: 'Número', valor: f => `${f.tipo_comprobante}-${f.numero}`, render: f => (
                  <span style={{ fontFamily: 'monospace', fontSize: '12px', fontWeight: '600' }}>
                    {f.tipo_comprobante}-{f.numero}
                    {Number(f.credito_interno) > 0 && <div style={{ fontSize: '10px', color: 'var(--color-warning-text)' }}>Crédito interno {formatCurrency(f.credito_interno)}</div>}
                  </span>
                ) },
                { key: 'proveedor', titulo: 'Proveedor', valor: f => f.proveedor_nombre, render: f => (
                  <>
                    <div style={{ fontSize: '13px', fontWeight: '500' }}>{f.proveedor_nombre}</div>
                    {f.cuit_emisor && <div style={{ fontSize: '10px', color: 'var(--c-text-muted)', fontFamily: 'monospace' }}>{f.cuit_emisor}</div>}
                    {f.concepto && <div style={{ fontSize: '11px', color: 'var(--c-text-muted)' }}>{f.concepto}</div>}
                  </>
                ) },
                { key: 'centro', titulo: 'Centro de costo', valor: f => f.centro_costo || '', cellStyle: { fontSize: '12px' }, render: f => f.centro_origen === 'a_revisar' ? <span title={f.centro_nota} style={{ color: 'var(--color-warning-text)', fontWeight: 600 }}>A revisar</span> : f.centro_costo ? <>{f.centro_costo}{f.centro_origen === 'historial' && <small title={f.centro_nota} style={{ marginLeft: 4, color: 'var(--c-text-muted)' }}>(por historial)</small>}</> : <span style={{ color: 'var(--c-text-muted)' }}>—</span> },
                { key: 'emision', titulo: 'Fecha emisión', tipo: 'fecha', valor: f => f.fecha_emision, cellStyle: { fontSize: '12px' }, render: f => formatDate(f.fecha_emision) },
                { key: 'vto', titulo: 'Vencimiento', tipo: 'fecha', valor: f => f.fecha_vencimiento, render: f => {
                  const col = getColorVencimiento(getDiasHastaVencimiento(f.fecha_vencimiento));
                  const colMap = { green: 'var(--color-positive-text)', yellow: 'var(--color-warning-text)', red: 'var(--color-negative-text)' };
                  const bgMap = { green: 'var(--color-positive-light)', yellow: 'var(--color-warning-light)', red: 'var(--color-negative-light)' };
                  return f.estado === 'pendiente_pago' ? (
                    <span style={{ background: bgMap[col], color: colMap[col], padding: '2px 7px', borderRadius: '10px', fontSize: '11px', fontWeight: '600' }}>{formatDate(f.fecha_vencimiento)}</span>
                  ) : <span style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{formatDate(f.fecha_vencimiento)}</span>;
                } },
                { key: 'dias', titulo: 'Días de vencida', tipo: 'numero', align: 'right', cellStyle: { fontSize: '12px', fontWeight: 600 },
                  valor: f => (f.estado !== 'pendiente_pago' || /^Nota de Cr/i.test(f.tipo_comprobante || '') || f.estado_pago === 'NO PAGAR') ? null : Math.max(0, diasVencida(f.fecha_vencimiento, f.fecha_emision)),
                  etiqueta: v => (Number(v) > 0 ? `${v} días` : 'Al día'),
                  render: f => {
                    if (f.estado !== 'pendiente_pago' || /^Nota de Cr/i.test(f.tipo_comprobante || '') || f.estado_pago === 'NO PAGAR') return <span style={{ color: 'var(--c-text-muted)', fontWeight: 400 }}>—</span>;
                    const dv = diasVencida(f.fecha_vencimiento, f.fecha_emision);
                    return dv > 0 ? <span style={{ color: 'var(--color-negative-text)' }}>{dv} días</span> : <span style={{ color: 'var(--color-positive-text)' }}>Al día</span>;
                  } },
                { key: 'iva', titulo: 'IVA', valor: f => f.tipo_iva, cellStyle: { fontSize: '12px' } },
                { key: 'estado', titulo: 'Estado', valor: f => ESTADO_LABEL[f.estado] || f.estado, render: f => (
                  <>
                    <span className={`badge ${
                      f.estado === 'pagada' ? 'badge-green' :
                      f.estado === 'anulada' || f.estado === 'anulada_nc' || f.estado === 'nc_aplicada' ? 'badge-gray' :
                      f.estado === 'observada' || f.estado === 'a_revisar' ? 'badge-yellow' :
                      f.estado === 'pendiente_revision' ? 'badge-blue' :
                      f.estado === 'requiere_revision' ? 'badge-yellow' :
                      f.estado === 'rechazada' ? 'badge-red' : 'badge-red'
                    }`}>
                      {ESTADO_LABEL[f.estado] || f.estado}
                    </span>

                    {(f.estado === 'anulada' || f.estado === 'anulada_nc' || f.estado === 'nc_aplicada') && f.comentario_admin ? <div style={{ fontSize: '10px', color: 'var(--color-text-secondary)', marginTop: '2px' }}>{String(f.comentario_admin).split(' | ').find((c: string) => c.startsWith('Anulada por') || c.startsWith('Anula')) || ''}</div> : null}
                    {f.cargada_por_proveedor ? <span style={{ marginLeft: '4px', fontSize: '9px', background: 'var(--color-primary-light)', color: 'var(--color-primary-text)', padding: '1px 5px', borderRadius: '8px', fontWeight: '600' }}>PROV</span> : null}
                  </>
                ) },
                { key: 'neto', titulo: 'Neto', tipo: 'numero', align: 'right', valor: f => Number(f.importe_neto), cellStyle: { fontSize: '13px' }, render: f => <span style={{ color: f.tipo_comprobante?.includes('Crédito') ? 'var(--color-warning-text)' : undefined }}>{formatCurrency(f.importe_neto)}</span> },
                { key: 'total', titulo: 'Total', tipo: 'numero', align: 'right', valor: f => Number(f.importe_total), cellStyle: { fontWeight: '700', fontSize: '13px' }, render: f => (
                  <span style={{ color: f.tipo_comprobante?.includes('Crédito') ? 'var(--color-warning-text)' : undefined }}>
                    {f.tipo_comprobante?.includes('Crédito') ? formatCurrency(-Math.abs(Number(f.importe_total) || 0)) : formatCurrency(f.importe_total)}
                  </span>
                ) },
                { key: 'acc', titulo: '', filtrable: false, render: f => (
                  <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end' }}>
                          {f.pdf_path && (
                            <a
                              href={`/api/pdf/${f.pdf_path.replace(/^facturas-pdf\//, '')}`}
                              target="_blank" rel="noopener noreferrer"
                              title="Ver PDF"
                              style={{ ...iconBtn, textDecoration: 'none', color: 'var(--color-primary-text)' }}
                            >
                              <FileText size={13} />
                            </a>
                          )}
                          {isAdmin && (
                            <>
                              {f.es_interna && f.estado === 'pendiente_revision' ? (
                                <button onClick={() => accionNota(Number(f.id), 'aprobar')} style={{ ...chip, background: 'var(--color-positive-light)', color: 'var(--color-positive-text)' }}>Aprobar</button>
                              ) : null}
                              {f.es_interna && f.estado !== 'anulada' && f.estado !== 'pendiente_revision' ? (
                                <button onClick={() => { setMotivoAnula(''); setAnularNota(f); }} style={{ ...chip, background: 'var(--color-negative-light)', color: 'var(--color-negative-text)' }}>Anular</button>
                              ) : null}
                              {!f.es_interna && f.estado === 'pendiente_revision' && (
                                <button
                                  onClick={() => { setRevisionModal(f); setRevisionAccion('aprobar'); setRevisionComentario(''); }}
                                  style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'var(--color-primary-light)', color: 'var(--color-primary-text)', border: '0.5px solid var(--c-primary-border)', borderRadius: '6px', padding: '4px 8px', fontSize: '11px', fontWeight: '600', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}
                                >
                                  <ClipboardCheck size={11} /> Revisar
                                </button>
                              )}
                              <VerAsiento tipo="factura_recibida" id={Number(f.id)} compacto />
                              {!f.es_interna && <button onClick={() => openEdit(f)} style={iconBtn}><Edit2 size={13} /></button>}
                              {(!f.es_interna || f.estado === 'pendiente_revision') && <button onClick={() => handleDelete(f.id)} style={{ ...iconBtn, color: 'var(--color-negative-text)' }}><Trash2 size={13} /></button>}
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
          <div style={{
            position: 'relative', background: 'var(--color-card)', borderRadius: '12px',
            padding: '28px', width: '640px', maxHeight: '90vh', overflowY: 'auto',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ fontSize: '16px', fontWeight: '700' }}>{editId ? 'Editar factura recibida' : 'Nueva factura recibida'}</div>
              <button onClick={() => setShowForm(false)} style={iconBtn}><X size={18} /></button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Proveedor *</label>
                <select value={form.proveedor_id} onChange={(e) => setForm(f => {
                  // Al elegir proveedor (alta) se propone su centro de costo por defecto; se puede cambiar
                  const prov = proveedores.find((p: any) => String(p.id) === e.target.value);
                  return { ...f, proveedor_id: e.target.value, centro_costo: !editId && prov?.centro_costo_defecto ? prov.centro_costo_defecto : f.centro_costo };
                })}>
                  <option value="">— Seleccioná un proveedor —</option>
                  {proveedores.map(p => <option key={p.id} value={p.id}>{p.razon_social} ({p.cuit})</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Tipo *</label>
                <select value={form.tipo_comprobante} onChange={(e) => setForm(f => ({ ...f, tipo_comprobante: e.target.value }))}>
                  {TIPOS_COMP.map(t => <option key={t} value={t}>{esTipoNC(t) ? t : `Tipo ${t}`}</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Número *</label>
                <input value={form.numero} onChange={(e) => setForm(f => ({ ...f, numero: e.target.value }))} placeholder="0001-00001234" />
              </div>
              <div>
                <label style={labelStyle}>Fecha de emisión *</label>
                <input type="date" value={form.fecha_emision} onChange={(e) => setForm(f => ({ ...f, fecha_emision: e.target.value }))} />
              </div>
              <div>
                <label style={labelStyle}>Fecha de vencimiento *</label>
                <input type="date" value={form.fecha_vencimiento} onChange={(e) => setForm(f => ({ ...f, fecha_vencimiento: e.target.value }))} />
              </div>
              <div>
                <label style={labelStyle}>Importe neto *</label>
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
                <input type="number" value={form.importe_total} readOnly style={{ background: 'var(--c-surface)', color: 'var(--color-primary-text)', fontWeight: '700' }} />
              </div>
              {esTipoNC(form.tipo_comprobante) && !editId && (
                <div style={{ gridColumn: 'span 2' }}>
                  <label style={labelStyle}>Imputa a factura</label>
                  <select value={form.nc_imputa_id} onChange={(e) => setForm(f => ({ ...f, nc_imputa_id: e.target.value }))}>
                    <option value="">— No imputa a una factura (queda como NC a favor) —</option>
                    {imputables.map((x: any) => <option key={x.id} value={x.id}>{x.tipo_comprobante}-{x.numero} · {formatCurrency(x.importe_total)} · {ESTADO_LABEL[x.estado] || x.estado}</option>)}
                  </select>
                  <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)', marginTop: '4px' }}>Si imputa una factura, la factura queda "Anulada (NC)" y ninguna de las dos se paga. Si no, la NC resta del total del proveedor al armar un lote.</div>
                </div>
              )}
              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Centro de costo</label>
                <SelectCentroCosto modo="dato" value={form.centro_costo} onChange={(v) => setForm(f => ({ ...f, centro_costo: v }))} />
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Concepto</label>
                <input value={form.concepto} onChange={(e) => setForm(f => ({ ...f, concepto: e.target.value }))} placeholder="Descripción del servicio o bien..." />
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
              <button onClick={handleSave} disabled={saving} style={primaryBtn}>
                {saving ? 'Guardando...' : 'Guardar factura'}
              </button>
            </div>
          </div>
        </div>
      )}

      {nota && (
        <NotaInterna clase={nota} proveedores={proveedores.filter((p: any) => p.cuit !== '00000000000')}
          onClose={() => setNota(null)} onSaved={() => { setNota(null); fetchFacturas(); }} />
      )}

      {anularNota && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.4)' }}>
          <div style={{ background: 'var(--color-card)', borderRadius: '12px', padding: '24px', width: '440px' }}>
            <div style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px' }}>Anular {anularNota.numero}</div>
            <label style={labelStyle}>Motivo de la anulación *</label>
            <input value={motivoAnula} onChange={e => setMotivoAnula(e.target.value)} autoFocus />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '18px' }}>
              <button onClick={() => setAnularNota(null)} style={cancelBtn}>Cancelar</button>
              <button onClick={() => accionNota(anularNota.id, 'anular', motivoAnula)} disabled={!motivoAnula.trim()} style={{ ...primaryBtn, background: 'var(--color-negative)', opacity: motivoAnula.trim() ? 1 : 0.5 }}>Anular nota</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal revisión de factura proveedor */}
      {revisionModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 400, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div onClick={() => setRevisionModal(null)} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.45)' }} />
          <div style={{ position: 'relative', background: 'var(--color-card)', borderRadius: '12px', padding: '28px', width: '480px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ fontSize: '16px', fontWeight: '700' }}>Revisar factura del proveedor</div>
              <button onClick={() => setRevisionModal(null)} style={iconBtn}><X size={18} /></button>
            </div>
            <div style={{ background: 'var(--tint-blue)', border: '0.5px solid var(--c-primary-border)', borderRadius: '8px', padding: '12px 14px', marginBottom: '18px', fontSize: '13px', color: 'var(--c-text-2)' }}>
              <strong>{revisionModal.tipo_comprobante}-{revisionModal.numero}</strong> · {revisionModal.proveedor_nombre} · {formatCurrency(revisionModal.importe_total)}
            </div>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--c-text-2)', marginBottom: '8px' }}>Acción</label>
              <div style={{ display: 'flex', gap: '10px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', cursor: 'pointer', fontSize: '13px', fontWeight: revisionAcion === 'aprobar' ? '600' : '400', color: revisionAcion === 'aprobar' ? 'var(--color-positive-text)' : 'var(--c-text-2)' }}>
                  <input type="radio" checked={revisionAcion === 'aprobar'} onChange={() => setRevisionAccion('aprobar')} />
                  ✓ Aprobar (pasa a "Pendiente pago")
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', cursor: 'pointer', fontSize: '13px', fontWeight: revisionAcion === 'observar' ? '600' : '400', color: revisionAcion === 'observar' ? 'var(--color-negative-text)' : 'var(--c-text-2)' }}>
                  <input type="radio" checked={revisionAcion === 'observar'} onChange={() => setRevisionAccion('observar')} />
                  ⚠ Observar (requiere corrección)
                </label>
              </div>
            </div>
            {revisionAcion === 'observar' && (
              <div style={{ marginBottom: '16px' }}>
                <label style={labelStyle}>Comentario para el proveedor *</label>
                <textarea value={revisionComentario} onChange={e => setRevisionComentario(e.target.value)}
                  placeholder="Explicá qué debe corregir el proveedor..."
                  rows={3}
                  style={{ resize: 'vertical', fontSize: '13px' }}
                />
              </div>
            )}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button onClick={() => setRevisionModal(null)} style={cancelBtn}>Cancelar</button>
              <button
                onClick={handleRevisar}
                disabled={revisionSaving || (revisionAcion === 'observar' && !revisionComentario.trim())}
                style={{ ...primaryBtn, background: revisionAcion === 'aprobar' ? 'var(--color-positive)' : 'var(--color-negative)' }}
              >
                {revisionSaving ? 'Procesando...' : revisionAcion === 'aprobar' ? '✓ Aprobar factura' : '⚠ Marcar observada'}
              </button>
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

const chip: React.CSSProperties = { border: 'none', borderRadius: '6px', padding: '4px 8px', fontSize: '11px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' };
