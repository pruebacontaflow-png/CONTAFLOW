"use client";

import { useEffect, useState, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  HardDrive, RefreshCw, Link2, Link2Off, FolderOpen, CheckCircle,
  AlertCircle, Clock, ChevronRight, ChevronLeft, Loader2
} from "lucide-react";

interface DriveStatus {
  conectado: boolean;
  auth_url: string | null;
  carpeta_id: string | null;
  carpeta_nombre: string | null;
  logs: SyncLog[];
}

interface SyncLog {
  id: number;
  fecha: string;
  carpeta_nombre: string;
  archivos_encontrados: number;
  archivos_procesados: number;
  archivos_duplicados: number;
  archivos_error: number;
  duracion_ms: number;
  estado: "ok" | "parcial" | "error";
  iniciado_por: string;
}

interface Folder {
  id: string;
  name: string;
  modifiedTime?: string;
}

export default function ConfiguracionDrivePage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const role = (session?.user as any)?.role;

  const [driveStatus, setDriveStatus] = useState<DriveStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<any>(null);
  const [error, setError] = useState("");

  // Selector de carpeta
  const [folders, setFolders] = useState<Folder[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [folderParentStack, setFolderParentStack] = useState<{ id: string; name: string }[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<Folder | null>(null);
  const [savingFolder, setSavingFolder] = useState(false);
  const [showFolderPicker, setShowFolderPicker] = useState(false);

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch("/api/drive/status");
      const data = await res.json();
      setDriveStatus(data);
    } catch {
      setError("Error al obtener estado de Drive");
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    if (status === "loading") return;
    if (!session) { router.push("/login"); return; }
    fetchStatus();

    // Leer params de URL (resultado del OAuth)
    const params = new URLSearchParams(window.location.search);
    if (params.get("connected") === "1") {
      window.history.replaceState({}, "", "/configuracion-drive");
    }
    if (params.get("error")) {
      setError(`Error al conectar: ${params.get("error")}`);
      window.history.replaceState({}, "", "/configuracion-drive");
    }
  }, [status, session, router, fetchStatus]);

  const loadFolders = async (parentId?: string) => {
    setLoadingFolders(true);
    setFolders([]);
    try {
      const url = parentId ? `/api/drive/folders?parent_id=${parentId}` : "/api/drive/folders";
      const res = await fetch(url);
      const data = await res.json();
      if (Array.isArray(data)) setFolders(data);
      else setError(data.error || "Error al cargar carpetas");
    } catch {
      setError("Error al cargar carpetas de Drive");
    } finally {
      setLoadingFolders(false);
    }
  };

  const openFolderPicker = () => {
    setShowFolderPicker(true);
    setFolderParentStack([]);
    loadFolders();
  };

  const enterFolder = (folder: Folder) => {
    setFolderParentStack(prev => [...prev, { id: folder.id, name: folder.name }]);
    loadFolders(folder.id);
  };

  const goBack = () => {
    const newStack = [...folderParentStack];
    newStack.pop();
    setFolderParentStack(newStack);
    const parentId = newStack.length > 0 ? newStack[newStack.length - 1].id : undefined;
    loadFolders(parentId);
  };

  const selectFolder = (folder: Folder) => {
    setSelectedFolder(folder);
  };

  const saveFolder = async () => {
    if (!selectedFolder) return;
    setSavingFolder(true);
    try {
      const res = await fetch("/api/drive/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ carpeta_id: selectedFolder.id, carpeta_nombre: selectedFolder.name }),
      });
      const data = await res.json();
      if (data.ok) {
        setShowFolderPicker(false);
        setSelectedFolder(null);
        fetchStatus();
      } else {
        setError(data.error || "Error al guardar carpeta");
      }
    } catch {
      setError("Error al guardar carpeta");
    } finally {
      setSavingFolder(false);
    }
  };

  const syncManual = async () => {
    setSyncing(true);
    setSyncResult(null);
    setError("");
    try {
      const res = await fetch("/api/drive/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ solo_nuevos: true }),
      });
      const data = await res.json();
      if (res.ok) {
        setSyncResult(data);
        fetchStatus();
      } else {
        setError(data.error || "Error en la sincronización");
      }
    } catch {
      setError("Error al iniciar sincronización");
    } finally {
      setSyncing(false);
    }
  };

  const disconnect = async () => {
    if (!confirm("¿Desconectar la cuenta de Google Drive?")) return;
    try {
      const res = await fetch("/api/drive/disconnect", { method: "DELETE" });
      const data = await res.json();
      if (data.ok) fetchStatus();
      else setError(data.error || "Error al desconectar");
    } catch {
      setError("Error al desconectar");
    }
  };

  if (status === "loading" || loadingStatus) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "60vh", gap: "12px", color: "var(--color-text-secondary)" }}>
        <Loader2 size={20} className="animate-spin" /> Cargando...
      </div>
    );
  }

  const isAdmin = role === "admin";

  return (
    <div style={{ maxWidth: "800px", margin: "0 auto", padding: "24px 16px" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "24px" }}>
        <HardDrive size={28} color="var(--color-primary-text)" />
        <div>
          <h1 style={{ fontSize: "22px", fontWeight: 700, color: "var(--color-text)", margin: 0 }}>
            Google Drive — Importación Automática
          </h1>
          <p style={{ fontSize: "13px", color: "var(--color-text-secondary)", margin: 0 }}>
            Sincroniza PDFs de facturas desde Drive a ContaFlow
          </p>
        </div>
      </div>

      {error && (
        <div style={{ background: "var(--tint-red)", border: "1px solid var(--c-negative-border)", borderRadius: "8px", padding: "12px 16px", marginBottom: "16px", color: "var(--color-negative-text)", display: "flex", gap: "8px", alignItems: "flex-start" }}>
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: "2px" }} />
          {error}
          <button onClick={() => setError("")} style={{ marginLeft: "auto", color: "var(--color-negative-text)", cursor: "pointer", background: "none", border: "none" }}>✕</button>
        </div>
      )}

      {/* Estado de conexión */}
      <div style={{ background: "var(--color-card)", border: "1px solid var(--c-line)", borderRadius: "10px", padding: "20px", marginBottom: "20px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {driveStatus?.conectado ? (
              <>
                <CheckCircle size={20} color="var(--color-positive-text)" />
                <div>
                  <div style={{ fontWeight: 600, color: "var(--color-text)" }}>Conectado a Google Drive</div>
                  <div style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>info@itclickmedia.com</div>
                </div>
              </>
            ) : (
              <>
                <AlertCircle size={20} color="var(--color-warning-text)" />
                <div>
                  <div style={{ fontWeight: 600, color: "var(--color-text)" }}>Sin conexión a Google Drive</div>
                  <div style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>Conectá para habilitar la importación automática</div>
                </div>
              </>
            )}
          </div>

          {isAdmin && (
            <div style={{ display: "flex", gap: "8px" }}>
              {driveStatus?.conectado ? (
                <button
                  onClick={disconnect}
                  style={{ display: "flex", alignItems: "center", gap: "6px", padding: "8px 14px", background: "var(--color-card)", border: "1px solid var(--c-line)", borderRadius: "6px", cursor: "pointer", fontSize: "13px", color: "var(--color-text-secondary)" }}
                >
                  <Link2Off size={14} /> Desconectar
                </button>
              ) : (
                driveStatus?.auth_url && (
                  <a
                    href={driveStatus.auth_url}
                    style={{ display: "flex", alignItems: "center", gap: "6px", padding: "8px 14px", background: "var(--color-primary)", color: "#fff", borderRadius: "6px", textDecoration: "none", fontSize: "13px", fontWeight: 500 }}
                  >
                    <Link2 size={14} /> Conectar con Google
                  </a>
                )
              )}
            </div>
          )}
        </div>
      </div>

      {driveStatus?.conectado && (
        <>
          {/* Carpeta configurada */}
          <div style={{ background: "var(--color-card)", border: "1px solid var(--c-line)", borderRadius: "10px", padding: "20px", marginBottom: "20px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <FolderOpen size={20} color="var(--color-primary-text)" />
                <div>
                  <div style={{ fontWeight: 600, color: "var(--color-text)" }}>Carpeta de facturas</div>
                  {driveStatus.carpeta_nombre ? (
                    <div style={{ fontSize: "13px", color: "var(--color-text-secondary)" }}>
                      {driveStatus.carpeta_nombre}
                      <span style={{ marginLeft: "8px", fontSize: "11px", background: "var(--tint-green)", color: "var(--color-positive-text)", padding: "1px 6px", borderRadius: "10px" }}>configurada</span>
                    </div>
                  ) : (
                    <div style={{ fontSize: "13px", color: "var(--color-warning-text)" }}>Sin carpeta seleccionada</div>
                  )}
                </div>
              </div>
              {isAdmin && (
                <button
                  onClick={openFolderPicker}
                  style={{ display: "flex", alignItems: "center", gap: "6px", padding: "8px 14px", background: "var(--c-surface)", border: "1px solid var(--c-line)", borderRadius: "6px", cursor: "pointer", fontSize: "13px" }}
                >
                  <FolderOpen size={14} /> {driveStatus.carpeta_nombre ? "Cambiar carpeta" : "Elegir carpeta"}
                </button>
              )}
            </div>

            {/* Picker de carpetas */}
            {showFolderPicker && (
              <div style={{ marginTop: "16px", border: "1px solid var(--c-line)", borderRadius: "8px", overflow: "hidden" }}>
                {/* Breadcrumb */}
                <div style={{ background: "var(--c-surface)", padding: "8px 12px", display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--color-text-secondary)", borderBottom: "1px solid var(--c-line)" }}>
                  <button onClick={() => { setFolderParentStack([]); loadFolders(); }} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-primary-text)", fontSize: "12px" }}>
                    Mi Drive
                  </button>
                  {folderParentStack.map((f, i) => (
                    <span key={f.id} style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <ChevronRight size={12} />
                      <button
                        onClick={() => {
                          const newStack = folderParentStack.slice(0, i + 1);
                          setFolderParentStack(newStack);
                          loadFolders(f.id);
                        }}
                        style={{ background: "none", border: "none", cursor: "pointer", color: i === folderParentStack.length - 1 ? "var(--color-text)" : "var(--color-primary-text)", fontSize: "12px" }}
                      >
                        {f.name}
                      </button>
                    </span>
                  ))}
                </div>

                {/* Lista */}
                <div style={{ maxHeight: "220px", overflowY: "auto" }}>
                  {loadingFolders ? (
                    <div style={{ padding: "20px", textAlign: "center", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
                      <Loader2 size={16} className="animate-spin" /> Cargando carpetas...
                    </div>
                  ) : folders.length === 0 ? (
                    <div style={{ padding: "20px", textAlign: "center", color: "var(--color-text-secondary)", fontSize: "13px" }}>
                      No hay subcarpetas en este nivel
                    </div>
                  ) : (
                    folders.map(folder => (
                      <div
                        key={folder.id}
                        onClick={() => selectFolder(folder)}
                        style={{
                          display: "flex", alignItems: "center", justifyContent: "space-between",
                          padding: "10px 14px", cursor: "pointer",
                          background: selectedFolder?.id === folder.id ? "var(--tint-blue)" : "transparent",
                          borderBottom: "1px solid var(--c-line)",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                          <FolderOpen size={14} color="var(--color-primary-text)" />
                          {folder.name}
                          {selectedFolder?.id === folder.id && <CheckCircle size={14} color="var(--color-positive-text)" />}
                        </div>
                        <button
                          onClick={e => { e.stopPropagation(); enterFolder(folder); }}
                          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-secondary)", display: "flex", alignItems: "center", gap: "2px", fontSize: "11px" }}
                        >
                          Ver dentro <ChevronRight size={12} />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Botones */}
                <div style={{ padding: "10px 14px", background: "var(--c-surface)", borderTop: "1px solid var(--c-line)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", gap: "8px" }}>
                    {folderParentStack.length > 0 && (
                      <button
                        onClick={goBack}
                        style={{ display: "flex", alignItems: "center", gap: "4px", padding: "6px 12px", background: "var(--color-card)", border: "1px solid var(--c-line)", borderRadius: "6px", cursor: "pointer", fontSize: "12px" }}
                      >
                        <ChevronLeft size={12} /> Atrás
                      </button>
                    )}
                    <button
                      onClick={() => { setShowFolderPicker(false); setSelectedFolder(null); }}
                      style={{ padding: "6px 12px", background: "var(--color-card)", border: "1px solid var(--c-line)", borderRadius: "6px", cursor: "pointer", fontSize: "12px", color: "var(--color-text-secondary)" }}
                    >
                      Cancelar
                    </button>
                  </div>
                  <button
                    onClick={saveFolder}
                    disabled={!selectedFolder || savingFolder}
                    style={{
                      display: "flex", alignItems: "center", gap: "6px",
                      padding: "6px 14px", background: selectedFolder ? "var(--color-primary)" : "var(--c-text-muted)",
                      color: "#fff", border: "none", borderRadius: "6px", cursor: selectedFolder ? "pointer" : "not-allowed", fontSize: "12px"
                    }}
                  >
                    {savingFolder ? <Loader2 size={12} className="animate-spin" /> : null}
                    Usar esta carpeta
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Sincronización manual */}
          <div style={{ background: "var(--color-card)", border: "1px solid var(--c-line)", borderRadius: "10px", padding: "20px", marginBottom: "20px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
              <div>
                <div style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: "4px" }}>Sincronización manual</div>
                <div style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>
                  Importa solo archivos nuevos desde la última sincronización exitosa.
                  La sincronización automática corre cada 10 minutos con el script <code style={{ background: "var(--c-surface-2)", padding: "0 4px", borderRadius: "3px" }}>npm run drive-sync</code>.
                </div>
              </div>
              <button
                onClick={syncManual}
                disabled={syncing || !driveStatus.carpeta_id}
                style={{
                  display: "flex", alignItems: "center", gap: "6px",
                  padding: "10px 18px",
                  background: driveStatus.carpeta_id ? "var(--color-primary)" : "var(--c-text-muted)",
                  color: "#fff", border: "none", borderRadius: "6px",
                  cursor: driveStatus.carpeta_id ? "pointer" : "not-allowed",
                  fontSize: "14px", fontWeight: 500,
                }}
              >
                {syncing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                {syncing ? "Sincronizando..." : "Sincronizar ahora"}
              </button>
            </div>

            {syncResult && (
              <div style={{ marginTop: "14px", background: "var(--tint-green)", border: "1px solid var(--c-positive-border)", borderRadius: "8px", padding: "14px" }}>
                <div style={{ fontWeight: 600, color: "var(--color-positive-text)", marginBottom: "8px", display: "flex", alignItems: "center", gap: "6px" }}>
                  <CheckCircle size={15} /> Sincronización completada
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "12px", fontSize: "13px" }}>
                  {[
                    { label: "Encontrados", value: syncResult.encontrados, color: "var(--color-primary-text)" },
                    { label: "Procesados", value: syncResult.procesados, color: "var(--color-positive-text)" },
                    { label: "Duplicados", value: syncResult.duplicados, color: "var(--color-warning-text)" },
                    { label: "Errores", value: syncResult.errores, color: "var(--color-negative-text)" },
                  ].map(item => (
                    <div key={item.label} style={{ textAlign: "center" }}>
                      <div style={{ fontSize: "22px", fontWeight: 700, color: item.color }}>{item.value}</div>
                      <div style={{ color: "var(--color-text-secondary)" }}>{item.label}</div>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: "8px", fontSize: "12px", color: "var(--color-text-secondary)" }}>
                  Duración: {(syncResult.duracion_ms / 1000).toFixed(1)}s
                </div>
              </div>
            )}
          </div>

          {/* Historial de sincronizaciones */}
          <div style={{ background: "var(--color-card)", border: "1px solid var(--c-line)", borderRadius: "10px", padding: "20px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
              <Clock size={16} color="var(--color-primary-text)" />
              <h2 style={{ fontSize: "15px", fontWeight: 600, color: "var(--color-text)", margin: 0 }}>Historial de sincronizaciones</h2>
            </div>

            {driveStatus.logs.length === 0 ? (
              <div style={{ textAlign: "center", padding: "24px", color: "var(--c-text-muted)", fontSize: "13px" }}>
                Sin sincronizaciones todavía
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                  <thead>
                    <tr style={{ background: "var(--c-surface)" }}>
                      {["Fecha", "Carpeta", "Encontrados", "Procesados", "Dup.", "Errores", "Tiempo", "Estado", "Por"].map(h => (
                        <th key={h} style={{ padding: "8px 10px", textAlign: "left", color: "var(--color-text-secondary)", fontWeight: 500, borderBottom: "1px solid var(--c-line)", whiteSpace: "nowrap" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {driveStatus.logs.map(log => (
                      <tr key={log.id} style={{ borderBottom: "1px solid var(--c-line)" }}>
                        <td style={{ padding: "8px 10px", whiteSpace: "nowrap", color: "var(--c-text-2)" }}>
                          {new Date(log.fecha).toLocaleString("es-AR")}
                        </td>
                        <td style={{ padding: "8px 10px", color: "var(--c-text-2)", maxWidth: "160px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{log.carpeta_nombre}</td>
                        <td style={{ padding: "8px 10px", textAlign: "center", color: "var(--c-text-2)" }}>{log.archivos_encontrados}</td>
                        <td style={{ padding: "8px 10px", textAlign: "center", color: "var(--color-positive-text)", fontWeight: 500 }}>{log.archivos_procesados}</td>
                        <td style={{ padding: "8px 10px", textAlign: "center", color: "var(--color-warning-text)" }}>{log.archivos_duplicados}</td>
                        <td style={{ padding: "8px 10px", textAlign: "center", color: log.archivos_error > 0 ? "var(--color-negative-text)" : "var(--color-text-secondary)" }}>{log.archivos_error}</td>
                        <td style={{ padding: "8px 10px", color: "var(--color-text-secondary)" }}>{(log.duracion_ms / 1000).toFixed(1)}s</td>
                        <td style={{ padding: "8px 10px" }}>
                          <span style={{
                            padding: "2px 8px", borderRadius: "10px", fontSize: "11px", fontWeight: 500,
                            background: log.estado === "ok" ? "var(--tint-green)" : log.estado === "parcial" ? "var(--color-warning-light)" : "var(--tint-red)",
                            color: log.estado === "ok" ? "var(--color-positive-text)" : log.estado === "parcial" ? "var(--color-warning-text)" : "var(--color-negative-text)",
                          }}>
                            {log.estado}
                          </span>
                        </td>
                        <td style={{ padding: "8px 10px", color: "var(--color-text-secondary)" }}>{log.iniciado_por}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
