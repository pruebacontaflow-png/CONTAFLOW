"use client";

import { AvisoAutomatico } from "@/components/AvisoAutomatico";
import { useEffect, useState, useCallback } from "react";
import { AppLayout } from "@/components/AppLayout";
import {
  TrendingUp, Building2, ArrowUpCircle, ArrowDownCircle,
  Clock, ChevronDown, ChevronRight, ShoppingCart,
} from "lucide-react";
import { formatCurrency, formatDate, getDiasHastaVencimiento, getColorVencimiento } from "@/lib/utils";
import Link from "next/link";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, ReferenceLine,
} from "recharts";

const CURRENT_YEAR = new Date().getFullYear();
const CURRENT_MONTH = new Date().getMonth() + 1;

const MES_LABELS = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const MES_NUMS   = ['01','02','03','04','05','06','07','08','09','10','11','12'];

function mesToLabel(meses: string[]): string {
  if (meses.length === 12) return 'Año completo';
  if (meses.length === 1) return MES_LABELS[parseInt(meses[0]) - 1];
  const sorted = [...meses].sort();
  const first = MES_LABELS[parseInt(sorted[0]) - 1];
  const last  = MES_LABELS[parseInt(sorted[sorted.length - 1]) - 1];
  return meses.length === sorted.length && parseInt(sorted[sorted.length-1]) - parseInt(sorted[0]) === meses.length - 1
    ? `${first}–${last}` : `${meses.length} meses`;
}

