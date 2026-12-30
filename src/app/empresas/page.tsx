"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";

type Emp = { id: number; nombre: string; cuit: string; activa: number; creada_en: string };
type Usr = { id: number; username: string; rol: string; acceso: number };

/** Configuración → Empresas (solo administrador): alta de empresas y a qué empresas entra cada usuario. */
export default function EmpresasPage() {
  const [empresas, setEmpresas] = useState<Emp[]>([]);
  const [activa, setActiva] = useState<number>(1);
  const [nombre, setNombre] = useState("");
  const [cuit, setCuit] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [abierta, setAbierta] = useState<number | null>(null);
  const [usuarios, setUsuarios] = useState<Usr[]>([]);

  const cargar = useCallback(() => {
    fetch("/api/empresas?todas=1", { cache: "no-store" }).then(r => (r.ok ? r.json() : null)).then(d => { if (d) { setEmpresas(d.empresas); setActiva(d.activa); } });
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  async function crear(e: React.FormEvent) {
    e.preventDefault(); setError(""); setMensaje("");
    const r = await fetch("/api/empresas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombre, cuit }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setError(d.error || "No se pudo crear la empresa"); return; }
    setMensaje("Empresa creada con su base y su carpeta propias. Ya tenés acceso: elegila en el selector de arriba del menú (puede que tengas que volver a entrar para verla)."); setNombre(""); setCuit(""); cargar();
  }
  async function verAcceso(id: number) {
    if (abierta === id) { setAbierta(null); return; }
    const r = await fetch(`/api/empresas/${id}/acceso`, { cache: "no-store" });
    const d = await r.json();
    setUsuarios(d.usuarios ?? []); setAbierta(id);
  }
  async function guardarAcceso(id: number) {
    setError(""); setMensaje("");
    const r = await fetch(`/api/empresas/${id}/acceso`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usuario_ids: usuarios.filter(u => u.acceso).map(u => u.id) }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setError(d.error || "No se pudo guardar"); return; }
    setMensaje("Accesos guardados. Cada usuario los ve la próxima vez que cambia de empresa o vuelve a entrar.");
  }
  async function estado(id: number, activa: boolean) {
    setError("");
    const r = await fetch(`/api/empresas/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ activa }) });
    if (!r.ok) setError((await r.json().catch(() => ({}))).error || "No se pudo cambiar"); else cargar();
  }
  async function eliminar(e: Emp) {
    if (!window.confirm(`¿Eliminar la empresa «${e.nombre}»? Solo se puede si no tiene ningún movimiento. Se borra su base y su carpeta de archivos.`)) return;
    setError("");
    const r = await fetch(`/api/empresas/${e.id}`, { method: "DELETE" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) setError(d.error || "No se pudo eliminar");
    else { setMensaje(d.carpetaBorrada ? "Empresa eliminada." : "Empresa eliminada. Ya no se puede abrir; sus archivos vacíos se terminan de borrar la próxima vez que se reinicie la aplicación."); cargar(); }
  }

  const box: React.CSSProperties = { background: "var(--color-card)", border: "0.5px solid var(--color-border)", borderRadius: 12, padding: 18, marginBottom: 18 };
  return (
    <AppLayout>
      <div style={{ background: "var(--color-card)", borderBottom: "0.5px solid var(--color-border)", padding: "0 28px", height: 56, display: "flex", alignItems: "center", flexShrink: 0 }}>
        <div style={{ fontSize: 16, fontWeight: 600 }}>Empresas</div>
      </div>
      <div style={{ padding: "24px 28px", overflow: "auto", maxWidth: 900 }}>
        <p style={{ fontSize: 13, color: "var(--color-text-secondary)", marginTop: 0 }}>
          Cada empresa tiene su propia base de datos y su propia carpeta de archivos (facturas, PDF, Drive, configuración): no ve nada de las otras. Los usuarios son los mismos para todo el sistema y se les asignan las empresas a las que entran.
          La empresa 1 es IT Click Video S.A. con todos sus datos.
        </p>
        {mensaje && <div role="status" style={{ ...box, color: "var(--color-positive-text)", padding: 12, fontSize: 13 }}>{mensaje}</div>}
        {error && <div role="alert" style={{ ...box, color: "var(--color-negative-text)", padding: 12, fontSize: 13 }}>{error}</div>}
        <div style={box}>
          <div style={{ fontWeight: 600, marginBottom: 10 }}>Nueva empresa</div>
          <form onSubmit={crear} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
            <label style={{ fontSize: 12, flex: "2 1 260px" }}>Razón social<input value={nombre} onChange={e => setNombre(e.target.value)} required /></label>
            <label style={{ fontSize: 12, flex: "1 1 160px" }}>CUIT<input value={cuit} onChange={e => setCuit(e.target.value)} placeholder="30-12345678-9" required /></label>
            <button className="btn-primary" type="submit">Crear empresa</button>
          </form>
        </div>
        <div style={box}>
          <table className="data-table">
            <thead><tr><th>N°</th><th>Razón social</th><th>CUIT</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {empresas.map(e => (
                <Fragment key={e.id}>
                  <tr>
                    <td>{e.id}</td><td style={{ fontWeight: 600 }}>{e.nombre}{e.id === activa ? " · (activa)" : ""}</td><td>{e.cuit}</td>
                    <td>{e.activa ? "Activa" : "Desactivada"}</td>
                    <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                      <button type="button" onClick={() => verAcceso(e.id)} style={{ marginRight: 8 }}>Usuarios con acceso</button>
                      {e.id !== 1 && <button type="button" onClick={() => estado(e.id, !e.activa)} style={{ marginRight: 8 }}>{e.activa ? "Desactivar" : "Activar"}</button>}
                      {e.id !== 1 && <button type="button" onClick={() => eliminar(e)}>Eliminar (si está vacía)</button>}
                    </td>
                  </tr>
                  {abierta === e.id && (
                    <tr><td colSpan={5} style={{ background: "var(--c-surface)" }}>
                      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
                        {usuarios.map(u => (
                          <label key={u.id} style={{ fontSize: 13, display: "flex", gap: 6, alignItems: "center" }}>
                            <input type="checkbox" style={{ width: "auto" }} checked={!!u.acceso} onChange={ev => setUsuarios(us => us.map(x => x.id === u.id ? { ...x, acceso: ev.target.checked ? 1 : 0 } : x))} />
                            {u.username} <span style={{ color: "var(--color-text-secondary)" }}>({u.rol})</span>
                          </label>
                        ))}
                        <button className="btn-primary" type="button" onClick={() => guardarAcceso(e.id)}>Guardar accesos</button>
                      </div>
                    </td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  );
}
