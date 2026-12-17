import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface RegistroARCA {
  linea: number;
  fecha: string;        // YYYY-MM-DD
  tipo: string;
  numero: string;       // normalizado (sin ceros a la izquierda)
  numeroRaw: string;    // tal como viene en el TXT
  cuit: string;         // solo dígitos
  importe: number;
}

interface ParseError {
  linea: number;
  campo: string;
  mensaje: string;
  contenido: string;
}

// ─── Normalizadores ──────────────────────────────────────────────────────────

/** Número ARCA (sin guiones): "00000001289" → "1289" */
function normalizarNumeroARCA(n: string): string {
  return n.replace(/[-\s]/g, "").replace(/^0+/, "") || "0";
}

/**
 * Número del sistema: puede venir como "0001-00001289" o "00001289"
 * Tomamos el ÚLTIMO segmento después del guión (número de comprobante sin PV)
 * "0001-00001289" → "1289"
 * "00001289" → "1289"
 */
function normalizarNumeroSistema(n: string): string {
  const parts = String(n).split("-");
  const lastPart = parts[parts.length - 1].trim();
  return lastPart.replace(/^0+/, "") || "0";
}

// Código ARCA del tipo de comprobante (el TXT trae 1, 3, 6, 11…); se usa en la clave para que una NC no pise a la factura del mismo número
const COD_ARCA: Record<string, string> = {
  "Factura A": "1", "Nota de Débito A": "2", "Nota de Crédito A": "3",
  "Factura B": "6", "Nota de Débito B": "7", "Nota de Crédito B": "8",
  "Factura C": "11", "Nota de Débito C": "12", "Nota de Crédito C": "13",
};
const codTipo = (t: string) => String(Number(String(t).trim()) || "");

function normalizarCuit(c: string): string {
  return c.replace(/[-\s]/g, "");
}

// ─── Parser TXT ARCA (ancho fijo) ─────────────────────────────────────────────
//   Pos 1-8   (idx 0-7)  : Fecha AAAAMMDD
//   Pos 9-10  (idx 8-9)  : Tipo de comprobante
//   Pos 11-21 (idx 10-20): Número de comprobante (11 chars)
//   Pos 30-41 (idx 29-40): CUIT emisor/receptor (12 chars)
//   Pos 42-56 (idx 41-55): Importe total (15 chars, 2 decimales implícitos)