export default function DashboardPage() {
  const [year, setYear] = useState(CURRENT_YEAR);
  const [meses, setMeses] = useState<string[]>([MES_NUMS[CURRENT_MONTH - 1]]);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [mesPickerOpen, setMesPickerOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const mesStr = meses.join(',');
      const res = await fetch(`/api/dashboard?year=${year}&meses=${mesStr}`);
      const json = await res.json();
      setData(json);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  }, [year, meses]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const toggleMes = (m: string) => {
    setMeses(prev => prev.includes(m) ? (prev.length > 1 ? prev.filter(x => x !== m) : prev) : [...prev, m]);
  };

  const setAtajo = (tipo: 'vigente' | 'anterior' | 'anio') => {
    if (tipo === 'vigente')  setMeses([MES_NUMS[CURRENT_MONTH - 1]]);
    else if (tipo === 'anterior') {
      const prev = CURRENT_MONTH === 1 ? 12 : CURRENT_MONTH - 1;
      setMeses([MES_NUMS[prev - 1]]);
    } else setMeses([...MES_NUMS]);
    setMesPickerOpen(false);
  };

  const toggleGroup = (id: string) => setOpenGroups(prev => ({ ...prev, [id]: !prev[id] }));

  const AÑOS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1];

  return (
    <AppLayout>
      {/* Topbar */}
      <div style={{
        background: 'var(--color-card)', borderBottom: '0.5px solid var(--color-border)',
        padding: '0 28px', height: '56px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0,
      }}>
        <div style={{ fontSize: '16px', fontWeight: '600', color: 'var(--color-text)' }}>Dashboard</div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          {/* Año */}
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            style={{ width: '80px', padding: '5px 8px', fontSize: '13px', borderRadius: '7px', border: '1px solid var(--c-line)' }}
          >
            {AÑOS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>

          {/* Selector de meses */}
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setMesPickerOpen(o => !o)}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '5px 12px', fontSize: '13px', borderRadius: '7px',
                border: '1px solid var(--c-line)', background: 'var(--color-card)', cursor: 'pointer',
                fontFamily: 'inherit', color: 'var(--c-text-2)',
              }}
            >
              {mesToLabel(meses)} <ChevronDown size={13} />
            </button>

            {mesPickerOpen && (
              <div style={{
                position: 'absolute', top: '110%', right: 0, zIndex: 200,
                background: 'var(--color-card)', border: '1px solid var(--c-line)', borderRadius: '10px',
                boxShadow: '0 8px 24px var(--color-border-strong)', padding: '12px 14px', minWidth: '240px',
              }}>
                {/* Atajos */}
                <div style={{ display: 'flex', gap: '6px', marginBottom: '10px' }}>
                  {[
                    { label: 'Mes vigente',  id: 'vigente'  },
                    { label: 'Mes anterior', id: 'anterior' },
                    { label: 'Año vigente',  id: 'anio'     },
                  ].map(a => (
                    <button key={a.id} onClick={() => setAtajo(a.id as any)} style={{
                      flex: 1, padding: '5px 4px', fontSize: '11px', fontWeight: '600',
                      borderRadius: '6px', border: '1px solid var(--color-primary)', color: 'var(--color-primary-text)',
                      background: 'var(--color-card)', cursor: 'pointer', fontFamily: 'inherit',
                    }}>{a.label}</button>
                  ))}
                </div>
                {/* Grid de meses */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '5px' }}>
                  {MES_NUMS.map((m, i) => {
                    const sel = meses.includes(m);
                    return (
                      <button key={m} onClick={() => toggleMes(m)} style={{
                        padding: '5px', fontSize: '12px', fontWeight: sel ? 700 : 400,
                        borderRadius: '6px', cursor: 'pointer', fontFamily: 'inherit',
                        border: sel ? '2px solid var(--color-primary)' : '1px solid var(--c-line)',
                        background: sel ? 'var(--color-primary-light)' : 'var(--color-card)', color: sel ? 'var(--color-primary-text)' : 'var(--c-text-2)',
                      }}>{MES_LABELS[i]}</button>
                    );
                  })}
                </div>
                <button onClick={() => setMesPickerOpen(false)} style={{
                  marginTop: '10px', width: '100%', padding: '6px', fontSize: '12px',
                  borderRadius: '6px', border: '1px solid var(--c-line)', background: 'var(--c-surface)',
                  cursor: 'pointer', fontFamily: 'inherit', color: 'var(--color-text-secondary)',
                }}>Cerrar</button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div style={{ padding: '24px 28px', flex: 1 }}>
        <AvisoAutomatico />
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px', color: 'var(--color-text-secondary)' }}>Cargando métricas...</div>
        ) : !data ? null : (
          <>
            {/* ── Tiles del período ── */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '14px', marginBottom: '24px' }}>
              <MetricCard
                label="Ventas del período"
                value={formatCurrency(data.ventas)}
                sub="Neto sin IVA · NCs restan"
                icon={<TrendingUp size={18} />}
                color="var(--color-positive-text)" bg="var(--color-positive-light)"
                href="/facturas-emitidas"
              />
              <MetricCard
                label="Ingresos por banco"
                value={formatCurrency(data.ingresoBanco)}
                sub="Créditos en extracto"
                icon={<ArrowUpCircle size={18} />}
                color="var(--color-primary-text)" bg="var(--color-primary-light)"
                href="/extractos"
              />
              <MetricCard
                label="Egresos por banco"
                value={formatCurrency(data.egresoBanco)}
                sub="Débitos en extracto"
                icon={<ArrowDownCircle size={18} />}
                color="var(--color-negative-text)" bg="var(--color-negative-light)"
                href="/extractos"
              />
              <MetricCard
                label="Cobros por vencer (7d)"
                value={`${data.cobrosPorVencer7d.count} facturas`}
                sub={formatCurrency(data.cobrosPorVencer7d.total)}
                icon={<Clock size={18} />}
                color="var(--color-warning-text)" bg="var(--color-warning-light)"
                href="/facturas-emitidas?vence=7d"
              />
              <MetricCard
                label="Saldo total bancario"
                value={formatCurrency(data.saldoTotal)}
                sub="Suma cuentas ARS"
                icon={<Building2 size={18} />}
                color="var(--color-primary-text)" bg="var(--color-primary-light)"
                href="/bancos"
              />
            </div>

            {/* ── Saldos por banco e Inversiones ── */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
              <Link href="/bancos" style={{ background: 'var(--color-card)', borderRadius: '12px', padding: '18px', border: '0.5px solid var(--color-border)', textDecoration: 'none', display: 'block', cursor: 'pointer', transition: 'box-shadow 0.15s' }}>
                <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--color-text-secondary)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Saldos por banco
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {data.saldosBancarios?.map((s: any, i: number) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '13px', color: 'var(--c-text-2)' }}>
                        {s.banco} <span style={{ color: 'var(--c-text-muted)', fontSize: '11px' }}>({s.tipo})</span>
                      </span>
                      <span style={{ fontSize: '13px', fontWeight: '600', color: s.saldo_actual >= 0 ? 'var(--color-positive-text)' : 'var(--color-negative-text)' }}>
                        {s.moneda === 'USD' ? `USD ${new Intl.NumberFormat('es-AR').format(s.saldo_actual)}` : formatCurrency(s.saldo_actual)}
                      </span>
                    </div>
                  ))}
                </div>
              </Link>
              <div style={{ background: 'var(--color-card)', borderRadius: '12px', padding: '18px', border: '0.5px solid var(--color-border)' }}>
                <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--color-text-secondary)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Inversiones activas
                </div>
                {!data.inversiones || data.inversiones.total === 0 ? (
                  <div style={{ color: 'var(--c-text-muted)', fontSize: '13px', fontStyle: 'italic' }}>Sin inversiones activas</div>
                ) : (
                  <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
                    {data.inversiones.ars > 0 && (
                      <div>
                        <div style={{ fontSize: '11px', color: 'var(--c-text-muted)' }}>Total ARS</div>
                        <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--color-primary-text)' }}>{formatCurrency(data.inversiones.ars)}</div>
                      </div>
                    )}
                    {data.inversiones.usd > 0 && (
                      <div>
                        <div style={{ fontSize: '11px', color: 'var(--c-text-muted)' }}>Total USD</div>
                        <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--color-positive-text)' }}>USD {data.inversiones.usd.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</div>
                      </div>
                    )}
                    <div>
                      <div style={{ fontSize: '11px', color: 'var(--c-text-muted)' }}>Instrumentos</div>
                      <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--c-text-2)' }}>{data.inversiones.count}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ── Gráficos de flujo ── */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
              <FlujoBancoChart data={data.flujoMensualBanco || []} year={year} excluidas={data.cuentasExcluidasBanco || []} />
              <FlujoContableChart data={data.flujoMensualContable || []} year={year} />
            </div>

            {/* ── Aging CxP / CxC ── */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
              <AgingCard titulo="Antigüedad CxP (Pagar)" aging={data.agingCxP} tipoCxP />
              <AgingCard titulo="Antigüedad CxC (Cobrar)" aging={data.agingCxC} />
            </div>

            {/* ── Próximos vencimientos agrupados ── */}
            <VencimientosGrupados grupos={data.vencimientosGrupados || []} openGroups={openGroups} onToggle={toggleGroup} />
          </>
        )}
      </div>
    </AppLayout>
  );
}

