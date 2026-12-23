"use client";

import { useState } from "react";
import { BookOpen, X } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";

/** Botón "Ver asiento": muestra los asientos del comprobante (incluidos los reversados y sus reversos). */
export function VerAsiento({ tipo, id, compacto = false, soloTipo }: { tipo: string; id: number; compacto?: boolean; soloTipo?: string }) {
  const [abierto, setAbierto] = useState(false);
  const [asientos, setAsientos] = useState<any[] | null>(null);
  const [error, setError] = useState("");

  const abrir = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setAbierto(true); setAsientos(null); setError("");
    const r = await fetch(`/api/asientos/por-referencia?tipo=${tipo}&id=${id}${soloTipo ? `&asiento_tipo=${soloTipo}` : ""}`);
    if (r.ok) setAsientos(await r.json()); else setError("No se pudo leer el asiento");
  };

  return (
    <>
      <button type="button" onClick={abrir} title="Ver asiento contable"
        style={{ display: "inline-flex", alignItems: "center", gap: "3px", height: "26px", padding: "0 7px", borderRadius: "6px", border: "0.5px solid var(--c-line)", background: "var(--color-card)", color: "var(--color-primary-text)", fontSize: "11px", fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
        <BookOpen size={12} /> {compacto ? "Asiento" : "Ver asiento"}
      </button>
      {abierto && (
        <div onClick={e => e.stopPropagation()} style={{ position: "fixed", inset: 0, zIndex: 500, display: "flex", alignItems: "center", justifyContent: "center", cursor: "default", textAlign: "left", whiteSpace: "normal" }}>
          <div onClick={() => setAbierto(false)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
          <div style={{ position: "relative", background: "var(--color-card)", borderRadius: "14px", padding: "22px 24px", width: "640px", maxWidth: "94vw", maxHeight: "85vh", overflowY: "auto", color: "var(--color-text)", fontWeight: 400 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <div style={{ fontSize: "15px", fontWeight: 700 }}>Asiento contable</div>
              <button type="button" onClick={() => setAbierto(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-secondary)" }}><X size={18} /></button>
            </div>
            {error && <div style={{ color: "var(--color-negative-text)", fontSize: "13px" }}>{error}</div>}
            {!error && asientos === null && <div style={{ color: "var(--color-text-secondary)", fontSize: "13px" }}>Cargando…</div>}
            {asientos?.length === 0 && (
              <div style={{ background: "var(--color-warning-light)", color: "var(--color-warning-text)", borderRadius: "8px", padding: "12px 14px", fontSize: "13px" }}>
                Este comprobante no tiene asiento contable. Revisá que el proveedor o la línea tengan cuenta contable asignada y que el período no esté cerrado.
              </div>
            )}
            {asientos?.map(a => (
              <div key={a.id} style={{ marginBottom: "14px", opacity: a.reversado_por || a.reversa_de ? 0.75 : 1 }}>
                <div style={{ display: "flex", gap: "8px", alignItems: "baseline", flexWrap: "wrap", fontSize: "12px", marginBottom: "4px" }}>
                  <strong>#{a.id} · {formatDate(a.fecha)}</strong>
                  <span>{a.descripcion}</span>
                  <span style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase", borderRadius: "10px", padding: "1px 7px", background: a.reversa_de ? "var(--color-negative-light)" : a.reversado_por ? "var(--c-surface-2)" : "var(--color-positive-light)", color: a.reversa_de ? "var(--color-negative-text)" : a.reversado_por ? "var(--color-text-secondary)" : "var(--color-positive-text)" }}>
                    {a.reversa_de ? `Reverso del #${a.reversa_de}` : a.reversado_por ? `Reversado por #${a.reversado_por}` : `Vigente · ${a.estado}`}
                  </span>
                </div>
                <table className="data-table" style={{ fontSize: "12px" }}>
                  <thead><tr><th>Cuenta</th><th style={{ textAlign: "right" }}>Debe</th><th style={{ textAlign: "right" }}>Haber</th></tr></thead>
                  <tbody>
                    {a.lineas.map((l: any, i: number) => (
                      <tr key={i}>
                        <td style={{ paddingLeft: l.haber ? "28px" : undefined }}>{l.codigo} · {l.cuenta}</td>
                        <td style={{ textAlign: "right" }}>{l.debe ? formatCurrency(l.debe) : ""}</td>
                        <td style={{ textAlign: "right" }}>{l.haber ? formatCurrency(l.haber) : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
