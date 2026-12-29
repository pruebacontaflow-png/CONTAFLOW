"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ChevronRight, Home } from "lucide-react";
import { NAV_GROUPS } from "./Sidebar";

/**
 * Migas de pan comunes a todo el sistema: Inicio › Sección › Pantalla (› Detalle).
 * Se arman con el mismo menú de la barra lateral. En las pantallas de detalle (por ejemplo, el detalle de un extracto)
 * suma el botón "Volver a …" que lleva a la lista de la que se viene.
 */
export function Breadcrumb() {
  const pathname = usePathname() || "";

  let grupo: (typeof NAV_GROUPS)[number] | null = null;
  let item: (typeof NAV_GROUPS)[number]["items"][number] | null = null;
  for (const g of NAV_GROUPS) {
    for (const it of g.items) {
      const coincide = pathname === it.href || pathname.startsWith(it.href + "/");
      if (coincide && (!item || it.href.length > item.href.length)) { grupo = g; item = it; }
    }
  }
  // Dashboard = Inicio: no hace falta migas. Pantallas fuera del menú: solo el acceso a Inicio.
  if (item && item.href === "/dashboard") return null;

  const esDetalle = !!item && pathname !== item.href;

  const sep = <ChevronRight size={12} style={{ flexShrink: 0, opacity: 0.6 }} />;
  const link: React.CSSProperties = { color: "var(--color-text-secondary)", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "4px" };

  return (
    <nav aria-label="Ruta de navegación" style={{
      display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap",
      padding: "7px 28px", minHeight: "34px", fontSize: "12px",
      background: "var(--color-card)", borderBottom: "0.5px solid var(--color-border)", color: "var(--color-text-secondary)",
    }}>
      <Link href="/dashboard" style={link} title="Ir al inicio"><Home size={13} /> Inicio</Link>
      {grupo && <>{sep}<span>{grupo.label}</span></>}
      {item && <>{sep}{esDetalle
        ? <Link href={item.href} style={link}>{item.label}</Link>
        : <span style={{ color: "var(--color-text)", fontWeight: 600 }} aria-current="page">{item.label}</span>}</>}
      {esDetalle && <>{sep}<span style={{ color: "var(--color-text)", fontWeight: 600 }} aria-current="page">Detalle</span></>}
      {esDetalle && item && (
        <Link href={item.href} style={{ ...link, marginLeft: "auto", fontWeight: 600, color: "var(--color-primary-text)" }}>
          <ArrowLeft size={13} /> Volver a {item.label.charAt(0).toLowerCase() + item.label.slice(1)}
        </Link>
      )}
    </nav>
  );
}