function parseARCA(
  contenido: string
): { registros: RegistroARCA[]; errores: ParseError[] } {
  const lineas = contenido
    .split(/\r?\n/)
    .map((l, i) => ({ texto: l, num: i + 1 }))
    .filter(({ texto }) => texto.trim().length > 0);

  const registros: RegistroARCA[] = [];
  const errores: ParseError[] = [];

  for (const { texto, num } of lineas) {
    // Líneas de encabezado/pie comunes en archivos ARCA (empiezan con "0" o "9")
    const primerChar = texto.charAt(0);
    if (primerChar === "0" && num === 1) continue; // cabecera
    if (primerChar === "9") continue;              // pie de registro

    if (texto.length < 56) {
      errores.push({
        linea: num,
        campo: "longitud",
        mensaje: `La línea tiene ${texto.length} caracteres, se esperan al menos 56.`,
        contenido: texto.substring(0, 60),
      });
      continue;
    }

    // --- Fecha (pos 1-8, idx 0-7) ---
    const fechaRaw = texto.substring(0, 8).trim();
    if (!/^\d{8}$/.test(fechaRaw)) {
      errores.push({
        linea: num,
        campo: "fecha",
        mensaje: `Formato de fecha inválido: "${fechaRaw}" (se esperaba AAAAMMDD).`,
        contenido: texto.substring(0, 30),
      });
      continue;
    }
    const fechaISO = `${fechaRaw.substring(0, 4)}-${fechaRaw.substring(4, 6)}-${fechaRaw.substring(6, 8)}`;

    // --- Tipo comprobante (pos 9-10, idx 8-9) ---
    const tipoRaw = texto.substring(8, 10).trim();
    if (!tipoRaw) {
      errores.push({
        linea: num,
        campo: "tipo",
        mensaje: `Tipo de comprobante vacío en posiciones 9-10.`,
        contenido: texto.substring(0, 30),
      });
      continue;
    }

    // --- Número de comprobante (pos 11-21, idx 10-20) ---
    const numeroRaw = texto.substring(10, 21).trim();
    const numero = normalizarNumeroARCA(numeroRaw);

    // --- CUIT (pos 30-41, idx 29-40) ---
    const cuitRaw = texto.substring(29, 41).trim();
    const cuit = normalizarCuit(cuitRaw);
    if (cuit.length < 10) {
      errores.push({
        linea: num,
        campo: "cuit",
        mensaje: `CUIT inválido en posiciones 30-41: "${cuitRaw}" (${cuit.length} dígitos encontrados).`,
        contenido: texto.substring(0, 50),
      });
      continue;
    }

    // --- Importe (pos 42-56, idx 41-55) — 2 decimales implícitos ---
    const importeRaw = texto.substring(41, 56).trim();
    const importeInt = parseInt(importeRaw.replace(/\D/g, ""), 10);
    if (isNaN(importeInt) || importeRaw === "") {
      errores.push({
        linea: num,
        campo: "importe",
        mensaje: `Importe inválido en posiciones 42-56: "${importeRaw}".`,
        contenido: texto.substring(40, 56),
      });
      continue;
    }
    const importe = importeInt / 100;

    registros.push({
      linea: num,
      fecha: fechaISO,
      tipo: tipoRaw,
      numero,
      numeroRaw,
      cuit,
      importe,
    });
  }

  return { registros, errores };
}

