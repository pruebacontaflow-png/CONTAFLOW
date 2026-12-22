"use client";

import { X, FileText, Download } from "lucide-react";

interface PDFViewerModalProps {
  filename: string;
  titulo: string;
  onClose: () => void;
}

export function PDFViewerModal({ filename, titulo, onClose }: PDFViewerModalProps) {
  const pdfUrl = `/api/pdf/${filename.replace(/^facturas-pdf\//, "").split("/").map(encodeURIComponent).join("/")}`;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 500,
        display: "flex",
        alignItems: "stretch",
        justifyContent: "center",
        background: "rgba(0,0,0,0.65)",
        padding: "20px",
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        style={{
          background: "var(--color-card)",
          borderRadius: "12px",
          width: "100%",
          maxWidth: "900px",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "16px 20px",
            borderBottom: "0.5px solid var(--color-border)",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                background: "var(--color-primary-light)",
                borderRadius: "8px",
                width: "34px",
                height: "34px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <FileText size={18} color="var(--color-primary-text)" />
            </div>
            <div>
              <div style={{ fontWeight: "600", fontSize: "14px", color: "var(--color-text)" }}>
                {titulo}
              </div>
              <div style={{ fontSize: "11px", color: "var(--c-text-muted)" }}>{filename}</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <a
              href={pdfUrl}
              download={filename}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                background: "var(--c-surface)",
                border: "0.5px solid var(--color-border-strong)",
                borderRadius: "7px",
                padding: "6px 12px",
                fontSize: "12px",
                color: "var(--c-text-2)",
                textDecoration: "none",
                fontWeight: "500",
              }}
            >
              <Download size={13} /> Descargar
            </a>
            <button
              onClick={onClose}
              style={{
                background: "var(--c-surface)",
                border: "0.5px solid var(--color-border-strong)",
                borderRadius: "7px",
                width: "32px",
                height: "32px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                color: "var(--color-text-secondary)",
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* PDF embed */}
        <div style={{ flex: 1, minHeight: 0 }}>
          <iframe
            src={pdfUrl}
            style={{
              width: "100%",
              height: "100%",
              minHeight: "520px",
              border: "none",
            }}
            title={titulo}
          />
        </div>
      </div>
    </div>
  );
}
