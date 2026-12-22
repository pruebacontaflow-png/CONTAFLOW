"use client";

import { useState } from "react";
import { X, Eye, Download } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";

/** Botón que abre las condiciones de un acuerdo comercial, con el documento original si está. */
export function VerAcuerdo({ id, texto = "Ver acuerdo" }: { id: number; texto?: string }) {
  const [a, setA] = useState<any>(null);
  const abrir = async () => {
    const r = await fetch(`/api/acuerdos-comerciales?id=${id}`);
    if (r.ok) setA((await r.json())[0] ?? null);
  };
  const plata = (n: number) => (a.moneda === "USD" ? `US$ ${Number(n).toLocaleString("es-AR", { minimumFractionDigits: 2 })}` : formatCurrency(n));
  const fecha = (iso: string, libre: string) => (iso ? formatDate(iso) : libre || "—");
  const datos: [string, string][] = a ? [
    ["Cliente", a.cliente_nombre || a.cliente_original], ["Contacto", a.contacto], ["Orden de compra", String(a.nro_oc ?? "").replace(/\.0$/, "")],
    ["Vigencia", `${fecha(a.fecha_inicio_iso, a.fecha_inicio)} a ${fecha(a.fecha_fin_iso, a.fecha_fin)}`],
    ["Importe mensual", a.importe_mensual ? plata(a.importe_mensual) : ""], ["Importe total", a.importe_total_acuerdo ? plata(a.importe_total_acuerdo) : ""],
    ["Canje", a.importe_canje ? plata(a.importe_canje) : ""], ["Precio", a.precio_texto], ["Modalidad", a.modalidad],
    ["Forma de pago", a.forma_pago], ["Plazo de pago", a.plazo_pago], ["Comisión", a.comision_pct ? `${a.comision_pct}%` : ""],
    ["Responsable", a.responsable], ["Estado", a.estado],
  ] : [];

  return (
    <>
      <button onClick={e => { e.stopPropagation(); abrir(); }} style={{ display: "inline-flex", alignItems: "center", gap: "4px", background: "var(--color-primary-light)", color: "var(--color-primary-text)", border: "none", borderRadius: "6px", padding: "4px 9px", cursor: "pointer", fontSize: "11px", fontWeight: 600, fontFamily: "inherit", whiteSpace: "nowrap" }}>
        <Eye size={12} /> {texto}
      </button>
      {a && (
        <div style={{ position: "fixed", inset: 0, zIndex: 500, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--color-text)", textAlign: "left" }}>
          <div onClick={() => setA(null)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
          <div style={{ position: "relative", background: "var(--color-card)", borderRadius: "14px", padding: "22px", width: "600px", maxWidth: "94vw", maxHeight: "88vh", overflowY: "auto", whiteSpace: "normal" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", marginBottom: "14px" }}>
              <div style={{ fontSize: "15px", fontWeight: 700 }}>{a.campania || a.descripcion}</div>
              <button onClick={() => setA(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-secondary)" }}><X size={18} /></button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              {datos.filter(([, v]) => v).map(([k, v]) => (
                <div key={k}><div style={{ fontSize: "11px", color: "var(--color-text-secondary)" }}>{k}</div><div style={{ fontSize: "13px" }}>{v}</div></div>
              ))}
            </div>
            {(a.detalle || a.notas) && (
              <>
                <div style={{ fontSize: "12px", fontWeight: 700, margin: "14px 0 6px" }}>Condiciones</div>
                <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: "12px", color: "var(--c-text-2)", margin: 0 }}>{a.detalle || a.notas}</pre>
              </>
            )}
            {a.archivo_word ? (
              <a href={`/api/archivo?path=${encodeURIComponent("datos/2025/comercial/" + a.archivo_word)}`} style={{ display: "inline-flex", gap: "5px", alignItems: "center", marginTop: "14px", fontSize: "13px", color: "var(--color-primary-text)" }}>
                <Download size={13} /> Descargar acuerdo firmado (Word)
              </a>
            ) : <div style={{ marginTop: "14px", fontSize: "12px", color: "var(--c-text-muted)" }}>Sin documento adjunto</div>}
          </div>
        </div>
      )}
    </>
  );
}