// ── MetricCard ───────────────────────────────────────────────────────────────
function MetricCard({ label, value, sub, icon, color, bg, href }: {
  label: string; value: string; sub?: string; icon: React.ReactNode; color: string; bg: string; href?: string;
}) {
  const inner = (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
        <div style={{ fontSize: '11px', fontWeight: '600', color: 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em', lineHeight: 1.3 }}>{label}</div>
        <div style={{ background: bg, color, borderRadius: '8px', padding: '5px', display: 'flex', flexShrink: 0 }}>{icon}</div>
      </div>
      <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--color-text)' }}>{value}</div>
      {sub && <div style={{ fontSize: '11px', color: 'var(--c-text-muted)', marginTop: '3px' }}>{sub}</div>}
    </>
  );
  const baseStyle: React.CSSProperties = { background: 'var(--color-card)', borderRadius: '12px', padding: '16px', border: '0.5px solid var(--color-border)', display: 'block', textDecoration: 'none' };
  if (href) return <Link href={href} style={baseStyle}>{inner}</Link>;
  return <div style={baseStyle}>{inner}</div>;
}

// ── Flujo de caja bancario ───────────────────────────────────────────────────
function FlujoBancoChart({ data, year, excluidas }: { data: any[]; year: number; excluidas: string[] }) {
  const excStr = excluidas.length > 0 ? `Excluye: ${excluidas.join(', ')}` : 'Sin exclusiones configuradas';
  return (
    <div style={{ background: 'var(--color-card)', borderRadius: '12px', padding: '20px', border: '0.5px solid var(--color-border)' }}>
      <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text-2)', marginBottom: '4px' }}>
        Flujo de caja neto operativo — {year}
      </div>
      <div style={{ fontSize: '11px', color: 'var(--c-text-muted)', marginBottom: '14px' }}>
        Créditos bancarios − débitos · {excStr}
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={data} barSize={14}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--c-line)" />
          <XAxis dataKey="mes" tick={{ fontSize: 11, fill: 'var(--c-text-muted)' }} />
          <YAxis tick={{ fontSize: 10, fill: 'var(--c-text-muted)' }} tickFormatter={(v) => `$${(v/1000000).toFixed(1)}M`} />
          <Tooltip
            formatter={(v: number, name: string) => [formatCurrency(v), name]}
            contentStyle={{ fontSize: '12px', borderRadius: '8px', border: '0.5px solid var(--c-line)' }}
          />
          <ReferenceLine y={0} stroke="var(--c-line)" />
          <Bar dataKey="neto" name="Neto" radius={[3,3,0,0]}>
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.neto >= 0 ? 'var(--chart-positive)' : 'var(--chart-negative)'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ── Flujo neto contable ──────────────────────────────────────────────────────
function FlujoContableChart({ data, year }: { data: any[]; year: number }) {
  return (
    <div style={{ background: 'var(--color-card)', borderRadius: '12px', padding: '20px', border: '0.5px solid var(--color-border)' }}>
      <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text-2)', marginBottom: '4px' }}>
        Flujo neto operativo contable — {year}
      </div>
      <div style={{ fontSize: '11px', color: 'var(--c-text-muted)', marginBottom: '14px' }}>
        Ventas netas devengadas − compras netas devengadas · por fecha de emisión · NCs restan
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={data} barSize={14}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--c-line)" />
          <XAxis dataKey="mes" tick={{ fontSize: 11, fill: 'var(--c-text-muted)' }} />
          <YAxis tick={{ fontSize: 10, fill: 'var(--c-text-muted)' }} tickFormatter={(v) => `$${(v/1000000).toFixed(1)}M`} />
          <Tooltip
            formatter={(v: number, name: string) => [formatCurrency(v), name]}
            contentStyle={{ fontSize: '12px', borderRadius: '8px', border: '0.5px solid var(--c-line)' }}
          />
          <ReferenceLine y={0} stroke="var(--c-line)" />
          <Bar dataKey="neto" name="Neto" radius={[3,3,0,0]}>
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.neto >= 0 ? 'var(--chart-primary)' : 'var(--chart-negative)'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ── Aging ────────────────────────────────────────────────────────────────────
function AgingCard({ titulo, aging, tipoCxP }: { titulo: string; aging: any; tipoCxP?: boolean }) {
  if (!aging) return null;
  const total = (aging.por_vencer || 0) + (aging.venc_0_30 || 0) + (aging.venc_31_60 || 0) + (aging.venc_mas_60 || 0);
  const rows = [
    { label: 'Por vencer',      importe: aging.por_vencer || 0, count: aging.cnt_por_vencer || 0, color: 'var(--color-positive-text)', bg: 'var(--color-positive-light)', href: tipoCxP ? '/facturas-recibidas?estado=pendiente_pago' : '/facturas-emitidas?estado=pendiente' },
    { label: 'Vencido 0-30d',   importe: aging.venc_0_30  || 0, count: aging.cnt_0_30       || 0, color: 'var(--color-warning-text)', bg: 'var(--color-warning-light)', href: tipoCxP ? '/facturas-recibidas?estado=pendiente_pago&vencida=1' : '/facturas-emitidas?estado=vencida' },
    { label: 'Vencido 31-60d',  importe: aging.venc_31_60 || 0, count: aging.cnt_31_60      || 0, color: 'var(--color-negative-text)', bg: 'var(--color-negative-light)', href: tipoCxP ? '/facturas-recibidas?estado=pendiente_pago&vencida=1' : '/facturas-emitidas?estado=vencida' },
    { label: 'Vencido +60d',    importe: aging.venc_mas_60|| 0, count: aging.cnt_mas_60     || 0, color: 'var(--color-negative-text)', bg: 'var(--c-negative-strong)', href: tipoCxP ? '/facturas-recibidas?estado=pendiente_pago&vencida=1' : '/facturas-emitidas?estado=vencida', prioritario: true },
  ];
  return (
    <div style={{ background: 'var(--color-card)', borderRadius: '12px', padding: '20px', border: '0.5px solid var(--color-border)' }}>
      <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text-2)', marginBottom: '14px' }}>{titulo}</div>
      {total === 0 ? (
        <div style={{ color: 'var(--c-text-muted)', fontSize: '13px', textAlign: 'center', padding: '12px 0' }}>Sin saldo pendiente</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {rows.map(r => (
            <div key={r.label}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '8px' }}>
                <Link href={r.href} style={{ fontSize: '12px', color: 'var(--color-text-secondary)', textDecoration: 'none', flexShrink: 0 }}>
                  {r.label} ({r.count})
                </Link>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {tipoCxP && r.prioritario && r.importe > 0 && (
                    <Link
                      href="/lote-pagos?agregarVencidos=1"
                      title="Agregar al lote de pagos"
                      style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '10px', fontWeight: 600, color: 'var(--color-positive-text)', background: 'var(--color-positive-light)', border: '0.5px solid var(--c-positive-border)', borderRadius: '5px', padding: '2px 6px', textDecoration: 'none', whiteSpace: 'nowrap' }}
                    >
                      <ShoppingCart size={10} /> Agregar al lote
                    </Link>
                  )}
                  <span style={{ fontSize: '12px', fontWeight: '700', color: r.color }}>{formatCurrency(r.importe)}</span>
                </div>
              </div>
              {total > 0 && (
                <div style={{ height: '5px', borderRadius: '3px', background: 'var(--c-surface-2)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${Math.round((r.importe / total) * 100)}%`, background: r.color, borderRadius: '3px' }} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Vencimientos agrupados ────────────────────────────────────────────────────
function VencimientosGrupados({ grupos, openGroups, onToggle }: {
  grupos: any[];
  openGroups: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  return (
    <div style={{ background: 'var(--color-card)', borderRadius: '12px', padding: '20px', border: '0.5px solid var(--color-border)' }}>
      <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-text-2)', marginBottom: '16px' }}>
        Próximos vencimientos (60 días)
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {grupos.map((g) => {
          const isOpen = !!openGroups[g.id];
          const hasItems = g.count > 0;
          return (
            <div key={g.id} style={{ border: '0.5px solid var(--c-line)', borderRadius: '8px', overflow: 'hidden' }}>
              {/* Cabecera del grupo */}
              <div
                onClick={() => hasItems && onToggle(g.id)}
                onDoubleClick={() => hasItems && onToggle(g.id)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 14px', cursor: hasItems ? 'pointer' : 'default',
                  background: hasItems ? (isOpen ? 'var(--c-surface)' : 'var(--color-card)') : 'var(--c-surface)',
                  userSelect: 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {hasItems ? (
                    isOpen ? <ChevronDown size={14} color="var(--color-text-secondary)" /> : <ChevronRight size={14} color="var(--color-text-secondary)" />
                  ) : (
                    <span style={{ width: 14 }} />
                  )}
                  <span style={{ fontSize: '13px', fontWeight: '600', color: hasItems ? 'var(--color-text)' : 'var(--c-text-muted)' }}>
                    {g.label}
                  </span>
                  {hasItems && (
                    <span style={{
                      background: 'var(--c-surface-2)', color: 'var(--color-text-secondary)', borderRadius: '12px',
                      fontSize: '11px', padding: '1px 7px', fontWeight: 600,
                    }}>{g.count}</span>
                  )}
                </div>
                <div style={{ fontSize: '13px', fontWeight: '700', color: hasItems ? 'var(--color-negative-text)' : 'var(--c-text-muted)' }}>
                  {hasItems ? formatCurrency(g.total) : '—'}
                </div>
              </div>

              {/* Desglose */}
              {isOpen && hasItems && (
                <div style={{ borderTop: '0.5px solid var(--c-line)', background: 'var(--c-surface)' }}>
                  {g.items.map((item: any, i: number) => {
                    const dias = getDiasHastaVencimiento(item.fecha);
                    const col = getColorVencimiento(dias);
                    const colMap = { green: 'var(--color-positive-text)', yellow: 'var(--color-warning-text)', red: 'var(--color-negative-text)' };
                    const bgMap  = { green: 'var(--color-positive-light)', yellow: 'var(--color-warning-light)', red: 'var(--color-negative-light)' };
                    return (
                      <div key={i} style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: '8px 14px 8px 36px',
                        borderBottom: i < g.items.length - 1 ? '0.5px solid var(--c-line)' : 'none',
                      }}>
                        <div>
                          <div style={{ fontSize: '12px', color: 'var(--c-text-2)' }}>
                            {item.descripcion}{item.numero ? ` · ${item.numero}` : ''}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--c-text-muted)', marginTop: '1px' }}>
                            {formatDate(item.fecha)}
                            {' · '}
                            <span style={{
                              background: bgMap[col], color: colMap[col],
                              padding: '0px 6px', borderRadius: '8px', fontSize: '10px', fontWeight: 600,
                            }}>
                              {dias < 0 ? `Vencida hace ${Math.abs(dias)}d` : `${dias}d`}
                            </span>
                          </div>
                        </div>
                        <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--color-negative-text)' }}>
                          {formatCurrency(Number(item.importe))}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