// ─── Handler ──────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const { contenido, modo } = await req.json();

    if (!contenido || typeof contenido !== "string") {
      return NextResponse.json({ error: "Contenido vacío o inválido" }, { status: 400 });
    }
    if (modo !== "compras" && modo !== "ventas") {
      return NextResponse.json({ error: "Modo inválido. Usar 'compras' o 'ventas'" }, { status: 400 });
    }

    const { registros, errores: parseErrors } = parseARCA(contenido);

    if (registros.length === 0 && parseErrors.length === 0) {
      return NextResponse.json({
        error: "El archivo no contiene registros. Verificá que sea un TXT de ARCA en formato de ancho fijo.",
      }, { status: 400 });
    }

    // ── Cruce contra la base de datos ────────────────────────────────────────

    let facturasDB: Record<string, any>[] = [];

    if (modo === "compras") {
      facturasDB = await db.all(`
        SELECT fr.id, fr.tipo_comprobante, fr.numero, fr.fecha_emision,
               fr.importe_total, fr.importe_neto, fr.estado,
               p.cuit as cuit_contraparte, p.razon_social
        FROM facturas_recibidas fr
        JOIN proveedores p ON p.id = fr.proveedor_id
        WHERE fr.estado NOT IN ('anulada','anulada_nc','rechazada')
      `);
    } else {
      facturasDB = await db.all(`
        SELECT fe.id, fe.tipo_comprobante, fe.numero, fe.fecha_emision,
               fe.importe_total, fe.importe_neto, fe.estado,
               c.cuit as cuit_contraparte, c.razon_social
        FROM facturas_emitidas fe
        JOIN clientes c ON c.id = fe.cliente_id
        WHERE fe.estado NOT IN ('anulada','rechazada')
      `);
    }

    // Solo se comparan los comprobantes del rango de fechas del archivo (un TXT de un mes no debe listar el resto del año)
    const fechas = registros.map(r => r.fecha).sort();
    const desde = fechas[0] || "", hasta = fechas[fechas.length - 1] || "";
    facturasDB = facturasDB.filter(f => String(f.fecha_emision) >= desde && String(f.fecha_emision) <= hasta);

    // Clave: contraparte + tipo + número (con el tipo, una NC no pisa a la factura del mismo número)
    const claveDB = (f: Record<string, any>) => {
      const num = normalizarNumeroSistema(String(f.numero || ""));
      const cod = COD_ARCA[String(f.tipo_comprobante)] || "?";
      const cuit = normalizarCuit(String(f.cuit_contraparte || ""));
      return modo === "compras" ? `${cuit}::${cod}::${num}` : `${cod}::${num}`;
    };
    const indexDB = new Map<string, Record<string, any>>();
    const indexSinTipo = new Map<string, Record<string, any>>(); // para tipos sin código ARCA (Invoice exterior, etc.)
    for (const f of facturasDB) {
      indexDB.set(claveDB(f), f);
      const num = normalizarNumeroSistema(String(f.numero || ""));
      const cuit = normalizarCuit(String(f.cuit_contraparte || ""));
      indexSinTipo.set(modo === "compras" ? `${cuit}::${num}` : num, f);
    }

    const conciliadas: any[] = [];
    const soloARCA: any[] = [];
    const idsEncontrados = new Set<number>();

    for (const reg of registros) {
      const cod = codTipo(reg.tipo);
      const clave = modo === "compras" ? `${reg.cuit}::${cod}::${reg.numero}` : `${cod}::${reg.numero}`;
      const claveSin = modo === "compras" ? `${reg.cuit}::${reg.numero}` : reg.numero;
      let match = indexDB.get(clave);
      if (!match) {
        const alt = indexSinTipo.get(claveSin);
        if (alt && !COD_ARCA[String(alt.tipo_comprobante)]) match = alt;
      }
      if (match && !idsEncontrados.has(Number(match.id))) {
        const dif = Math.round((reg.importe - Number(match.importe_total)) * 100) / 100;
        conciliadas.push({ arca: reg, sistema: match, dif_importe: dif });
        idsEncontrados.add(Number(match.id));
      } else {
        soloARCA.push(reg);
      }
    }

    // Facturas del sistema que NO aparecen en ARCA (dentro del rango del archivo)
    const soloSistema = facturasDB.filter(f => !idsEncontrados.has(Number(f.id)));

    // ── Resumen ──────────────────────────────────────────────────────────────

    const sumar = (arr: any[], key: string) =>
      arr.reduce((acc, item) => acc + (Number(item[key]) || 0), 0);

    const resumen = {
      conciliadas: {
        count: conciliadas.length,
        conDiferencia: conciliadas.filter(c => Math.abs(c.dif_importe) > 1).length,
        total: conciliadas.reduce((a, c) => a + c.arca.importe, 0),
      },
      soloARCA: {
        count: soloARCA.length,
        total: soloARCA.reduce((a, r) => a + r.importe, 0),
      },
      soloSistema: {
        count: soloSistema.length,
        total: sumar(soloSistema, "importe_total"),
      },
    };

    // ── Obtener razón social para los registros solo en ARCA ─────────────────

    const enriquecidos: any[] = [];
    for (const reg of soloARCA) {
      let razon_social: string | null = null;
      if (modo === "compras") {
        const prov = await db.get(
          `SELECT razon_social FROM proveedores WHERE replace(replace(cuit,'-',''),' ','') = ?`,
          [reg.cuit]
        );
        razon_social = prov?.razon_social || null;
      }
      enriquecidos.push({ ...reg, razon_social });
    }

    return NextResponse.json({
      parseErrors,
      conciliadas,
      soloARCA: enriquecidos,
      soloSistema,
      resumen,
      modo,
    });
  } catch (error) {
    console.error("Error conciliación ARCA:", error);
    return NextResponse.json({ error: "Error interno al procesar el archivo" }, { status: 500 });
  }
}
