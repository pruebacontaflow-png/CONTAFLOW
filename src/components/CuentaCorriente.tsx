"use client";

import { Fragment, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Users, X, Plus, Eye, EyeOff, List } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { AppLayout } from "@/components/AppLayout";
import { VerAsiento } from "@/components/VerAsiento";
import { Gestiones } from "@/components/Gestiones";

const TRAMOS = [
  { key: "corriente",   label: "Corriente",  color: "#0F6E56", bg: "#e6f4f0" },
  { key: "vencida_30",  label: "1-30 días",  color: "#854F0B", bg: "#fef3e2" },
  { key: "vencida_60",  label: "31-60 días", color: "#993C1D", bg: "#f9ece7" },
  { key: "vencida_90",  label: "61-90 días", color: "#7c1a0a", bg: "#fde8e2" },
  { key: "vencida_mas", label: "> 90 días",  color: "#4a0a04", bg: "#fdd8d0" },
];
const ROJO = { fondo: "#fdf1ee", texto: "#993C1D" };
const VERDE = { fondo: "#eef8f4", texto: "#0F6E56" };
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: "4px", border: "none", borderRadius: "6px", padding: "4px 9px", cursor: "pointer", fontSize: "11px", fontWeight: 600, fontFamily: "inherit", whiteSpace: "nowrap" };

