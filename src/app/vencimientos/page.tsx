"use client";

import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "next-auth/react";
import { Plus, X, Edit2, Trash2, Calendar, AlertTriangle, Check, List, ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { formatCurrency, formatDate, getDiasHastaVencimiento, getColorVencimiento } from "@/lib/utils";
import { TablaFiltrable } from "@/components/TablaFiltrable";

const CONCEPTOS = ['Proveedor', 'Impuesto', 'Seguro', 'Servicio', 'Otro'];
const CONCEPTO_BADGE: Record<string, string> = { Proveedor: 'badge-yellow', Impuesto: 'badge-blue', Seguro: 'badge-green', Servicio: 'badge-gray', Otro: 'badge-gray' };
/** Cuenta corriente del proveedor (se abre ya desplegada) */
const irACuentaCorriente = (router: any, v: any) => { if (v.concepto === 'Proveedor' && v.proveedor_id) router.push(`/cuentas-corrientes?proveedor=${v.proveedor_id}`); };

const emptyForm = { descripcion: '', fecha_vencimiento: '', importe: '', estado: 'pendiente', concepto: 'Impuesto', proveedor_id: '' };

export default function VencimientosPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === 'admin';
  const [vencimientos, setVencimientos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [incluirPagados, setIncluirPagados] = useState(false);
  const [vista, setVista] = useState<'lista'|'calendario'>('lista');
  const [calMes, setCalMes] = useState(() => { const n = new Date(); return { year: n.getFullYear(), month: n.getMonth() }; });
  const [calDiaSeleccionado, setCalDiaSeleccionado] = useState<string|null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number|null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [proveedores, setProveedores] = useState<any[]>([]);

  useEffect(() => { (async () => { const r = await fetch('/api/proveedores'); if (r.ok) setProveedores(await r.json()); })(); }, []);

  const fetchData = async () => {
    setLoading(true);
    const res = await fetch(`/api/vencimientos?incluirPagados=${incluirPagados}`);
    setVencimientos(await res.json());
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [incluirPagados]);

  const handleSave = async () => {
    setSaving(true);
    const url = editId ? `/api/vencimientos/${editId}` : '/api/vencimientos';
    const res = await fetch(url, { method: editId ? 'PUT' : 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ ...form, importe: parseFloat(form.importe) || 0, proveedor_id: form.concepto === 'Proveedor' && form.proveedor_id ? Number(form.proveedor_id) : null }) });
    if (res.ok) { setShowForm(false); fetchData(); } else { const e = await res.json().catch(() => ({})); alert(e.error || 'No se pudo guardar'); }
    setSaving(false);
  };

  const marcarPagado = async (id: number, v: any) => {
    if (v.tipo !== 'fiscal') return;
    await fetch(`/api/vencimientos/${id}`, { method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ ...v, estado: 'pagado' }) });
    fetchData();
  };

  // Los pagados (cuando se muestran con "Incluir pagados") no cuentan como vencidos ni como saldo a pagar
  const pendientes = vencimientos.filter(v => v.estado !== "pagado");
  const stats = {
    vencidos: pendientes.filter(v => getDiasHastaVencimiento(v.fecha_vencimiento) < 0).length,
    urgentes: pendientes.filter(v => { const d = getDiasHastaVencimiento(v.fecha_vencimiento); return d >= 0 && d <= 7; }).length,
    proximos: pendientes.filter(v => { const d = getDiasHastaVencimiento(v.fecha_vencimiento); return d > 7 && d <= 30; }).length,
    totalPendiente: pendientes.reduce((a, v) => a + (v.importe || 0), 0),
  };

  const colorMap = { green: { bg: 'var(--color-positive-light)', text: 'var(--color-positive-text)', label: 'Al día' }, yellow: { bg: 'var(--color-warning-light)', text: 'var(--color-warning-text)', label: 'Próximo' }, red: { bg: 'var(--color-negative-light)', text: 'var(--color-negative-text)', label: 'Urgente/Vencido' } };

  return (
    <AppLayout>
      <div style={{ background: 'var(--color-card)', borderBottom: '0.5px solid var(--color-border)', padding: '0 28px', height: '56px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div style={{ fontSize: '16px', fontWeight: '600' }}>Vencimientos</div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13px', cursor: 'pointer' }}>
            <input type="checkbox" checked={incluirPagados} onChange={(e) => setIncluirPagados(e.target.checked)} />
            Incluir pagados
          </label>
          <div style={{ display: 'flex', border: '0.5px solid var(--c-line)', borderRadius: '8px', overflow: 'hidden' }}>
            <button
              onClick={() => setVista('lista')}
              style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 12px', fontSize: '12px', border: 'none', cursor: 'pointer', background: vista === 'lista' ? 'var(--color-primary)' : 'var(--color-card)', color: vista === 'lista' ? 'white' : 'var(--color-text-secondary)', fontWeight: '600', fontFamily: 'inherit' }}
            ><List size={13} /> Lista</button>
            <button
              onClick={() => setVista('calendario')}
              style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '6px 12px', fontSize: '12px', border: 'none', cursor: 'pointer', background: vista === 'calendario' ? 'var(--color-primary)' : 'var(--color-card)', color: vista === 'calendario' ? 'white' : 'var(--color-text-secondary)', fontWeight: '600', fontFamily: 'inherit' }}
            ><Calendar size={13} /> Calendario</button>
          </div>
          {isAdmin && (
            <button onClick={() => { setForm({...emptyForm}); setEditId(null); setShowForm(true); }} style={primaryBtn}>
              <Plus size={15} /> Nuevo vencimiento
            </button>
          )}
        </div>
      </div>

      <div style={{ padding: '24px 28px', flex: 1 }}>
        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
          {[
            { label: 'Vencidos', val: stats.vencidos, color: 'var(--color-negative-text)', bg: 'var(--color-negative-light)' },
            { label: 'Próximos 7 días', val: stats.urgentes, color: 'var(--color-warning-text)', bg: 'var(--color-warning-light)' },
            { label: 'Próximos 30 días', val: stats.proximos, color: 'var(--color-primary-text)', bg: 'var(--color-primary-light)' },
            { label: 'Total a pagar', val: formatCurrency(stats.totalPendiente), color: 'var(--color-positive-text)', bg: 'var(--color-positive-light)', isCurrency: true },
          ].map(s => (
            <div key={s.label} style={{ background: 'var(--color-card)', borderRadius: '12px', padding: '16px 20px', border: '0.5px solid var(--color-border)' }}>
              <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginBottom: '6px' }}>{s.label}</div>
              <div style={{ fontSize: '24px', fontWeight: '700', color: s.color }}>{s.isCurrency ? s.val : s.val}</div>
            </div>
          ))}
        </div>

        {vista === 'lista' ? (
          /* Tabla */
          <div style={{ background: 'var(--color-card)', borderRadius: '12px', border: '0.5px solid var(--color-border)', overflow: 'hidden' }}>
            {loading ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>Cargando...</div>
            ) : (
              <TablaFiltrable<any>
                filas={vencimientos} rowKey={v => `${v.tipo}-${v.id}`} vacio="Sin vencimientos"
                columnas={[
                  { key: 'alerta', titulo: 'Alerta', filtrable: false, render: v => {
                    const col = v.estado === 'pagado' ? 'green' : getColorVencimiento(getDiasHastaVencimiento(v.fecha_vencimiento));
                    return <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: colorMap[col].text }} />;
                  } },
                  { key: 'descripcion', titulo: 'Descripción', valor: v => v.tipo === 'factura_recibida' ? `${v.descripcion} · ${v.tipo_comprobante}-${v.numero}` : v.descripcion, cellStyle: { fontWeight: '500' }, render: v => {
                    const texto = v.tipo === 'factura_recibida' ? `${v.descripcion} · ${v.tipo_comprobante}-${v.numero}` : v.descripcion;
                    return v.concepto === 'Proveedor' && v.proveedor_id
                      ? <a href={`/cuentas-corrientes?proveedor=${v.proveedor_id}`} onClick={e => { e.preventDefault(); irACuentaCorriente(router, v); }} title="Ver la cuenta corriente del proveedor" style={{ color: 'var(--color-primary-text)', textDecoration: 'underline', cursor: 'pointer' }}>{texto}</a>
                      : texto;
                  } },
                  { key: 'concepto', titulo: 'Concepto', valor: v => v.concepto || 'Otro', render: v => <span className={`badge ${CONCEPTO_BADGE[v.concepto] || 'badge-gray'}`}>{v.concepto || 'Otro'}</span> },
                  { key: 'tipo', titulo: 'Tipo', valor: v => v.tipo === 'fiscal' ? 'Fiscal' : 'Factura', render: v => <span className={`badge ${v.tipo === 'fiscal' ? 'badge-blue' : 'badge-gray'}`}>{v.tipo === 'fiscal' ? 'Fiscal' : 'Factura'}</span> },
                  { key: 'fecha', titulo: 'Fecha', tipo: 'fecha', valor: v => v.fecha_vencimiento, cellStyle: { fontSize: '13px' }, render: v => formatDate(v.fecha_vencimiento) },
                  { key: 'dias', titulo: 'Días', valor: v => { const d = getDiasHastaVencimiento(v.fecha_vencimiento); return v.estado === 'pagado' ? 'Pagado' : d < 0 ? 'Vencido' : d <= 7 ? 'Próximos 7 días' : d <= 30 ? 'Próximos 30 días' : 'Más adelante'; }, render: v => {
                    const dias = getDiasHastaVencimiento(v.fecha_vencimiento);
                    const c = colorMap[v.estado === 'pagado' ? 'green' : getColorVencimiento(dias)];
                    return <span style={{ background: c.bg, color: c.text, padding: '2px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: '600' }}>{v.estado === 'pagado' ? 'Pagado' : dias < 0 ? `Venció hace ${Math.abs(dias)}d` : `${dias}d`}</span>;
                  } },
                  { key: 'estado', titulo: 'Estado', valor: v => v.estado === 'pagado' ? 'Pagado' : 'Pendiente', render: v => <span className={`badge ${v.estado === 'pagado' ? 'badge-green' : 'badge-yellow'}`}>{v.estado === 'pagado' ? 'Pagado' : 'Pendiente'}</span> },
                  { key: 'importe', titulo: 'Importe', tipo: 'numero', align: 'right', valor: v => Number(v.importe || 0), cellStyle: { fontWeight: '700' }, render: v => (
                    <span style={{ color: v.estado === 'pagado' ? 'var(--c-text-muted)' : 'var(--color-negative-text)' }}>{v.importe > 0 ? formatCurrency(v.importe) : '—'}</span>
                  ) },
                  { key: 'acc', titulo: '', filtrable: false, render: v => (
                    isAdmin && v.tipo === 'fiscal' && v.estado !== 'pagado' ? (
                      <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end' }}>
                              <button onClick={() => marcarPagado(v.id, v)} style={{ ...iconBtn, background: 'var(--color-positive-light)', color: 'var(--color-positive-text)' }} title="Marcar como pagado"><Check size={13} /></button>
                              <button onClick={() => { setForm({ descripcion: v.descripcion, fecha_vencimiento: v.fecha_vencimiento, importe: String(v.importe), estado: v.estado, concepto: v.concepto || 'Otro', proveedor_id: v.proveedor_id ? String(v.proveedor_id) : '' }); setEditId(v.id); setShowForm(true); }} style={iconBtn}><Edit2 size={13} /></button>
                              <button onClick={async () => { if (confirm('¿Eliminar?')) { await fetch(`/api/vencimientos/${v.id}`, {method:'DELETE'}); fetchData(); } }} style={{ ...iconBtn, color: 'var(--color-negative-text)' }}><Trash2 size={13} /></button>
                      </div>
                    ) : null
                  ) },
                ]}
                pie={(f, n) => (
                  <tr style={{ fontWeight: 700, background: 'var(--c-surface)' }}>
                    <td colSpan={7} style={{ textAlign: 'right' }}>Total pendiente de los {f.length} que se ven</td>
                    <td style={{ textAlign: 'right' }}>{formatCurrency(f.filter(v => v.estado !== 'pagado').reduce((a, v) => a + Number(v.importe || 0), 0))}</td>
                    <td colSpan={n - 8}></td>
                  </tr>
                )}
              />
            )}
          </div>
        ) : (
          /* Calendario */
          <CalendarioVencimientos
            vencimientos={vencimientos}
            calMes={calMes}
            setCalMes={setCalMes}
            calDiaSeleccionado={calDiaSeleccionado}
            setCalDiaSeleccionado={setCalDiaSeleccionado}
            colorMap={colorMap}
            formatCurrency={formatCurrency}
            formatDate={formatDate}
            getDiasHastaVencimiento={getDiasHastaVencimiento}
            getColorVencimiento={getColorVencimiento}
            irAProveedor={(v: any) => irACuentaCorriente(router, v)}
          />
        )}
      </div>

      {showForm && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div onClick={() => setShowForm(false)} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)' }} />
          <div style={{ position: 'relative', background: 'var(--color-card)', borderRadius: '12px', padding: '28px', width: '440px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ fontSize: '16px', fontWeight: '700' }}>{editId ? 'Editar vencimiento' : 'Nuevo vencimiento'}</div>
              <button onClick={() => setShowForm(false)} style={iconBtn}><X size={18} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={labelStyle}>Descripción *</label>
                <input value={form.descripcion} onChange={(e) => setForm(f => ({ ...f, descripcion: e.target.value }))} placeholder="Ej: IVA Período Mayo 2026" />
              </div>
              <div>
                <label style={labelStyle}>Concepto *</label>
                <select value={form.concepto} onChange={(e) => setForm(f => ({ ...f, concepto: e.target.value, proveedor_id: e.target.value === 'Proveedor' ? f.proveedor_id : '' }))}>
                  {CONCEPTOS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              {form.concepto === 'Proveedor' && (
                <div>
                  <label style={labelStyle}>Proveedor</label>
                  <select value={form.proveedor_id} onChange={(e) => setForm(f => ({ ...f, proveedor_id: e.target.value }))}>
                    <option value="">— elegir proveedor —</option>
                    {proveedores.map((p: any) => <option key={p.id} value={p.id}>{p.razon_social}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label style={labelStyle}>Fecha de vencimiento *</label>
                <input type="date" value={form.fecha_vencimiento} onChange={(e) => setForm(f => ({ ...f, fecha_vencimiento: e.target.value }))} />
              </div>
              <div>
                <label style={labelStyle}>Importe estimado</label>
                <input type="number" value={form.importe} onChange={(e) => setForm(f => ({ ...f, importe: e.target.value }))} placeholder="0.00" />
              </div>
              <div>
                <label style={labelStyle}>Estado</label>
                <select value={form.estado} onChange={(e) => setForm(f => ({ ...f, estado: e.target.value }))}>
                  <option value="pendiente">Pendiente</option>
                  <option value="pagado">Pagado</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '20px', justifyContent: 'flex-end' }}>
              <button onClick={() => setShowForm(false)} style={cancelBtn}>Cancelar</button>
              <button onClick={handleSave} disabled={saving} style={primaryBtn}>{saving ? 'Guardando...' : 'Guardar'}</button>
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

const MESES_ES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const DIAS_SEMANA = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];

function CalendarioVencimientos({ vencimientos, calMes, setCalMes, calDiaSeleccionado, setCalDiaSeleccionado, colorMap, formatCurrency, formatDate, getDiasHastaVencimiento, getColorVencimiento, irAProveedor }: any) {
  const { year, month } = calMes;

  const primerDia = new Date(year, month, 1).getDay();
  const diasEnMes = new Date(year, month + 1, 0).getDate();

  // Mapa día ISO → vencimientos
  const porDia: Record<string, any[]> = {};
  for (const v of vencimientos) {
    const fecha = v.fecha_vencimiento?.slice(0, 10);
    if (!fecha) continue;
    if (!porDia[fecha]) porDia[fecha] = [];
    porDia[fecha].push(v);
  }

  const prevMes = () => setCalMes((m: any) => m.month === 0 ? { year: m.year - 1, month: 11 } : { year: m.year, month: m.month - 1 });
  const nextMes = () => setCalMes((m: any) => m.month === 11 ? { year: m.year + 1, month: 0 } : { year: m.year, month: m.month + 1 });

  const hoyStr = new Date().toISOString().slice(0, 10);
  const selItems = calDiaSeleccionado ? (porDia[calDiaSeleccionado] || []) : [];

  const celdas: (number | null)[] = [...Array(primerDia).fill(null), ...Array.from({ length: diasEnMes }, (_, i) => i + 1)];
  while (celdas.length % 7 !== 0) celdas.push(null);

  return (
    <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start' }}>
      <div style={{ flex: 1, background: 'var(--color-card)', borderRadius: '12px', border: '0.5px solid var(--color-border)', padding: '20px' }}>
        {/* Nav mes */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <button onClick={prevMes} style={{ ...iconBtn }}><ChevronLeft size={16} /></button>
          <span style={{ fontSize: '15px', fontWeight: '700', color: 'var(--color-text)' }}>{MESES_ES[month]} {year}</span>
          <button onClick={nextMes} style={{ ...iconBtn }}><ChevronRight size={16} /></button>
        </div>
        {/* Días semana */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', marginBottom: '4px' }}>
          {DIAS_SEMANA.map(d => (
            <div key={d} style={{ textAlign: 'center', fontSize: '11px', fontWeight: '600', color: 'var(--c-text-muted)', padding: '4px 0' }}>{d}</div>
          ))}
        </div>
        {/* Grid días */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px' }}>
          {celdas.map((dia, i) => {
            if (!dia) return <div key={i} />;
            const isoDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
            const items = porDia[isoDate] || [];
            const esHoy = isoDate === hoyStr;
            const esSel = isoDate === calDiaSeleccionado;
            const colores = items.map(v => {
              const dias = getDiasHastaVencimiento(v.fecha_vencimiento);
              return v.estado === 'pagado' ? 'var(--chart-positive)' : getColorVencimiento(dias) === 'red' ? 'var(--chart-negative)' : getColorVencimiento(dias) === 'yellow' ? 'var(--chart-warning)' : 'var(--chart-positive)';
            });
            return (
              <div
                key={i}
                onClick={() => items.length > 0 ? setCalDiaSeleccionado(esSel ? null : isoDate) : null}
                style={{
                  borderRadius: '8px',
                  padding: '6px 4px',
                  minHeight: '48px',
                  background: esSel ? 'var(--color-primary-light)' : esHoy ? 'var(--tint-blue)' : 'transparent',
                  border: esHoy ? '1.5px solid var(--color-primary)' : esSel ? '1.5px solid var(--color-primary)' : '0.5px solid transparent',
                  cursor: items.length > 0 ? 'pointer' : 'default',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                <span style={{ fontSize: '12px', fontWeight: esHoy ? '700' : '400', color: esHoy ? 'var(--color-primary-text)' : 'var(--c-text-2)' }}>{dia}</span>
                {items.length > 0 && (
                  <div style={{ display: 'flex', gap: '2px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    {colores.slice(0, 3).map((c, ci) => (
                      <div key={ci} style={{ width: '6px', height: '6px', borderRadius: '50%', background: c }} />
                    ))}
                    {items.length > 3 && <span style={{ fontSize: '9px', color: 'var(--color-text-secondary)' }}>+{items.length - 3}</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Panel lateral - día seleccionado */}
      {calDiaSeleccionado && selItems.length > 0 && (
        <div style={{ width: '300px', background: 'var(--color-card)', borderRadius: '12px', border: '0.5px solid var(--color-border)', padding: '16px' }}>
          <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--color-text)', marginBottom: '12px' }}>
            {formatDate(calDiaSeleccionado)} · {selItems.length} vencimiento{selItems.length !== 1 ? 's' : ''}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {selItems.map((v: any, i: number) => {
              const dias = getDiasHastaVencimiento(v.fecha_vencimiento);
              const col = v.estado === 'pagado' ? 'green' : getColorVencimiento(dias);
              const c = colorMap[col];
              return (
                <div key={i} onClick={() => irAProveedor(v)} title={v.concepto === 'Proveedor' && v.proveedor_id ? 'Ver la cuenta corriente del proveedor' : undefined}
                  style={{ padding: '10px 12px', borderRadius: '8px', border: `0.5px solid ${c.text}30`, background: c.bg, cursor: v.concepto === 'Proveedor' && v.proveedor_id ? 'pointer' : 'default' }}>
                  <div style={{ fontSize: '12px', fontWeight: '600', color: v.concepto === 'Proveedor' && v.proveedor_id ? 'var(--color-primary-text)' : 'var(--color-text)', textDecoration: v.concepto === 'Proveedor' && v.proveedor_id ? 'underline' : 'none', marginBottom: '3px' }}>
                    {v.tipo === 'factura_recibida' ? `${v.descripcion} · ${v.tipo_comprobante}-${v.numero}` : v.descripcion}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', background: c.text + '20', color: c.text, padding: '2px 6px', borderRadius: '8px', fontWeight: '600' }}>
                      {v.concepto || (v.tipo === 'fiscal' ? 'Fiscal' : 'Factura')}
                    </span>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: c.text }}>
                      {v.importe > 0 ? formatCurrency(v.importe) : '—'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
