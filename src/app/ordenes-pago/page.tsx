"use client";

import { useEffect, useState, useCallback, Fragment } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  Plus, X, Check, Loader2, AlertTriangle, ChevronDown, ChevronRight,
  FileText, Trash2, Upload, CreditCard, Download, Edit2, Ban, Search } from "lucide-react";
import { VerAsiento } from "@/components/VerAsiento";
import { EditarOP, MedioPago } from "@/components/EditarOP";
import { AppLayout } from "@/components/AppLayout";
import { formatCurrency, formatDate } from "@/lib/utils";

const ESTADO_ORDEN: Record<string, { label: string; bg: string; color: string }> = {
  borrador: { label: "Borrador",  bg: "var(--c-surface-2)", color: "var(--color-text-secondary)" },
  emitida:  { label: "Emitida",   bg: "var(--color-primary-light)", color: "var(--color-primary-text)" },
  pagada:   { label: "Pagada",    bg: "var(--color-positive-light)", color: "var(--color-positive-text)" },
  anulada:  { label: "Anulada",   bg: "var(--color-negative-light)", color: "var(--color-negative-text)" },
};

export default function OrdenesPagoPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const role = (session?.user as any)?.role;
  const permisos: string[] = (session?.user as any)?.permisos ?? [];
  const puedeEditar = role === "admin" || permisos.includes("editar_anular_op");

  const [ordenes, setOrdenes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<Record<number, any>>({});

  // Wizard state
  const [step, setStep] = useState(1);
  const [proveedores, setProveedores] = useState<any[]>([]);
  const [proveedorId, setProveedorId] = useState("");
  const [fecha, setFecha] = useState(new Date().toISOString().split("T")[0]);
  const [numero, setNumero] = useState("");
  const [cuentaBancariaId, setCuentaBancariaId] = useState("");
  const [cuentas, setCuentas] = useState<any[]>([]);
  const [facturasDisp, setFacturasDisp] = useState<any[]>([]);
  const [facturasSelec, setFacturasSelec] = useState<Set<number>>(new Set());
  const [retConfigs, setRetConfigs] = useState<any[]>([]);
  const [retenciones, setRetenciones] = useState<any[]>([]);
  const [esAnticipo, setEsAnticipo] = useState(false);
  const [anticipoImporte, setAnticipoImporte] = useState("");
  const [facturaMontos, setFacturaMontos] = useState<Record<number, number>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pagarModal, setPagarModal] = useState<any>(null);
  const [comprobante, setComprobante] = useState<File | null>(null);
  const [medio, setMedio] = useState("transferencia");
  const [cajaId, setCajaId] = useState("");
  const [cajas, setCajas] = useState<any[]>([]);
  const [editarId, setEditarId] = useState<number | null>(null);
  const [anularModal, setAnularModal] = useState<any>(null);
  const [motivoAnula, setMotivoAnula] = useState("");
  const [aviso, setAviso] = useState("");
  const [filtro, setFiltro] = useState({ texto: "", factura: "", desde: "", hasta: "", estado: "" });

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
    if (status === "authenticated" && role === "proveedor") router.push("/portal-proveedor");
  }, [status, role, router]);

  const fetchOrdenes = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/ordenes-pago");
    if (res.ok) setOrdenes(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => { if (status === "authenticated") fetchOrdenes(); }, [status, fetchOrdenes]);

  // Enlace desde Extractos → Conciliados: /ordenes-pago?abrir=<id> abre el detalle de esa OP
  useEffect(() => {
    if (status !== "authenticated" || loading) return;
    const abrir = Number(new URLSearchParams(window.location.search).get("abrir"));
    if (abrir && ordenes.some(o => o.id === abrir) && !detalle[abrir]) {
      const f = ordenes.find(o => o.id === abrir);
      setFiltro(p => ({ ...p, texto: String(f.numero || "") }));
      loadDetalle(abrir);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, loading, ordenes]);

  const nextOpNumero = () => {
    const year = new Date().getFullYear();
    const prefix = `OP ${year}-`;
    const nums = ordenes
      .map((op: any) => op.numero as string)
      .filter(n => n?.startsWith(prefix))
      .map(n => parseInt(n.replace(prefix, ""), 10))
      .filter(n => !isNaN(n));
    const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
    return `${prefix}${String(next).padStart(4, "0")}`;
  };

  const openNew = async () => {
    const cjRes = await fetch("/api/fondo-fijo/cajas");
    if (cjRes.ok) setCajas(await cjRes.json());
    setMedio("transferencia"); setCajaId("");
    const [pRes, cRes, rRes] = await Promise.all([
      fetch("/api/proveedores"),
      fetch("/api/bancos"),
      fetch("/api/retenciones-config"),
    ]);
    if (pRes.ok) setProveedores(await pRes.json());
    if (cRes.ok) { const d = await cRes.json(); setCuentas(d.cuentas || []); }
    if (rRes.ok) setRetConfigs((await rRes.json()).filter((r: any) => r.activo));
    setProveedorId(""); setFecha(new Date().toISOString().split("T")[0]);
    setNumero(nextOpNumero());
    setCuentaBancariaId(""); setFacturasSelec(new Set()); setRetenciones([]);
    setEsAnticipo(false); setAnticipoImporte(""); setFacturaMontos({});
    setStep(1); setError(""); setShowNew(true);
  };

  const loadFacturasProveedor = async (pid: string) => {
    if (!pid) return;
    const res = await fetch(`/api/facturas-recibidas?proveedor_id=${pid}&estado=pendiente_pago`);
    if (res.ok) setFacturasDisp(await res.json());
    else setFacturasDisp([]);
  };

  const toggleFactura = (id: number) => {
    setFacturasSelec(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const seleccionadas = facturasDisp.filter(f => facturasSelec.has(Number(f.id)));
  const importeBruto = esAnticipo
    ? (parseFloat(anticipoImporte) || 0)
    : seleccionadas.reduce((s, f) => {
        const parcial = facturaMontos[Number(f.id)];
        return s + (parcial !== undefined ? parcial : Number(f.importe_total));
      }, 0);

  const calcularRetenciones = async () => {
    if (esAnticipo) { setRetenciones([]); setStep(3); return; }
    const ids = Array.from(facturasSelec).join(",");
    const res = await fetch(
      `/api/ordenes-pago/calcular-retenciones?proveedor_id=${proveedorId}&factura_ids=${ids}&fecha=${fecha}`
    );
    if (!res.ok) { setError("Error al calcular retenciones"); return; }
    const data = await res.json();
    const nuevas = data.retenciones
      .filter((r: any) => r.importe > 0)
      .map((r: any) => ({ ...r, _activo: true }));
    setRetenciones(nuevas);
    setStep(3);
  };

  const totalRetenciones = retenciones.filter(r => r._activo).reduce((s, r) => s + Number(r.importe), 0);
  const importeNeto = importeBruto - totalRetenciones;

  const handleSave = async (estadoFinal: "borrador" | "emitida" | "pagada") => {
    if (!proveedorId || !fecha || !numero) {
      setError("Completá todos los campos obligatorios"); return;
    }
    if (!esAnticipo && facturasSelec.size === 0) {
      setError("Seleccioná al menos una factura o marcá como anticipo"); return;
    }
    if (esAnticipo && !(parseFloat(anticipoImporte) > 0)) {
      setError("Ingresá el importe del anticipo"); return;
    }
    setSaving(true); setError("");
    const body: any = {
      proveedor_id: Number(proveedorId),
      fecha, numero,
      factura_ids: esAnticipo ? [] : Array.from(facturasSelec),
      factura_importes: esAnticipo ? {} : facturaMontos,
      retenciones: retenciones.filter(r => r._activo).map(r => ({
        config_id: r.config_id, tipo: r.tipo, descripcion: r.descripcion,
        codigo_regimen: r.codigo_regimen, base_calculo: r.base_calculo,
        alicuota: r.alicuota, importe: r.importe,
      })),
      cuenta_bancaria_id: cuentaBancariaId || null,
      medio_pago: medio,
      caja_id: cajaId || null,
      estado: estadoFinal,
      es_anticipo: esAnticipo,
      concepto: esAnticipo ? `Anticipo ${numero}` : "",
    };
    if (esAnticipo) body.importe_bruto = parseFloat(anticipoImporte) || 0;
    const res = await fetch("/api/ordenes-pago", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) { const d = await res.json(); setError(d.error || "Error"); setSaving(false); return; }
    setShowNew(false); fetchOrdenes();
    setSaving(false);
  };

  const loadDetalle = async (id: number) => {
    if (detalle[id]) { setExpanded(expanded === id ? null : id); return; }
    const res = await fetch(`/api/ordenes-pago/${id}`);
    if (res.ok) { const data = await res.json(); setDetalle(prev => ({ ...prev, [id]: data })); }
    setExpanded(id);
  };

  const handlePagar = async () => {
    if (!pagarModal) return;
    setSaving(true);
    let res;
    if (comprobante) {
      const fd = new FormData();
      fd.append("comprobante", comprobante);
      res = await fetch(`/api/ordenes-pago/${pagarModal.id}/pagar`, { method: "POST", body: fd });
    } else {
      res = await fetch(`/api/ordenes-pago/${pagarModal.id}/pagar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
    }
    if (res.ok) {
      setPagarModal(null); setComprobante(null);
      setDetalle(prev => { const n = { ...prev }; delete n[pagarModal.id]; return n; });
      fetchOrdenes();
      const d = await res.json().catch(() => ({}));
      if (d.asiento_aviso) setAviso(`Pago registrado, pero sin asiento: ${d.asiento_aviso}`);
    } else {
      const d = await res.json().catch(() => ({}));
      setAviso(d.error || "No se pudo registrar el pago");
      setPagarModal(null);
    }
    setSaving(false);
  };

  const handleAnular = async () => {
    if (!motivoAnula.trim()) return;
    setSaving(true);
    const res = await fetch(`/api/ordenes-pago/${anularModal.id}/anular`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ motivo: motivoAnula }) });
    const d = await res.json().catch(() => ({}));
    setSaving(false);
    setAviso(res.ok ? [`${anularModal.numero} anulada.`, ...(d.avisos || [])].join(" ") : d.error || "No se pudo anular");
    setAnularModal(null); setMotivoAnula(""); setDetalle({}); fetchOrdenes();
  };

  const norm = (s: any) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const soloDigitos = (s: any) => String(s || "").replace(/\D/g, "");
  const filtradas = ordenes.filter((op: any) => {
    if (filtro.estado && op.estado !== filtro.estado) return false;
    if (filtro.desde && op.fecha < filtro.desde) return false;
    if (filtro.hasta && op.fecha > filtro.hasta) return false;
    if (filtro.factura && !norm(op.facturas).includes(norm(filtro.factura))) return false;
    if (filtro.texto) {
      const t = norm(filtro.texto).trim();
      const d = soloDigitos(t);
      const enCuit = d.length >= 4 && /^[\d\s.-]+$/.test(t) && soloDigitos(op.cuit).includes(d);
      if (!norm(`${op.numero} ${op.op_nro_tango || ""} ${op.razon_social}`).includes(t) && !enCuit) return false;
    }
    return true;
  });
  const totalFiltrado = filtradas.filter((o: any) => o.estado !== "anulada").reduce((s: number, o: any) => s + Number(o.importe_neto), 0);
  const hayFiltro = Object.values(filtro).some(Boolean);

  return (
    <AppLayout>
    <div style={{ padding: "28px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px" }}>
        <div>
          <h1 style={{ fontSize: "20px", fontWeight: "700", margin: 0 }}>Órdenes de pago</h1>
          <p style={{ fontSize: "13px", color: "var(--color-text-secondary)", marginTop: "4px" }}>
            Agrupa facturas, calcula retenciones automáticamente y registra pagos.
          </p>
        </div>
        {role === "admin" && (
          <button onClick={openNew} style={primaryBtnSt}>
            <Plus size={15} /> Nueva orden
          </button>
        )}
      </div>

      {aviso && (
        <div style={{ background: "var(--color-primary-light)", color: "var(--color-primary-text)", borderRadius: "8px", padding: "10px 14px", fontSize: "13px", marginBottom: "14px", display: "flex", justifyContent: "space-between", gap: "12px" }}>
          <span>{aviso}</span>
          <button onClick={() => setAviso("")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-primary-text)" }}><X size={14} /></button>
        </div>
      )}

      {/* Buscador */}
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "flex-end", marginBottom: "12px" }}>
        <div style={{ flex: "1 1 240px" }}>
          <label style={{ ...labelSt, display: "flex", alignItems: "center", gap: "5px" }}><Search size={11} /> Número de OP, proveedor o CUIT</label>
          <input value={filtro.texto} onChange={e => setFiltro({ ...filtro, texto: e.target.value })} placeholder="Buscar..." />
        </div>
        <div style={{ flex: "0 1 170px" }}>
          <label style={labelSt}>N° de factura cancelada</label>
          <input value={filtro.factura} onChange={e => setFiltro({ ...filtro, factura: e.target.value })} />
        </div>
        <div><label style={labelSt}>Desde</label><input type="date" value={filtro.desde} onChange={e => setFiltro({ ...filtro, desde: e.target.value })} /></div>
        <div><label style={labelSt}>Hasta</label><input type="date" value={filtro.hasta} onChange={e => setFiltro({ ...filtro, hasta: e.target.value })} /></div>
        <div style={{ flex: "0 1 140px" }}>
          <label style={labelSt}>Estado</label>
          <select value={filtro.estado} onChange={e => setFiltro({ ...filtro, estado: e.target.value })}>
            <option value="">Todos</option>
            {Object.entries(ESTADO_ORDEN).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
        {hayFiltro && <button onClick={() => setFiltro({ texto: "", factura: "", desde: "", hasta: "", estado: "" })} style={{ ...cancelBtnSt, padding: "7px 14px", fontSize: "12px" }}>Limpiar</button>}
      </div>
      <div style={{ fontSize: "12px", color: "var(--color-text-secondary)", marginBottom: "8px" }}>
        {filtradas.length} de {ordenes.length} órdenes · neto {formatCurrency(totalFiltrado)} (sin anuladas)
      </div>

      {/* Tabla principal */}
      <div style={{ background: "var(--color-card)", borderRadius: "12px", border: "0.5px solid var(--color-border)", overflow: "hidden" }}>
        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--color-text-secondary)" }}>Cargando...</div>
        ) : filtradas.length === 0 ? (
          <div style={{ padding: "48px", textAlign: "center" }}>
            <CreditCard size={40} color="var(--c-line-2)" style={{ margin: "0 auto 12px" }} />
            <div style={{ fontSize: "14px", color: "var(--c-text-muted)" }}>{ordenes.length === 0 ? "Aún no hay órdenes de pago" : "Ninguna orden coincide con la búsqueda"}</div>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: "24px" }} />
                <th>N° Orden</th>
                <th>Proveedor</th>
                <th>Fecha</th>
                <th style={{ textAlign: "right" }}>Bruto</th>
                <th style={{ textAlign: "right" }}>Retenciones</th>
                <th style={{ textAlign: "right" }}>Neto a pagar</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtradas.map((op: any) => {
                const est = ESTADO_ORDEN[op.estado] || ESTADO_ORDEN.borrador;
                const det = detalle[op.id];
                return (
                  <Fragment key={op.id}>
                    <tr style={{ cursor: "pointer" }} onClick={() => loadDetalle(Number(op.id))}>
                      <td>{expanded === Number(op.id) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                      <td style={{ fontFamily: "monospace", fontWeight: "700" }}>{op.numero}{op.op_nro_tango ? <div style={{ fontSize: "10px", color: "var(--color-text-secondary)", fontWeight: 400 }}>Tango {op.op_nro_tango}</div> : null}</td>
                      <td>
                        <div style={{ fontWeight: "600" }}>{op.razon_social}</div>
                        <div style={{ fontSize: "11px", color: "var(--c-text-muted)" }}>{op.cuit}</div>
                      </td>
                      <td style={{ fontSize: "12px" }}>{formatDate(op.fecha)}</td>
                      <td style={{ textAlign: "right" }}>{formatCurrency(op.importe_bruto)}</td>
                      <td style={{ textAlign: "right", color: "var(--color-negative-text)" }}>{formatCurrency(op.total_retenciones)}</td>
                      <td style={{ textAlign: "right", fontWeight: "700" }}>{formatCurrency(op.importe_neto)}</td>
                      <td><span style={{ background: est.bg, color: est.color, padding: "2px 8px", borderRadius: "10px", fontSize: "10px", fontWeight: "700", textTransform: "uppercase" }}>{est.label}</span></td>
                        <td onClick={e => e.stopPropagation()}>
                          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                            <a href={`/api/ordenes-pago/${op.id}/pdf`} target="_blank" rel="noopener noreferrer" title="Orden de pago (PDF)"
                              style={{ display: "flex", alignItems: "center", gap: "3px", padding: "0 7px", height: "26px", borderRadius: "6px", border: "0.5px solid var(--c-line)", textDecoration: "none", color: "var(--color-primary-text)", fontSize: "11px", fontWeight: 600 }}>
                              <Download size={12} /> OP
                            </a>
                            {Number(op.total_retenciones) > 0 && (
                              <a href={`/api/ordenes-pago/${op.id}/pdf?tipo=retencion`} target="_blank" rel="noopener noreferrer" title="Comprobante de retención (PDF)"
                                style={{ display: "flex", alignItems: "center", gap: "3px", padding: "0 7px", height: "26px", borderRadius: "6px", border: "0.5px solid var(--c-line)", textDecoration: "none", color: "var(--color-negative-text)", fontSize: "11px", fontWeight: 600 }}>
                                <Download size={12} /> Ret.
                              </a>
                            )}
                            {(op as any).tango_pdf_path && (
                              <a href={`/api/ordenes-pago/${op.id}/pdf?original=1`} target="_blank" rel="noopener noreferrer" title="PDF original de Tango"
                                style={{ display: "flex", alignItems: "center", gap: "3px", padding: "0 7px", height: "26px", borderRadius: "6px", border: "0.5px solid var(--c-line)", textDecoration: "none", color: "var(--color-text-secondary)", fontSize: "11px", fontWeight: 600 }}>
                                <FileText size={12} /> Tango
                              </a>
                            )}
                            {(op.comprobante_path || op.comprobante_paths) && (
                              <a
                                href={`/api/pdf/${String(op.comprobante_path || op.comprobante_paths).split(";")[0].trim().replace(/^facturas-pdf\//, '').split("/").map(encodeURIComponent).join("/")}`}
                                target="_blank" rel="noopener noreferrer" title="Ver comprobante de pago del banco"
                                style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "26px", height: "26px", borderRadius: "6px", border: "0.5px solid var(--c-line)", textDecoration: "none", color: "var(--color-primary-text)" }}
                              >
                                <FileText size={13} />
                              </a>
                            )}
                            <VerAsiento tipo="orden_pago" id={Number(op.id)} compacto />
                            {puedeEditar && op.estado !== "anulada" && (
                              <>
                                <button onClick={() => setEditarId(Number(op.id))} title="Editar orden" style={iconBtnSt}><Edit2 size={13} /></button>
                                {op.estado !== "borrador" && <button onClick={() => { setAnularModal(op); setMotivoAnula(""); }} title="Anular orden" style={{ ...iconBtnSt, color: "var(--color-negative-text)" }}><Ban size={13} /></button>}
                              </>
                            )}
                            {role === "admin" && (op.estado === "borrador" || op.estado === "emitida") && (
                              <button
                                onClick={() => setPagarModal(op)}
                                style={{ background: "var(--color-positive-light)", border: "none", borderRadius: "6px", padding: "4px 10px", cursor: "pointer", fontSize: "11px", color: "var(--color-positive-text)", fontWeight: "600", fontFamily: "inherit" }}
                              >
                                Pagar
                              </button>
                            )}
                            {role === "admin" && op.estado === "borrador" && (
                              <button
                                onClick={async () => { if (!confirm("¿Eliminar borrador?")) return; await fetch(`/api/ordenes-pago/${op.id}`, { method: "DELETE" }); fetchOrdenes(); }}
                                style={iconBtnSt}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                    </tr>
                    {expanded === Number(op.id) && det && (
                      <tr key={`det-${op.id}`}>
                        <td colSpan={9} style={{ background: "var(--c-surface)", padding: "16px 24px" }}>
                          {(op.medio_pago === "efectivo" || op.editada_en || op.anulada_en || op.observaciones) && (
                            <div style={{ fontSize: "12px", color: "var(--c-text-2)", marginBottom: "10px", display: "flex", flexDirection: "column", gap: "2px" }}>
                              {op.medio_pago === "efectivo" && <span>Pagada en efectivo{det.caja_nombre ? ` desde la caja ${det.caja_nombre}` : ""}.</span>}
                              {op.observaciones && <span>Observaciones: {op.observaciones}</span>}
                              {op.editada_en && <span>Modificada el {formatDate(op.editada_en.slice(0, 10))} por {op.editada_por}: {op.motivo_edicion}</span>}
                              {op.anulada_en && <span style={{ color: "var(--color-negative-text)" }}>Anulada el {formatDate(op.anulada_en.slice(0, 10))} por {op.anulada_por}: {op.motivo_anulacion}</span>}
                            </div>
                          )}
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                            <div>
                              <div style={{ fontSize: "12px", fontWeight: "600", color: "var(--c-text-2)", marginBottom: "8px" }}>Facturas incluidas</div>
                              {det.items?.map((item: any) => (
                                <div key={item.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", padding: "4px 0", borderBottom: "0.5px solid var(--c-line)" }}>
                                  <span style={{ fontFamily: "monospace" }}>{item.tipo_comprobante}-{item.numero}</span>
                                  <span>{formatDate(item.fecha_emision)}</span>
                                  <span style={{ fontWeight: "600" }}>{formatCurrency(item.importe_total)}</span>
                                </div>
                              ))}
                            </div>
                            <div>
                              <div style={{ fontSize: "12px", fontWeight: "600", color: "var(--c-text-2)", marginBottom: "8px" }}>Retenciones aplicadas</div>
                              {det.retenciones?.length === 0 && <div style={{ fontSize: "12px", color: "var(--c-text-muted)" }}>Sin retenciones</div>}
                              {det.retenciones?.map((ret: any) => (
                                <div key={ret.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", padding: "4px 0", borderBottom: "0.5px solid var(--c-line)" }}>
                                  <span>{ret.descripcion}</span>
                                  <span style={{ color: "var(--color-negative-text)", fontWeight: "600" }}>− {formatCurrency(ret.importe)}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal nueva orden — wizard 3 pasos */}
      {showNew && (
        <div style={{ position: "fixed", inset: 0, zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div onClick={() => setShowNew(false)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
          <div style={{ position: "relative", background: "var(--color-card)", borderRadius: "14px", padding: "28px", width: "700px", maxHeight: "90vh", overflowY: "auto" }}>
            {/* Stepper */}
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "24px" }}>
              {["Proveedor y facturas", "Verificar facturas", "Retenciones y confirmar"].map((label, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: "8px", flex: i < 2 ? "1" : undefined }}>
                  <div style={{
                    width: "24px", height: "24px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                    background: step > i + 1 ? "var(--color-positive)" : step === i + 1 ? "var(--color-primary)" : "var(--c-line)",
                    color: step >= i + 1 ? "white" : "var(--c-text-muted)", fontSize: "12px", fontWeight: "700", flexShrink: 0,
                  }}>
                    {step > i + 1 ? <Check size={12} /> : i + 1}
                  </div>
                  <span style={{ fontSize: "12px", fontWeight: step === i + 1 ? "600" : "400", color: step === i + 1 ? "var(--color-primary-text)" : "var(--color-text-secondary)", whiteSpace: "nowrap" }}>{label}</span>
                  {i < 2 && <div style={{ flex: 1, height: "1px", background: step > i + 1 ? "var(--color-positive)" : "var(--c-line)" }} />}
                </div>
              ))}
            </div>

            {/* PASO 1 */}
            {step === 1 && (
              <div>
                <div style={{ fontSize: "15px", fontWeight: "700", marginBottom: "16px" }}>Seleccionar proveedor y datos básicos</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
                  <div style={{ gridColumn: "span 2" }}>
                    <label style={labelSt}>Proveedor *</label>
                    <select value={proveedorId} onChange={e => { setProveedorId(e.target.value); loadFacturasProveedor(e.target.value); setFacturasSelec(new Set()); }}>
                      <option value="">— Seleccionar —</option>
                      {proveedores.map((p: any) => <option key={p.id} value={p.id}>{p.razon_social} ({p.cuit})</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={labelSt}>Fecha *</label>
                    <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} />
                  </div>
                  <div>
                    <label style={labelSt}>N° Orden *</label>
                    <input value={numero} onChange={e => setNumero(e.target.value)} placeholder="OP-001" />
                  </div>
                  <div style={{ gridColumn: "span 2" }}>
                    <MedioPago medio={medio} cuentaId={cuentaBancariaId} cajaId={cajaId} cuentas={cuentas} cajas={cajas}
                      onChange={v => { setMedio(v.medio); setCuentaBancariaId(v.cuentaId); setCajaId(v.cajaId); }} />
                  </div>
                </div>
                {/* Anticipo toggle */}
                <div style={{ marginTop: "14px" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: "pointer" }}>
                    <input type="checkbox" checked={esAnticipo} onChange={e => { setEsAnticipo(e.target.checked); setFacturasSelec(new Set()); }} />
                    <strong>Es un anticipo</strong> (pago sin factura específica)
                  </label>
                  {esAnticipo && (
                    <div style={{ marginTop: "10px" }}>
                      <label style={labelSt}>Importe del anticipo *</label>
                      <input type="number" value={anticipoImporte} onChange={e => setAnticipoImporte(e.target.value)} placeholder="0.00" style={{ maxWidth: "200px" }} />
                    </div>
                  )}
                </div>

                {!esAnticipo && proveedorId && facturasDisp.length === 0 && (
                  <div style={{ marginTop: "12px", padding: "12px", background: "var(--color-warning-light)", borderRadius: "8px", fontSize: "13px", color: "var(--color-warning-text)" }}>
                    Este proveedor no tiene facturas pendientes de pago.
                  </div>
                )}
                {!esAnticipo && facturasDisp.length > 0 && (
                  <div style={{ marginTop: "16px" }}>
                    <div style={{ fontSize: "13px", fontWeight: "600", marginBottom: "8px" }}>
                      Facturas pendientes ({facturasDisp.length}) — seleccioná las que vas a pagar
                    </div>
                    <div style={{ border: "0.5px solid var(--c-line)", borderRadius: "8px", overflow: "hidden" }}>
                      {facturasDisp.map((f: any) => {
                        const sel = facturasSelec.has(Number(f.id));
                        const parcial = facturaMontos[Number(f.id)];
                        return (
                          <div key={f.id} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 12px", borderBottom: "0.5px solid var(--c-line)", background: sel ? "var(--tint-blue)" : "var(--color-card)" }}>
                            <input type="checkbox" checked={sel} onChange={() => toggleFactura(Number(f.id))} style={{ cursor: "pointer" }} />
                            <span style={{ fontFamily: "monospace", fontSize: "12px", fontWeight: "600", minWidth: "120px" }}>{f.tipo_comprobante}-{f.numero}</span>
                            <span style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>{formatDate(f.fecha_emision)}</span>
                            <span style={{ marginLeft: "auto", fontSize: "12px", color: "var(--color-text-secondary)" }}>Total: {formatCurrency(f.importe_total)}</span>
                            {sel && (
                              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                <label style={{ fontSize: "11px", color: "var(--color-text-secondary)", whiteSpace: "nowrap" }}>Pagar:</label>
                                <input
                                  type="number"
                                  value={parcial !== undefined ? parcial : Number(f.importe_total)}
                                  min={0}
                                  max={Number(f.importe_total)}
                                  step={0.01}
                                  onChange={e => setFacturaMontos(prev => ({ ...prev, [Number(f.id)]: parseFloat(e.target.value) || 0 }))}
                                  style={{ width: "100px", textAlign: "right", padding: "3px 6px", border: "0.5px solid var(--c-line)", borderRadius: "5px", fontFamily: "inherit", fontSize: "12px" }}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--c-text-muted)", marginTop: "6px" }}>
                      Podés ajustar el importe a pagar por factura para pagos parciales.
                    </div>
                  </div>
                )}
                {error && <ErrBox msg={error} />}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
                  <button onClick={() => setShowNew(false)} style={cancelBtnSt}>Cancelar</button>
                  <button
                    onClick={() => {
                      if (!proveedorId || !fecha || !numero) { setError("Completá proveedor, fecha y número de orden"); return; }
                      if (esAnticipo && !(parseFloat(anticipoImporte) > 0)) { setError("Ingresá el importe del anticipo"); return; }
                      if (!esAnticipo && facturasSelec.size === 0) { setError("Seleccioná al menos una factura o marcá como anticipo"); return; }
                      if (medio === "efectivo" && !cajaId) { setError("Elegí la caja de fondo fijo"); return; }
                      setError(""); setStep(2);
                    }}
                    style={primaryBtnSt}
                  >
                    Siguiente →
                  </button>
                </div>
              </div>
            )}

            {/* PASO 2 — resumen facturas */}
            {step === 2 && (
              <div>
                <div style={{ fontSize: "15px", fontWeight: "700", marginBottom: "16px" }}>
                  {esAnticipo ? "Confirmar anticipo" : "Confirmar facturas seleccionadas"}
                </div>
                {esAnticipo ? (
                  <div style={{ padding: "16px", background: "var(--tint-blue)", borderRadius: "8px", marginBottom: "16px" }}>
                    <div style={{ fontSize: "13px", color: "var(--c-text-2)", marginBottom: "6px" }}>
                      <strong>Anticipo</strong> — pago sin factura específica
                    </div>
                    <div style={{ fontSize: "13px", color: "var(--color-text-secondary)" }}>
                      Se registrará como anticipo para el proveedor. Podrá imputarse a facturas futuras.
                    </div>
                  </div>
                ) : (
                  <div style={{ border: "0.5px solid var(--c-line)", borderRadius: "8px", overflow: "hidden", marginBottom: "16px" }}>
                    <table className="data-table">
                      <thead><tr><th>Comprobante</th><th>Fecha</th><th style={{ textAlign: "right" }}>Total factura</th><th style={{ textAlign: "right" }}>Importe a pagar</th></tr></thead>
                      <tbody>
                        {seleccionadas.map(f => {
                          const parcial = facturaMontos[Number(f.id)];
                          const pagando = parcial !== undefined ? parcial : Number(f.importe_total);
                          const esParcial = Math.abs(pagando - Number(f.importe_total)) > 0.01;
                          return (
                            <tr key={f.id}>
                              <td style={{ fontFamily: "monospace", fontWeight: "600" }}>{f.tipo_comprobante}-{f.numero}</td>
                              <td>{formatDate(f.fecha_emision)}</td>
                              <td style={{ textAlign: "right", color: "var(--c-text-muted)" }}>{formatCurrency(f.importe_total)}</td>
                              <td style={{ textAlign: "right", fontWeight: "700", color: esParcial ? "var(--color-warning-text)" : "var(--c-text-2)" }}>
                                {formatCurrency(pagando)}
                                {esParcial && <span style={{ fontSize: "10px", marginLeft: "4px" }}>(parcial)</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", background: "var(--c-surface)", borderRadius: "8px", fontSize: "14px", fontWeight: "700" }}>
                  <span>Total bruto</span>
                  <span>{formatCurrency(importeBruto)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
                  <button onClick={() => setStep(1)} style={cancelBtnSt}>← Atrás</button>
                  <button onClick={calcularRetenciones} style={primaryBtnSt}>Calcular retenciones →</button>
                </div>
              </div>
            )}

            {/* PASO 3 — retenciones y confirmar */}
            {step === 3 && (
              <div>
                <div style={{ fontSize: "15px", fontWeight: "700", marginBottom: "4px" }}>Retenciones y resumen final</div>
                <div style={{ fontSize: "12px", color: "var(--color-text-secondary)", marginBottom: "16px" }}>
                  Las retenciones se calculan desde la tabla de configuración. Podés activar/desactivar o ajustar importes.
                </div>

                {retenciones.length === 0 ? (
                  <div style={{ padding: "12px", background: "var(--c-surface)", borderRadius: "8px", fontSize: "13px", color: "var(--color-text-secondary)", marginBottom: "16px" }}>
                    No hay retenciones activas configuradas.
                  </div>
                ) : (
                  <div style={{ border: "0.5px solid var(--c-line)", borderRadius: "8px", overflow: "hidden", marginBottom: "16px" }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th style={{ width: "24px" }} />
                          <th>Régimen / descripción</th>
                          <th>Código</th>
                          <th style={{ textAlign: "right" }}>Base</th>
                          <th style={{ textAlign: "right" }}>Alícuota</th>
                          <th style={{ textAlign: "right" }}>Importe</th>
                        </tr>
                      </thead>
                      <tbody>
                        {retenciones.map((r, i) => (
                          <tr key={i} style={{ opacity: r._activo ? 1 : 0.4 }}>
                            <td>
                              <input type="checkbox" checked={r._activo} onChange={() => {
                                setRetenciones(prev => prev.map((x, j) => j === i ? { ...x, _activo: !x._activo } : x));
                              }} />
                            </td>
                            <td style={{ fontSize: "12px" }}>{r.descripcion}</td>
                            <td style={{ fontFamily: "monospace", fontSize: "11px" }}>{r.codigo_regimen || "—"}</td>
                            <td style={{ textAlign: "right" }}>{formatCurrency(r.base_calculo)}</td>
                            <td style={{ textAlign: "right" }}>{(Number(r.alicuota) * 100).toFixed(2)}%</td>
                            <td style={{ textAlign: "right" }}>
                              <input
                                type="number"
                                value={r.importe}
                                onChange={e => setRetenciones(prev => prev.map((x, j) => j === i ? { ...x, importe: parseFloat(e.target.value) || 0 } : x))}
                                style={{ width: "90px", textAlign: "right", padding: "3px 6px", border: "0.5px solid var(--c-line)", borderRadius: "4px", fontFamily: "inherit" }}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Resumen */}
                <div style={{ border: "0.5px solid var(--c-line)", borderRadius: "8px", overflow: "hidden", marginBottom: "16px" }}>
                  {[
                    { label: "Importe bruto",       value: importeBruto,      bold: false, color: "var(--c-text-2)" },
                    { label: "Total retenciones",    value: -totalRetenciones, bold: false, color: "var(--color-negative-text)" },
                    { label: "Neto a pagar",         value: importeNeto,       bold: true,  color: "var(--color-positive-text)" },
                  ].map(row => (
                    <div key={row.label} style={{ display: "flex", justifyContent: "space-between", padding: "10px 16px", borderBottom: "0.5px solid var(--c-line-soft)" }}>
                      <span style={{ fontSize: "13px", color: "var(--color-text-secondary)" }}>{row.label}</span>
                      <span style={{ fontSize: "14px", fontWeight: row.bold ? "700" : "400", color: row.color }}>
                        {row.value < 0 ? `− ${formatCurrency(-row.value)}` : formatCurrency(row.value)}
                      </span>
                    </div>
                  ))}
                </div>

                {error && <ErrBox msg={error} />}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
                  <button onClick={() => setStep(2)} style={cancelBtnSt}>← Atrás</button>
                  <button onClick={() => handleSave("borrador")} disabled={saving} style={cancelBtnSt}>
                    {saving ? <Loader2 size={13} /> : <FileText size={13} />} Guardar borrador
                  </button>
                  <button onClick={() => handleSave("emitida")} disabled={saving} style={primaryBtnSt}>
                    {saving ? <Loader2 size={14} /> : <Check size={14} />} Emitir orden
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {editarId !== null && (
        <EditarOP ordenId={editarId} onClose={() => setEditarId(null)}
          onSaved={avisos => { setEditarId(null); setDetalle({}); setAviso(["Cambios guardados.", ...avisos].join(" ")); fetchOrdenes(); }} />
      )}

      {anularModal && (
        <div style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div onClick={() => setAnularModal(null)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
          <div style={{ position: "relative", background: "var(--color-card)", borderRadius: "14px", padding: "26px", width: "460px" }}>
            <div style={{ fontSize: "16px", fontWeight: "700", marginBottom: "6px" }}>Anular {anularModal.numero}</div>
            <div style={{ fontSize: "13px", color: "var(--color-text-secondary)", marginBottom: "14px" }}>
              {anularModal.razon_social} — {formatCurrency(anularModal.importe_neto)}. El asiento se reversa, las facturas vuelven a quedar pendientes
              {Number(anularModal.total_retenciones) > 0 ? " y el comprobante de retención queda anulado" : ""}.
            </div>
            <label style={labelSt}>Motivo de la anulación *</label>
            <input value={motivoAnula} onChange={e => setMotivoAnula(e.target.value)} autoFocus />
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "18px" }}>
              <button onClick={() => setAnularModal(null)} style={cancelBtnSt}>Cancelar</button>
              <button onClick={handleAnular} disabled={saving || !motivoAnula.trim()} style={{ ...primaryBtnSt, background: "var(--color-negative)", opacity: motivoAnula.trim() ? 1 : 0.5 }}>
                {saving ? <Loader2 size={14} /> : <Ban size={14} />} Anular orden
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal pagar */}
      {pagarModal && (
        <div style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div onClick={() => { setPagarModal(null); setComprobante(null); }} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
          <div style={{ position: "relative", background: "var(--color-card)", borderRadius: "14px", padding: "28px", width: "440px" }}>
            <div style={{ fontSize: "16px", fontWeight: "700", marginBottom: "4px" }}>Registrar pago</div>
            <div style={{ fontSize: "13px", color: "var(--color-text-secondary)", marginBottom: "16px" }}>
              Orden <strong>{pagarModal.numero}</strong> — neto a pagar: <strong>{formatCurrency(pagarModal.importe_neto)}</strong>
            </div>
            <label style={labelSt}>Comprobante de pago (PDF, opcional)</label>
            <label style={{ display: "flex", alignItems: "center", gap: "10px", background: comprobante ? "var(--tint-green)" : "var(--c-surface)", border: `0.5px dashed ${comprobante ? "var(--color-positive)" : "var(--c-line-2)"}`, borderRadius: "8px", padding: "12px 16px", cursor: "pointer", marginBottom: "16px" }}>
              <Upload size={16} color={comprobante ? "var(--color-positive-text)" : "var(--color-primary-text)"} />
              <div>
                <div style={{ fontSize: "13px", fontWeight: "500", color: comprobante ? "var(--color-positive-text)" : "var(--c-text-2)" }}>{comprobante ? comprobante.name : "Seleccionar PDF"}</div>
                {comprobante && <div style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>{(comprobante.size / 1024).toFixed(1)} KB</div>}
              </div>
              <input type="file" accept=".pdf,application/pdf" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; if (f) setComprobante(f); }} />
            </label>
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
              <button onClick={() => { setPagarModal(null); setComprobante(null); }} style={cancelBtnSt}>Cancelar</button>
              <button onClick={handlePagar} disabled={saving} style={{ ...primaryBtnSt, background: "var(--color-positive)" }}>
                {saving ? <Loader2 size={14} /> : <Check size={14} />} Confirmar pago
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </AppLayout>
  );
}

function ErrBox({ msg }: { msg: string }) {
  return (
    <div style={{ background: "var(--color-negative-light)", border: "0.5px solid var(--color-negative)", borderRadius: "8px", padding: "9px 14px", color: "var(--color-negative-text)", fontSize: "13px", marginTop: "12px", display: "flex", gap: "8px" }}>
      <AlertTriangle size={15} style={{ flexShrink: 0 }} /> {msg}
    </div>
  );
}

const labelSt: React.CSSProperties = { display: "block", fontSize: "12px", fontWeight: "500", color: "var(--c-text-2)", marginBottom: "5px" };
const iconBtnSt: React.CSSProperties = { background: "var(--c-surface)", border: "0.5px solid var(--color-border-strong)", borderRadius: "6px", width: "28px", height: "28px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--color-text-secondary)" };
const primaryBtnSt: React.CSSProperties = { display: "flex", alignItems: "center", gap: "7px", background: "var(--color-primary)", color: "white", border: "none", borderRadius: "8px", padding: "9px 18px", fontSize: "14px", fontWeight: "600", cursor: "pointer", fontFamily: "inherit" };
const cancelBtnSt: React.CSSProperties = { background: "var(--color-card)", color: "var(--c-text-2)", border: "0.5px solid var(--color-border-strong)", borderRadius: "8px", padding: "9px 20px", fontSize: "14px", fontWeight: "500", cursor: "pointer", fontFamily: "inherit" };
