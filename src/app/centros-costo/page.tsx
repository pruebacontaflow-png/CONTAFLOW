"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { AppLayout } from "@/components/AppLayout";
import { formatCurrency } from "@/lib/utils";

const caja: React.CSSProperties = { background: "var(--color-card)", border: "0.5px solid var(--color-border)", borderRadius: 12 };

/** Maestro de centros de costo: alta, baja y modificación. Se cargó con los que ya figuraban en las facturas recibidas. */
export default function CentrosCostoPage() {
  const { data: session } = useSession();
  const admin = (session?.user as any)?.role === "admin";
  const [d, setD] = useState<any>(null);
  const [nuevo, setNuevo] = useState("");
  const [editando, setEditando] = useState<{ id: number; nombre: string } | null>(null);
  const [msg, setMsg] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [verBajas, setVerBajas] = useState(false);

  const cargar = useCallback(() => fetch("/api/centros-costo").then(r => (r.ok ? r.json() : null)).then(setD), []);
  useEffect(() => { cargar(); }, [cargar]);

  const llamar = async (url: string, method: string, body?: any) => {
    setMsg(null);
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg({ tipo: "error", texto: j.error || "No se pudo completar la acción" }); return false; }
    if (j.mensaje) setMsg({ tipo: "ok", texto: j.mensaje });
    await cargar();
    return true;
  };

  const alta = async () => {
    if (await llamar("/api/centros-costo", "POST", { nombre: nuevo })) { setNuevo(""); setMsg({ tipo: "ok", texto: "Centro de costo agregado" }); }
  };
  const guardarNombre = async () => {
    if (!editando) return;
    if (await llamar(`/api/centros-costo/${editando.id}`, "PUT", { nombre: editando.nombre })) { setEditando(null); setMsg({ tipo: "ok", texto: "Nombre actualizado en el maestro, en las facturas y en los proveedores" }); }
  };

  const centros: any[] = (d?.centros ?? []).filter((c: any) => verBajas || c.activo);
  const bajas = (d?.centros ?? []).filter((c: any) => !c.activo).length;

  return (
    <AppLayout>
      <div style={{ padding: 24, maxWidth: 1000 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, margin: "0 0 4px" }}>Centros de costo</h1>
        <p style={{ fontSize: 13, color: "var(--color-text-secondary)", margin: "0 0 16px" }}>
          Maestro de centros de costo. Se cargó con los que ya figuraban en las facturas recibidas. Cada proveedor puede tener uno por defecto
          (se elige en el maestro de proveedores) que se completa solo al cargar su factura, a mano o automáticamente, y se puede cambiar.
          Los reportes (Facturas recibidas, P&amp;L y Presupuesto) se filtran por centro de costo.
        </p>

        {msg && <div role="status" style={{ marginBottom: 12, fontSize: 13, color: msg.tipo === "error" ? "var(--color-negative-text)" : "var(--color-positive-text)" }}>{msg.texto}</div>}

        {admin && (
          <div style={{ ...caja, padding: 14, marginBottom: 16, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <label htmlFor="cc-nuevo" style={{ fontSize: 13, fontWeight: 600 }}>Nuevo centro de costo</label>
            <input id="cc-nuevo" value={nuevo} onChange={e => setNuevo(e.target.value)} onKeyDown={e => e.key === "Enter" && nuevo.trim() && alta()} placeholder="Nombre" style={{ width: 280 }} maxLength={80} />
            <button className="btn-primary" disabled={!nuevo.trim()} onClick={alta}>Agregar</button>
          </div>
        )}

        {!d ? <div style={{ color: "var(--color-text-secondary)" }}>Cargando…</div> : (
          <div style={{ ...caja, overflowX: "auto" }}>
            <table className="data-table">
              <thead><tr><th>Centro de costo</th><th style={{ textAlign: "right" }}>Facturas</th><th style={{ textAlign: "right" }}>Total facturado</th><th style={{ textAlign: "right" }}>Proveedores (por defecto)</th><th>Estado</th>{admin && <th></th>}</tr></thead>
              <tbody>
                {centros.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", padding: 24, color: "var(--c-text-muted)" }}>No hay centros de costo cargados</td></tr>}
                {centros.map((c: any) => (
                  <tr key={c.id} style={c.activo ? undefined : { opacity: 0.6 }}>
                    <td>
                      {editando?.id === c.id ? (
                        <span style={{ display: "inline-flex", gap: 6 }}>
                          <input aria-label="Nombre del centro de costo" value={editando?.nombre ?? ""} onChange={e => setEditando({ id: c.id, nombre: e.target.value })} onKeyDown={e => e.key === "Enter" && guardarNombre()} style={{ width: 240 }} maxLength={80} autoFocus />
                          <button className="btn-primary" onClick={guardarNombre}>Guardar</button>
                          <button className="btn-secondary" onClick={() => setEditando(null)}>Cancelar</button>
                        </span>
                      ) : <strong style={{ fontWeight: 600 }}>{c.nombre}</strong>}
                    </td>
                    <td style={{ textAlign: "right" }}>{c.facturas}</td>
                    <td style={{ textAlign: "right" }}>{c.facturas ? formatCurrency(c.total) : "—"}</td>
                    <td style={{ textAlign: "right" }}>{c.proveedores}</td>
                    <td>{c.activo ? "Activo" : "De baja"}</td>
                    {admin && (
                      <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                        {editando?.id !== c.id && <button className="btn-secondary" style={{ marginRight: 6 }} onClick={() => setEditando({ id: c.id, nombre: c.nombre })}>Cambiar nombre</button>}
                        {c.activo
                          ? <button className="btn-secondary" style={{ marginRight: 6 }} onClick={() => llamar(`/api/centros-costo/${c.id}`, "PUT", { activo: false })}>Dar de baja</button>
                          : <button className="btn-secondary" style={{ marginRight: 6 }} onClick={() => llamar(`/api/centros-costo/${c.id}`, "PUT", { activo: true })}>Reactivar</button>}
                        <button className="btn-secondary" onClick={() => {
                          const usado = c.facturas || c.proveedores;
                          if (confirm(usado ? `"${c.nombre}" se usa en ${c.facturas} facturas y ${c.proveedores} proveedores: no se borra, queda dado de baja. ¿Continuar?` : `¿Eliminar "${c.nombre}"?`)) llamar(`/api/centros-costo/${c.id}`, "DELETE");
                        }}>Eliminar</button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td style={{ fontStyle: "italic" }}>Facturas sin centro de costo</td><td style={{ textAlign: "right" }}>{d.sinCentro}</td><td colSpan={admin ? 4 : 3}></td></tr>
              </tfoot>
            </table>
          </div>
        )}
        {bajas > 0 && <label style={{ display: "inline-flex", gap: 6, marginTop: 10, fontSize: 13 }}><input type="checkbox" checked={verBajas} onChange={e => setVerBajas(e.target.checked)} style={{ width: "auto" }} />Ver también los dados de baja ({bajas})</label>}
        {(d?.fueraDelMaestro?.length ?? 0) > 0 && (
          <div style={{ ...caja, marginTop: 16, padding: 14, fontSize: 13 }}>
            <strong>Centros que figuran en facturas pero no están en el maestro:</strong>{" "}
            {d.fueraDelMaestro.map((f: any) => `${f.nombre} (${f.facturas})`).join(", ")}.
            {admin && <> Agregalos arriba para poder elegirlos.</>}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
