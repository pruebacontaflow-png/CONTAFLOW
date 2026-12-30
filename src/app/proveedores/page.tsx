"use client";

import { SelectCentroCosto } from "@/components/SelectCentroCosto";
import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "next-auth/react";
import {
  Plus, Search, Edit2, Trash2, ChevronRight, X,
  CheckCircle, AlertCircle, XCircle, Building2, Paperclip, ExternalLink,
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { DocumentosAdjuntos } from "@/components/DocumentosAdjuntos";
import { bancoPorCbu } from "@/lib/bancos-bcra";
import { LegajoProveedor } from "@/components/LegajoProveedor";

const CONDICIONES_IVA = [
  'Responsable Inscripto',
  'Monotributista',
  'Exento',
  'No Responsable',
  'Consumidor Final',
];

const CATEGORIAS = [
  'Tecnología', 'Insumos', 'Logística', 'Consultoría',
  'Seguros', 'Servicios', 'Marketing', 'Otros',
];

function getEstado(facturas_pendientes: number, total_facturas: number) {
  if (total_facturas === 0) return { label: 'Sin facturas', color: 'gray' };
  if (facturas_pendientes === 0) return { label: 'Al día', color: 'green' };
  if (facturas_pendientes > 0) return { label: 'Factura pendiente', color: 'yellow' };
  return { label: 'Sin autorización', color: 'red' };
}

const emptyForm = {
  razon_social: '', cuit: '', categoria: '',
  email: '', telefono: '', condicion_iva: 'Responsable Inscripto',
  cuenta_contable_id: '' as string | number,
  condicion_ganancias: '', exento_ganancias: false, exento_iibb: false, centro_costo_defecto: '',
  exclusion_ganancias_cert: '', exclusion_ganancias_pct: '' as string | number,
  exclusion_ganancias_desde: '', exclusion_ganancias_hasta: '',
  banco: '', cbu: '', alias_cbu: '', direccion: '', nro_iibb: '', jurisdiccion_iibb: '',
};

export default function ProveedoresPage() {
  const { data: session } = useSession();
  const isAdmin = (session?.user as any)?.role === 'admin';

  const [proveedores, setProveedores] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [sinCuenta, setSinCuenta] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number|null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [selectedProveedor, setSelectedProveedor] = useState<any>(null);
  const [detailFacturas, setDetailFacturas] = useState<any[]>([]);
  const [cuentasGasto, setCuentasGasto] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/plan-cuentas?tipo=gasto').then(r => r.json()).then(d => setCuentasGasto(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  const fetchProveedores = async () => {
    setLoading(true);
    const params = new URLSearchParams({ search });
    if (sinCuenta) params.set('sin_cuenta', '1');
    const res = await fetch(`/api/proveedores?${params}`);
    const data = await res.json();
    setProveedores(data);
    setLoading(false);
  };

  useEffect(() => { fetchProveedores(); }, [search, sinCuenta]);

  const [solapa, setSolapa] = useState<'datos' | 'legajo'>('datos');
  const [arca, setArca] = useState<{ texto: string; url?: string } | null>(null);

  const consultarArca = async () => {
    const r = await fetch(`/api/arca/padron?cuit=${encodeURIComponent(form.cuit)}`);
    const d = await r.json().catch(() => ({}));
    setArca({ texto: d.error || 'Sin respuesta', url: d.constancia });
  };

  const openCreate = () => {
    setArca(null);
    setForm(emptyForm);
    setEditId(null);
    setError('');
    setShowForm(true);
  };

  const openEdit = (p: any) => {
    setArca(null);
    setForm({
      banco: p.banco || '', cbu: p.cbu || '', alias_cbu: p.alias_cbu || '', direccion: p.direccion || '',
      nro_iibb: p.nro_iibb || '', jurisdiccion_iibb: p.jurisdiccion_iibb || '',
      razon_social: p.razon_social, cuit: p.cuit, categoria: p.categoria,
      email: p.email, telefono: p.telefono, condicion_iva: p.condicion_iva,
      cuenta_contable_id: p.cuenta_contable_id || '',
      condicion_ganancias: p.condicion_ganancias || '', exento_ganancias: !!p.exento_ganancias, exento_iibb: !!p.exento_iibb, centro_costo_defecto: p.centro_costo_defecto || '',
      exclusion_ganancias_cert: p.exclusion_ganancias_cert || '', exclusion_ganancias_pct: p.exclusion_ganancias_pct || '',
      exclusion_ganancias_desde: p.exclusion_ganancias_desde || '', exclusion_ganancias_hasta: p.exclusion_ganancias_hasta || '',
    });
    setEditId(p.id);
    setError('');
    setShowForm(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const url = editId ? `/api/proveedores/${editId}` : '/api/proveedores';
      const method = editId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const e = await res.json();
        setError(e.error || 'Error al guardar');
      } else {
        setShowForm(false);
        fetchProveedores();
      }
    } catch (e) {
      setError('Error de conexión');
    }
    setSaving(false);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Dar de baja este proveedor?')) return;
    await fetch(`/api/proveedores/${id}`, { method: 'DELETE' });
    fetchProveedores();
  };

  const openDetail = async (p: any) => {
    setSolapa('datos');
    setSelectedProveedor(p);
    const res = await fetch(`/api/proveedores/${p.id}`);
    const data = await res.json();
    setDetailFacturas(data.facturas || []);
  };

  return (
    <AppLayout>
      {/* Header */}
      <div style={{
        background: 'var(--color-card)', borderBottom: '0.5px solid var(--color-border)',
        padding: '0 28px', height: '56px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0,
      }}>
        <div style={{ fontSize: '16px', fontWeight: '600', color: 'var(--color-text)' }}>Proveedores</div>
        {isAdmin && (
          <button onClick={openCreate} style={{
            display: 'flex', alignItems: 'center', gap: '7px',
            background: 'var(--color-primary)', color: 'white', border: 'none',
            borderRadius: '8px', padding: '8px 16px', fontSize: '13px',
            fontWeight: '600', cursor: 'pointer', fontFamily: 'inherit',
          }}>
            <Plus size={15} /> Nuevo proveedor
          </button>
        )}
      </div>

      <div style={{ padding: '24px 28px', flex: 1 }}>
        {/* Búsqueda + filtros */}
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', maxWidth: '400px', flex: 1 }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--c-text-muted)' }} />
            <input
              type="text" placeholder="Buscar por razón social, CUIT, código..."
              value={search} onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: '36px', fontSize: '13px', width: '100%' }}
            />
          </div>
          <button
            onClick={() => setSinCuenta(v => !v)}
            style={{
              padding: '7px 14px', borderRadius: '7px', fontSize: '13px', fontWeight: 600, cursor: 'pointer',
              background: sinCuenta ? 'var(--color-warning-light)' : 'var(--color-card)',
              color: sinCuenta ? 'var(--color-warning-text)' : 'var(--c-text-2)',
              border: sinCuenta ? '1.5px solid var(--color-warning)' : '0.5px solid var(--c-line-2)',
            }}
          >
            {sinCuenta ? '⚠️ Sin cuenta contable' : 'Sin cuenta contable'}
            {sinCuenta && ` (${proveedores.length})`}
          </button>
        </div>

        {/* Tabla */}
        <div style={{
          background: 'var(--color-card)', borderRadius: '12px',
          border: '0.5px solid var(--color-border)', overflow: 'hidden',
        }}>
          {loading ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>Cargando...</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nº</th>
                  <th>Razón Social</th>
                  <th>CUIT</th>
                  <th>Servicio</th>
                  <th>CBU</th>
                  <th>Estado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {proveedores.length === 0 ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: 'var(--c-text-muted)' }}>
                    No hay proveedores{search ? ' para esa búsqueda' : ''}.{isAdmin && ' Agregá el primero →'}
                  </td></tr>
                ) : proveedores.map((p) => {
                  const estado = getEstado(p.facturas_pendientes, p.total_facturas);
                  return (
                    <tr key={p.id}>
                      <td style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                        {p.codigo_proveedor || <span style={{ color: 'var(--c-text-muted)' }}>—</span>}
                      </td>
                      <td>
                        <button onClick={() => openDetail(p)} style={{
                          background: 'none', border: 'none', cursor: 'pointer',
                          color: 'var(--color-primary-text)', fontWeight: '600', fontSize: '13px',
                          fontFamily: 'inherit', padding: 0, textAlign: 'left',
                        }}>
                          {p.razon_social}
                        </button>
                        {p.email && <div style={{ fontSize: '11px', color: 'var(--c-text-muted)' }}>{p.email}</div>}
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{p.cuit}</td>
                      <td style={{ fontSize: '12px', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.servicio || p.categoria || <span style={{ color: 'var(--c-text-muted)' }}>—</span>}
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--color-text-secondary)', maxWidth: '130px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.cbu || <span style={{ color: 'var(--c-text-muted)' }}>—</span>}
                      </td>
                      <td>
                        <span className={`badge badge-${estado.color}`}>{estado.label}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end', alignItems: 'center' }}>
                          {(p.drive_carpeta_anio || p.drive_carpeta) && (
                            <a href={p.drive_carpeta_anio || p.drive_carpeta} target="_blank" rel="noopener noreferrer"
                              title="Abrir carpeta Drive 2026" onClick={e => e.stopPropagation()}
                              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center',
                                width: '26px', height: '26px', borderRadius: '6px',
                                border: '0.5px solid var(--c-line)', textDecoration: 'none', color: 'var(--color-primary-text)' }}>
                              <ExternalLink size={12} />
                            </a>
                          )}
                          <button onClick={() => openDetail(p)} style={iconBtn}>
                            <ChevronRight size={14} />
                          </button>
                          {isAdmin && (
                            <>
                              <button onClick={() => openEdit(p)} style={iconBtn}><Edit2 size={14} /></button>
                              <button onClick={() => handleDelete(p.id)} style={{ ...iconBtn, color: 'var(--color-negative-text)' }}>
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modal form */}
      {showForm && (
        <Modal title={editId ? 'Editar proveedor' : 'Nuevo proveedor'} onClose={() => setShowForm(false)}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <FormField label="Razón Social *" colSpan>
              <input value={form.razon_social} onChange={(e) => setForm(f => ({ ...f, razon_social: e.target.value }))} placeholder="Ej: Servicios SA" />
            </FormField>
            <FormField label="CUIT *">
              <input value={form.cuit} onChange={(e) => setForm(f => ({ ...f, cuit: e.target.value }))} placeholder="20-12345678-9" />
              <button type="button" onClick={consultarArca} disabled={!form.cuit} style={{ marginTop: '6px', background: 'var(--color-primary-light)', color: 'var(--color-primary-text)', border: 'none', borderRadius: '6px', padding: '5px 10px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>Consultar ARCA</button>
            </FormField>
            <FormField label="Categoría">
              <select value={form.categoria} onChange={(e) => setForm(f => ({ ...f, categoria: e.target.value }))}>
                <option value="">— Seleccionar —</option>
                {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </FormField>
            <FormField label="Condición IVA">
              <select value={form.condicion_iva} onChange={(e) => setForm(f => ({ ...f, condicion_iva: e.target.value }))}>
                {CONDICIONES_IVA.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </FormField>
            <FormField label="Email">
              <input type="email" value={form.email} onChange={(e) => setForm(f => ({ ...f, email: e.target.value }))} placeholder="facturacion@empresa.com" />
            </FormField>
            <FormField label="Teléfono">
              <input value={form.telefono} onChange={(e) => setForm(f => ({ ...f, telefono: e.target.value }))} placeholder="011-4xxx-xxxx" />
            </FormField>
            <FormField label="Cuenta contable (gastos)" colSpan>
              <select value={form.cuenta_contable_id} onChange={(e) => setForm(f => ({ ...f, cuenta_contable_id: e.target.value }))}>
                <option value="">— Sin asignar (facturas quedan pendientes) —</option>
                {cuentasGasto.map((c: any) => (
                  <option key={c.id} value={c.id}>{c.codigo} — {c.nombre}</option>
                ))}
              </select>
            </FormField>
            {arca && (
              <div style={{ gridColumn: 'span 2', background: 'var(--color-warning-light)', color: 'var(--color-warning-text)', borderRadius: '8px', padding: '10px 12px', fontSize: '12px' }}>
                {arca.texto} {arca.url && <a href={arca.url} target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary-text)', fontWeight: 600 }}>Abrir constancia de ARCA</a>}
              </div>
            )}
            <FormField label="Centro de costo por defecto (se completa solo en sus facturas)" colSpan>
              <SelectCentroCosto modo="dato" value={form.centro_costo_defecto} onChange={(v) => setForm(f => ({ ...f, centro_costo_defecto: v }))} />
            </FormField>
            <FormField label="Banco"><input value={form.banco} onChange={(e) => setForm(f => ({ ...f, banco: e.target.value }))} /></FormField>
            <FormField label="Alias"><input value={form.alias_cbu} onChange={(e) => setForm(f => ({ ...f, alias_cbu: e.target.value }))} /></FormField>
            <FormField label="CBU (22 dígitos)" colSpan><input value={form.cbu} inputMode="numeric" onChange={(e) => setForm(f => { const cbu = e.target.value.replace(/\s/g, ''); const auto = bancoPorCbu(cbu); return { ...f, cbu, banco: auto && (!f.banco || f.banco === bancoPorCbu(f.cbu)) ? auto : f.banco }; })} /></FormField>
            <FormField label="Domicilio" colSpan><input value={form.direccion} onChange={(e) => setForm(f => ({ ...f, direccion: e.target.value }))} /></FormField>
            <FormField label="Nº de Ingresos Brutos"><input value={form.nro_iibb} onChange={(e) => setForm(f => ({ ...f, nro_iibb: e.target.value }))} /></FormField>
            <FormField label="Jurisdicción IIBB"><input value={form.jurisdiccion_iibb} onChange={(e) => setForm(f => ({ ...f, jurisdiccion_iibb: e.target.value }))} /></FormField>
            {(<>
              <FormField label="Condición frente a Ganancias" colSpan>
                <input value={form.condicion_ganancias} onChange={(e) => setForm(f => ({ ...f, condicion_ganancias: e.target.value }))} placeholder="Ej: Inscripto - Locaciones de obra y/o servicios (reg. 094)" />
              </FormField>
              <FormField label="Exento de Ganancias (no se retiene)">
                <input type="checkbox" checked={form.exento_ganancias} onChange={(e) => setForm(f => ({ ...f, exento_ganancias: e.target.checked }))} style={{ width: 'auto' }} />
              </FormField>
              <FormField label="Exento de Ingresos Brutos (no se retiene)">
                <input type="checkbox" checked={form.exento_iibb} onChange={(e) => setForm(f => ({ ...f, exento_iibb: e.target.checked }))} style={{ width: 'auto' }} />
              </FormField>
              <FormField label="Certificado de exclusión de Ganancias N°">
                <input value={form.exclusion_ganancias_cert} onChange={(e) => setForm(f => ({ ...f, exclusion_ganancias_cert: e.target.value }))} placeholder="Nº de certificado" />
              </FormField>
              <FormField label="% de exclusión">
                <input type="number" min={0} max={100} value={form.exclusion_ganancias_pct} onChange={(e) => setForm(f => ({ ...f, exclusion_ganancias_pct: e.target.value }))} placeholder="100 = no se retiene" />
              </FormField>
              <FormField label="Vigente desde">
                <input type="date" value={form.exclusion_ganancias_desde} onChange={(e) => setForm(f => ({ ...f, exclusion_ganancias_desde: e.target.value }))} />
              </FormField>
              <FormField label="Vigente hasta">
                <input type="date" value={form.exclusion_ganancias_hasta} onChange={(e) => setForm(f => ({ ...f, exclusion_ganancias_hasta: e.target.value }))} />
              </FormField>
            </>)}
          </div>
          {error && <div style={{ color: 'var(--color-negative-text)', fontSize: '13px', marginTop: '12px' }}>{error}</div>}
          <div style={{ display: 'flex', gap: '10px', marginTop: '20px', justifyContent: 'flex-end' }}>
            <button onClick={() => setShowForm(false)} style={cancelBtn}>Cancelar</button>
            <button onClick={handleSave} disabled={saving} style={primaryBtn}>
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </Modal>
      )}

      {/* Drawer detalle */}
      {selectedProveedor && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 200,
          display: 'flex', justifyContent: 'flex-end',
        }}>
          <div onClick={() => setSelectedProveedor(null)} style={{
            position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.3)',
          }} />
          <div style={{
            position: 'relative', width: '560px', height: '100vh',
            background: 'var(--color-card)', boxShadow: '-4px 0 24px rgba(0,0,0,0.1)',
            display: 'flex', flexDirection: 'column',
          }}>
            <div style={{
              padding: '20px 24px', borderBottom: '0.5px solid var(--color-border)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <div>
                <div style={{ fontSize: '16px', fontWeight: '700', color: 'var(--color-text)' }}>
                  {selectedProveedor.razon_social}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                  {selectedProveedor.cuit} · {selectedProveedor.condicion_iva}
                </div>
              </div>
              <button onClick={() => setSelectedProveedor(null)} style={iconBtn}><X size={18} /></button>
            </div>
            <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
              <div style={{ display: 'flex', borderBottom: '0.5px solid var(--c-line)', marginBottom: '18px' }}>
                {([['datos', 'Datos'], ['legajo', 'Legajo']] as const).map(([k, l]) => (
                  <button key={k} onClick={() => setSolapa(k)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: '13px', padding: '8px 18px', fontWeight: solapa === k ? 700 : 500, color: solapa === k ? 'var(--color-text)' : 'var(--color-text-secondary)', borderBottom: solapa === k ? '2px solid var(--color-text)' : '2px solid transparent' }}>{l}</button>
                ))}
              </div>
              {solapa === 'legajo' && <LegajoProveedor proveedorId={Number(selectedProveedor.id)} admin={isAdmin} />}
              <div style={{ display: solapa === 'datos' ? 'block' : 'none' }}>
              {/* Datos del proveedor */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '24px' }}>
                {selectedProveedor.codigo_anterior && <InfoItem label="Código anterior" value={selectedProveedor.codigo_anterior} />}
                {selectedProveedor.codigo_proveedor && (
                  <InfoItem label="Nº de proveedor" value={selectedProveedor.codigo_proveedor} />
                )}
                <InfoItem label="Categoría ARCA" value={selectedProveedor.categoria_arca || selectedProveedor.condicion_iva || '—'} />
                {selectedProveedor.cuenta_contable_nombre && (
                  <InfoItem label="Cuenta contable" value={selectedProveedor.cuenta_contable_nombre} />
                )}
                {selectedProveedor.banco && (
                  <InfoItem label="Banco" value={selectedProveedor.banco} />
                )}
                {selectedProveedor.cbu && (
                  <InfoItem label="CBU / Alias" value={`${selectedProveedor.cbu}${selectedProveedor.alias_cbu ? ` / ${selectedProveedor.alias_cbu}` : ''}`} />
                )}
                {selectedProveedor.direccion && (
                  <InfoItem label="Dirección" value={selectedProveedor.direccion} />
                )}
                <InfoItem label="Teléfono" value={selectedProveedor.telefono || '—'} />
                <InfoItem label="Email" value={selectedProveedor.email || '—'} />
                {selectedProveedor.servicio && (
                  <InfoItem label="Servicio" value={selectedProveedor.servicio} />
                )}
                <InfoItem label="Deuda pendiente" value={formatCurrency(selectedProveedor.deuda_total)} />
                {selectedProveedor.centro_costo_defecto && (
                  <InfoItem label="Centro de costo" value={selectedProveedor.centro_costo_defecto} />
                )}
                {selectedProveedor.condicion_ganancias && (
                  <InfoItem label="Cond. Ganancias" value={selectedProveedor.condicion_ganancias} />
                )}
                {selectedProveedor.exclusion_ganancias_cert && (
                  <InfoItem
                    label="Cert. exclusión Gan."
                    value={`${selectedProveedor.exclusion_ganancias_cert} · ${selectedProveedor.exclusion_ganancias_pct ?? 0}% · vigente ${selectedProveedor.exclusion_ganancias_desde ? formatDate(selectedProveedor.exclusion_ganancias_desde) : ''} al ${selectedProveedor.exclusion_ganancias_hasta ? formatDate(selectedProveedor.exclusion_ganancias_hasta) : ''}`}
                  />
                )}
                {(selectedProveedor.drive_carpeta_anio || selectedProveedor.drive_carpeta) && (
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--c-text-muted)', fontWeight: '500', marginBottom: '3px', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Carpeta Drive 2026</div>
                    <a href={selectedProveedor.drive_carpeta_anio || selectedProveedor.drive_carpeta} target="_blank" rel="noopener noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: 'var(--color-primary-text)', textDecoration: 'none' }}>
                      <ExternalLink size={12} /> Abrir en Drive
                    </a>
                  </div>
                )}
              </div>

              {/* Facturas asociadas — tabla resumen */}
              <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text-2)', marginBottom: '10px' }}>
                Facturas asociadas ({detailFacturas.length})
              </div>
              {detailFacturas.length === 0 ? (
                <div style={{ color: 'var(--c-text-muted)', fontSize: '13px', marginBottom: '24px' }}>Sin facturas registradas</div>
              ) : (
                <table className="data-table" style={{ marginBottom: '24px' }}>
                  <thead>
                    <tr>
                      <th>Número</th>
                      <th>Fecha</th>
                      <th>Estado</th>
                      <th style={{ textAlign: 'right' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailFacturas.map((f: any) => (
                      <tr key={f.id}>
                        <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                          {f.tipo_comprobante}-{f.numero}
                        </td>
                        <td>{formatDate(f.fecha_emision)}</td>
                        <td>
                          <span className={`badge ${
                            f.estado === 'pagada' ? 'badge-green' :
                            f.estado === 'anulada_nc' ? 'badge-gray' :
                            f.estado === 'anulada' ? 'badge-gray' :
                            f.estado === 'rechazada' ? 'badge-red' :
                            f.estado === 'pendiente_pago' ? 'badge-yellow' : 'badge-gray'
                          }`}>
                            {f.estado === 'pendiente_pago' ? 'Pendiente' :
                             f.estado === 'pagada' ? 'Pagada' :
                             f.estado === 'anulada_nc' ? 'Anulada (NC)' :
                             f.estado === 'anulada' ? 'Anulada' :
                             f.estado === 'rechazada' ? 'Rechazada' : f.estado}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: '600' }}>
                          {formatCurrency(f.importe_total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {/* Documentos adjuntos */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <Paperclip size={15} color="var(--color-primary-text)" />
                <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text-2)' }}>
                  Documentos adjuntos
                </span>
                {detailFacturas.filter((f: any) => f.pdf_path).length > 0 && (
                  <span style={{ background: 'var(--color-primary-light)', color: 'var(--color-primary-text)', padding: '1px 7px', borderRadius: '10px', fontSize: '11px', fontWeight: '600' }}>
                    {detailFacturas.filter((f: any) => f.pdf_path).length} PDF{detailFacturas.filter((f: any) => f.pdf_path).length > 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <DocumentosAdjuntos
                facturas={detailFacturas}
                tipo="recibidas"
                onFacturaUpdated={(id, pdfPath) => {
                  setDetailFacturas(prev =>
                    prev.map((f: any) => f.id === id ? { ...f, pdf_path: pdfPath } : f)
                  );
                }}
              />

              {/* Portal de proveedores desactivado — Bloque B */}
              </div>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)' }} />
      <div style={{
        position: 'relative', background: 'var(--color-card)', borderRadius: '12px',
        padding: '28px', width: '560px', maxHeight: '90vh', overflowY: 'auto',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div style={{ fontSize: '16px', fontWeight: '700', color: 'var(--color-text)' }}>{title}</div>
          <button onClick={onClose} style={iconBtn}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function FormField({ label, children, colSpan }: { label: string; children: React.ReactNode; colSpan?: boolean }) {
  return (
    <div style={{ gridColumn: colSpan ? 'span 2' : undefined }}>
      <label style={{ display: 'block', fontSize: '12px', fontWeight: '500', color: 'var(--c-text-2)', marginBottom: '5px' }}>
        {label}
      </label>
      {children}
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: '11px', color: 'var(--c-text-muted)', marginBottom: '2px' }}>{label}</div>
      <div style={{ fontSize: '13px', fontWeight: '500', color: 'var(--c-text-2)' }}>{value}</div>
    </div>
  );
}

const iconBtn: React.CSSProperties = {
  background: 'var(--c-surface)', border: '0.5px solid var(--color-border)',
  borderRadius: '7px', width: '30px', height: '30px',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  cursor: 'pointer', color: 'var(--color-text-secondary)',
};

const primaryBtn: React.CSSProperties = {
  background: 'var(--color-primary)', color: 'white', border: 'none',
  borderRadius: '8px', padding: '9px 20px', fontSize: '14px',
  fontWeight: '600', cursor: 'pointer', fontFamily: 'inherit',
};

const cancelBtn: React.CSSProperties = {
  background: 'var(--color-card)', color: 'var(--c-text-2)',
  border: '0.5px solid var(--color-border-strong)',
  borderRadius: '8px', padding: '9px 20px', fontSize: '14px',
  fontWeight: '500', cursor: 'pointer', fontFamily: 'inherit',
};