/** Cuenta corriente de proveedores o de clientes: mismo formato para las dos. */
export function CuentaCorriente({ tipo }: { tipo: "proveedor" | "cliente" }) {
  const esCliente = tipo === "cliente";
  const { data: session, status } = useSession();
  const router = useRouter();
  const role = (session?.user as any)?.role;
  const puedeArmar = !esCliente && (role === "admin" || ((session?.user as any)?.permisos ?? []).includes("armar_lotes"));

  const t = esCliente
    ? { titulo: "Créditos y cobranzas — Clientes", aging: "Aging de créditos", lista: "Listado de deudores", entidad: "Cliente", pendiente: "A cobrar", cancelado: "Cobrado", doc: "recibo", verDoc: "Ver recibo", tipoAsiento: "factura_emitida" as const, rutaDoc: "recibos-cobro", nombreDoc: "Recibo", asientoDoc: "recibo_cobro" as const }
    : { titulo: "Cuentas corrientes — Proveedores", aging: "Aging de deuda", lista: "Listado de acreedores", entidad: "Proveedor", pendiente: "A pagar", cancelado: "Pagado", doc: "OP", verDoc: "Ver OP", tipoAsiento: "factura_recibida" as const, rutaDoc: "ordenes-pago", nombreDoc: "Orden de pago", asientoDoc: "orden_pago" as const };

  const [datos, setDatos] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);
  const [pestana, setPestana] = useState<"aging" | "lista">("aging");
  const [abierto, setAbierto] = useState<number | null>(null);
  const [buscar, setBuscar] = useState("");
  const [ver, setVer] = useState<"todos" | "pendientes" | "pagados">("todos");
  const [doc, setDoc] = useState<{ id: number; numero: string } | null>(null);
  const [loteModal, setLoteModal] = useState<{ factura: any; lote: any } | null>(null);
  const [fechaPago, setFechaPago] = useState("");
  const [gestion, setGestion] = useState<any>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  const cargar = async () => {
    const r = await fetch(`/api/cuenta-corriente?tipo=${tipo}`);
    if (r.ok) setDatos(await r.json());
    setCargando(false);
  };

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
    if (status === "authenticated" && role === "proveedor") router.push("/portal-proveedor");
    if (status === "authenticated" && role !== "proveedor") cargar();
  }, [status, role]);

  const pedirLote = async (factura: any) => {
    setAviso(null); setFechaPago("");
    const r = await fetch("/api/lotes-pagos/agregar");
    const d = await r.json();
    if (!r.ok) { setAviso({ ok: false, texto: d.error }); return; }
    setLoteModal({ factura, lote: d.lote });
  };

  const agregarALote = async () => {
    const r = await fetch("/api/lotes-pagos/agregar", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ factura_id: loteModal!.factura.id, fecha_pago: fechaPago }),
    });
    const d = await r.json();
    setLoteModal(null);
    setAviso(r.ok ? { ok: true, texto: `Factura agregada al ${d.lote.nombre}${d.creado ? " (lote nuevo)" : ""}.` } : { ok: false, texto: d.error });
    if (r.ok) cargar();
  };

  const nro = (f: any) => `${f.tipo_comprobante} ${f.punto_venta ? String(f.punto_venta).padStart(4, "0") + "-" : ""}${f.numero}`;
  const norm = (s: any) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const coincide = (e: any) => !buscar || norm(`${e.nombre} ${e.cuit}`).includes(norm(buscar)) || e.facturas.some((f: any) => norm(f.numero).includes(norm(buscar)));

  const filas = datos
    .filter(e => (pestana === "aging" ? e.facturas.some((f: any) => f.abierta) : ver === "todos" || e.facturas.some((f: any) => f.abierta === (ver === "pendientes"))))
    .filter(coincide)
    .sort((a, b) => (pestana === "aging" ? b.saldo - a.saldo : 0));
  const total = datos.reduce((s, e) => s + e.saldo, 0);
  const totalUsd = datos.reduce((s, e) => s + e.saldo_usd, 0);
  const usd = (n: number) => `US$ ${n.toLocaleString("es-AR", { minimumFractionDigits: 2 })}`;
  const importe = (n: number, moneda: string) => (moneda === "ARS" ? formatCurrency(n) : usd(n));

  const acciones = (f: any) => (
    <div style={{ display: "flex", gap: "5px", justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap" }}>
      {f.pdf ? (
        <a href={f.pdf} target="_blank" rel="noreferrer" title="Ver PDF del comprobante" style={{ ...btn, background: "#f0f2f5", color: "#374151", textDecoration: "none" }}><Eye size={12} /> PDF</a>
      ) : (
        <span title="Este comprobante no tiene PDF adjunto" style={{ ...btn, background: "transparent", color: "#9ca3af", cursor: "default" }}><EyeOff size={12} /> Sin PDF</span>
      )}
      <VerAsiento tipo={t.tipoAsiento} id={f.id} compacto />
      {f.cancelaciones.map((c: any) => (
        <button key={c.id} onClick={() => setDoc(c)} style={{ ...btn, background: VERDE.texto, color: "white" }} title={`${t.verDoc} ${c.numero}`}>
          {t.verDoc}{f.cancelaciones.length > 1 ? ` ${c.numero}` : ""}
        </button>
      ))}
      {!f.abierta && f.cancelaciones.length === 0 && <span style={{ fontSize: "11px", color: "#6b7280" }}>Sin {t.doc} registrad{esCliente ? "o" : "a"}</span>}
      {esCliente && f.abierta && (
        <button onClick={() => setGestion(f)} style={{ ...btn, background: "#fef3e2", color: "#854F0B" }} title="Gestiones de cobranza">Gestiones</button>
      )}
      {f.abierta && f.lote && <span style={{ fontSize: "11px", color: "#854F0B", fontWeight: 600 }}>En {f.lote}</span>}
      {f.abierta && !f.lote && puedeArmar && f.saldo > 0 && f.estado === "pendiente_pago" && f.nota !== "NO PAGAR" && f.moneda === "ARS" && (
        <button onClick={() => pedirLote(f)} style={{ ...btn, background: ROJO.texto, color: "white" }} title="Agregar al lote de pago"><Plus size={11} /> Lote</button>
      )}
    </div>
  );

  const detalle = (facturas: any[]) => (
    <table className="data-table" style={{ margin: 0, fontSize: "12px" }}>
      <thead>
        <tr>
          <th>Comprobante</th><th>Emisión</th><th>Vencimiento</th>
          <th style={{ textAlign: "right" }}>Importe</th><th style={{ textAlign: "right" }}>{t.cancelado}</th><th style={{ textAlign: "right" }}>Saldo</th>
          <th>Estado</th><th />
        </tr>
      </thead>
      <tbody>
        {facturas.map((f: any) => {
          const c = f.abierta ? ROJO : VERDE;
          return (
            <tr key={f.id} style={{ background: c.fondo }}>
              <td style={{ fontFamily: "monospace", borderLeft: `3px solid ${c.texto}` }}>{nro(f)}</td>
              <td>{formatDate(f.fecha_emision)}</td>
              <td>{f.fecha_vencimiento ? formatDate(f.fecha_vencimiento) : "—"}</td>
              <td style={{ textAlign: "right" }}>{importe(f.total, f.moneda)}</td>
              <td style={{ textAlign: "right", color: "#6b7280" }}>{f.pagado ? importe(f.pagado, f.moneda) : "—"}</td>
              <td style={{ textAlign: "right", fontWeight: 700, color: c.texto }}>{importe(f.saldo, f.moneda)}</td>
              <td style={{ color: c.texto, fontWeight: 600, fontSize: "11px" }}>
                {f.abierta
                  ? f.saldo < 0 ? "Nota de crédito a favor" : f.dias > 0 ? `Vencida ${f.dias} días` : "Pendiente"
                  : f.estado === "nc_aplicada" ? "Aplicada" : `${t.cancelado}${f.fecha_cancelacion ? ` ${formatDate(f.fecha_cancelacion)}` : ""}`}
                {f.credito > 0 && <div style={{ color: "#854F0B" }}>Crédito interno {formatCurrency(f.credito)}</div>}
                {f.abierta && f.nota && !["No Pagado", "pendiente_pago", "cobro_pendiente", "No cobrado", "Cobrado"].includes(f.nota) && <div style={{ color: "#854F0B" }}>{f.nota}</div>}
              </td>
              <td>{acciones(f)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  return (
    <AppLayout>
      <div style={{ background: "white", borderBottom: "0.5px solid rgba(0,0,0,0.10)", padding: "0 28px", height: "56px", display: "flex", alignItems: "center", flexShrink: 0 }}>
        <h1 style={{ fontSize: "16px", fontWeight: 600, margin: 0 }}>{t.titulo}</h1>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "24px 28px" }}>
        <div style={{ display: "flex", borderBottom: "0.5px solid #e5e7eb", marginBottom: "20px" }}>
          {([["aging", t.aging], ["lista", t.lista]] as const).map(([k, label]) => (
            <button key={k} onClick={() => { setPestana(k); setAbierto(null); }} style={{ background: "none", border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: "14px", fontWeight: pestana === k ? 700 : 500, color: pestana === k ? "#111827" : "#6b7280", padding: "10px 20px", borderBottom: pestana === k ? "2px solid #111827" : "2px solid transparent" }}>
              {label}
            </button>
          ))}
        </div>

        {aviso && (
          <div style={{ background: aviso.ok ? "#e6f4f0" : "#f9ece7", color: aviso.ok ? "#0F6E56" : "#993C1D", borderRadius: "8px", padding: "9px 14px", fontSize: "13px", marginBottom: "14px", display: "flex", justifyContent: "space-between" }}>
            <span>{aviso.texto}</span>
            <button onClick={() => setAviso(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "inherit" }}><X size={14} /></button>
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: "10px", marginBottom: "18px" }}>
          <div style={{ background: "white", borderRadius: "10px", padding: "12px 14px", border: "0.5px solid rgba(0,0,0,0.10)" }}>
            <div style={{ fontSize: "11px", color: "#6b7280" }}>{t.pendiente}</div>
            <div style={{ fontSize: "16px", fontWeight: 700 }}>{formatCurrency(total)}</div>
            {totalUsd !== 0 && <div style={{ fontSize: "11px", color: "#6b7280" }}>+ {usd(totalUsd)}</div>}
          </div>
          {TRAMOS.map(c => (
            <div key={c.key} style={{ background: c.bg, borderRadius: "10px", padding: "12px 14px" }}>
              <div style={{ fontSize: "11px", color: c.color }}>{c.label}</div>
              <div style={{ fontSize: "15px", fontWeight: 700, color: c.color }}>{formatCurrency(datos.reduce((s, e) => s + e[c.key], 0))}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", gap: "10px", marginBottom: "12px", flexWrap: "wrap" }}>
          <input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder={`Buscar ${t.entidad.toLowerCase()}, CUIT o número de comprobante...`} style={{ width: "380px", maxWidth: "100%" }} />
          {pestana === "lista" && (
            <select value={ver} onChange={e => setVer(e.target.value as any)} style={{ maxWidth: "220px" }}>
              <option value="todos">Todos los comprobantes</option>
              <option value="pendientes">Solo pendientes</option>
              <option value="pagados">Solo {t.cancelado.toLowerCase()}s</option>
            </select>
          )}
        </div>

        <div style={{ background: "white", borderRadius: "12px", border: "0.5px solid rgba(0,0,0,0.10)", overflowX: "auto" }}>
          {cargando ? (
            <div style={{ padding: "40px", textAlign: "center", color: "#6b7280" }}>Cargando...</div>
          ) : filas.length === 0 ? (
            <div style={{ padding: "48px", textAlign: "center", color: "#9ca3af", fontSize: "14px" }}>
              <Users size={36} color="#e5e7eb" style={{ margin: "0 auto 10px" }} />Sin resultados
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: "24px" }} />
                  <th>{t.entidad}</th>
                  <th style={{ textAlign: "right" }}>Saldo</th>
                  {pestana === "aging" && TRAMOS.map(c => <th key={c.key} style={{ textAlign: "right" }}>{c.label}</th>)}
                  <th style={{ textAlign: "right" }}>Comprobantes</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filas.map(e => {
                  const color = e.facturas.some((f: any) => f.abierta) ? ROJO.texto : VERDE.texto;
                  const visibles = e.facturas
                    .filter((f: any) => (pestana === "aging" ? f.abierta : ver === "todos" || f.abierta === (ver === "pendientes")))
                    .sort((a: any, b: any) => Number(b.abierta) - Number(a.abierta) || String(b.fecha_emision).localeCompare(String(a.fecha_emision)));
                  return (
                    <Fragment key={e.id}>
                      <tr onClick={() => setAbierto(abierto === e.id ? null : e.id)} style={{ cursor: "pointer" }}>
                        <td style={{ borderLeft: `4px solid ${color}` }}>{abierto === e.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                        <td>
                          <div style={{ fontWeight: 600, color }}>{e.nombre}</div>
                          <div style={{ fontSize: "11px", color: "#9ca3af" }}>{e.cuit}</div>
                        </td>
                        <td style={{ textAlign: "right", fontWeight: 700, color }}>
                          {formatCurrency(e.saldo)}
                          {e.saldo_usd !== 0 && <div style={{ fontSize: "11px" }}>+ {usd(e.saldo_usd)}</div>}
                        </td>
                        {pestana === "aging" && TRAMOS.map(c => (
                          <td key={c.key} style={{ textAlign: "right", color: e[c.key] ? c.color : "#d1d5db" }}>{e[c.key] ? formatCurrency(e[c.key]) : "—"}</td>
                        ))}
                        <td style={{ textAlign: "right", color: "#6b7280" }}>{visibles.length}</td>
                        <td style={{ textAlign: "right" }}>
                          {pestana === "aging" && (
                            <button onClick={ev => { ev.stopPropagation(); setPestana("lista"); setVer("todos"); setBuscar(e.nombre); setAbierto(e.id); }} style={{ ...btn, background: "#f0f2f5", color: "#374151" }}>
                              <List size={12} /> CC completa
                            </button>
                          )}
                        </td>
                      </tr>
                      {abierto === e.id && (
                        <tr>
                          <td colSpan={pestana === "aging" ? 10 : 5} style={{ padding: "0 0 0 24px", background: "#f7f8fa" }}>{detalle(visibles)}</td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {doc && (
        <div style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div onClick={() => setDoc(null)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
          <div style={{ position: "relative", background: "white", borderRadius: "14px", padding: "18px", width: "820px", maxWidth: "94vw", height: "88vh", display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: "15px", fontWeight: 700 }}>{t.nombreDoc} {doc.numero}</div>
              <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                <VerAsiento tipo={t.asientoDoc} id={doc.id} compacto />
                <a href={`/api/${t.rutaDoc}/${doc.id}/pdf`} target="_blank" rel="noreferrer" style={{ fontSize: "12px", color: "#185fa5" }}>Abrir PDF en otra pestaña</a>
                <button onClick={() => setDoc(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "#6b7280" }}><X size={18} /></button>
              </div>
            </div>
            <iframe title="PDF" src={`/api/${t.rutaDoc}/${doc.id}/pdf`} style={{ flex: 1, border: "0.5px solid #e5e7eb", borderRadius: "8px" }} />
          </div>
        </div>
      )}

      {gestion && <Gestiones factura={gestion} titulo={nro(gestion)} admin={role === "admin"} onClose={() => setGestion(null)} />}

      {loteModal && (
        <div style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.5)" }}>
          <div style={{ background: "white", borderRadius: "14px", padding: "24px", width: "440px" }}>
            <div style={{ fontSize: "15px", fontWeight: 700, marginBottom: "8px" }}>Agregar al lote de pago</div>
            <div style={{ fontSize: "13px", color: "#6b7280", marginBottom: "14px" }}>{nro(loteModal.factura)} — {formatCurrency(loteModal.factura.saldo)}</div>
            {loteModal.lote ? (
              <div style={{ fontSize: "13px" }}>Se agrega al lote vigente en borrador: <strong>{loteModal.lote.nombre}</strong>.</div>
            ) : (
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 500, marginBottom: "5px" }}>No hay un lote en borrador. Fecha de pago del lote nuevo *</label>
                <input type="date" value={fechaPago} onChange={e => setFechaPago(e.target.value)} />
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "18px" }}>
              <button onClick={() => setLoteModal(null)} style={{ ...btn, background: "white", border: "0.5px solid rgba(0,0,0,0.15)", padding: "8px 16px", fontSize: "13px" }}>Cancelar</button>
              <button onClick={agregarALote} disabled={!loteModal.lote && !fechaPago} style={{ ...btn, background: "#185fa5", color: "white", padding: "8px 16px", fontSize: "13px", opacity: !loteModal.lote && !fechaPago ? 0.5 : 1 }}>Agregar</button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
