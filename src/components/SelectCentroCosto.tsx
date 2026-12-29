"use client";

import { useEffect, useState } from "react";

export const SIN_CENTRO = "__sin__";

/** Centros de costo activos del maestro (se piden una vez por pantalla). */
export function useCentrosCosto() {
  const [centros, setCentros] = useState<string[]>([]);
  useEffect(() => {
    fetch("/api/centros-costo?activos=1").then(r => (r.ok ? r.json() : null)).then(d => setCentros((d?.centros ?? []).map((c: any) => String(c.nombre))));
  }, []);
  return centros;
}

/**
 * Selector de centro de costo.
 *  - modo "filtro": primera opción "Todos los centros" y la opción "Sin centro de costo".
 *  - modo "dato": primera opción "Sin centro de costo" (vacío).
 * Si el valor actual ya no está en el maestro (centro dado de baja o con otra grafía) se conserva como opción para no perderlo.
 */
export function SelectCentroCosto({ value, onChange, modo = "filtro", style, id }: {
  value: string; onChange: (v: string) => void; modo?: "filtro" | "dato"; style?: React.CSSProperties; id?: string;
}) {
  const centros = useCentrosCosto();
  const fuera = value && value !== SIN_CENTRO && !centros.some(c => c.toLowerCase() === value.toLowerCase());
  return (
    <select id={id} aria-label="Centro de costo" value={value} onChange={e => onChange(e.target.value)} style={style}>
      {modo === "filtro" ? <option value="">Todos los centros de costo</option> : <option value="">Sin centro de costo</option>}
      {modo === "filtro" && <option value={SIN_CENTRO}>Sin centro de costo</option>}
      {fuera && <option value={value}>{value}</option>}
      {centros.map(c => <option key={c} value={c}>{c}</option>)}
    </select>
  );
}
