import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { checkPeriodoCerrado } from "@/lib/periodos";
import { asientoCompra } from "@/lib/asientos-auto";
import { centroPorDefecto, filtroCentro } from "@/lib/centros-costo";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin", "contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  try {
    const { searchParams } = new URL(req.url);
    const search      = searchParams.get("search")      || "";
    const estado      = searchParams.get("estado")      || "";
    const proveedor_id = searchParams.get("proveedor_id") || "";

    let sql = `SELECT fr.*, COALESCE(p.razon_social, 'INTERNO') as proveedor_nombre, p.cuit as proveedor_cuit
               FROM facturas_recibidas fr LEFT JOIN proveedores p ON p.id = fr.proveedor_id
               WHERE (COALESCE(p.razon_social,'') LIKE ? OR fr.numero LIKE ? OR fr.concepto LIKE ?)`;
    const args: any[] = [`%${search}%`, `%${search}%`, `%${search}%`];

    if (estado)       { sql += ` AND fr.estado = ?`;        args.push(estado); }
    if (proveedor_id) { sql += ` AND fr.proveedor_id = ?`;  args.push(proveedor_id); }
    // Centro de costo (sin distinguir mayúsculas); "__sin__" = facturas sin centro
    const fc = filtroCentro("fr", searchParams.get("centro_costo") || "");
    sql += fc.sql; args.push(...fc.args);
    if (searchParams.get("vencida") === "1") {
      sql += ` AND fr.tipo_comprobante NOT LIKE 'Nota de Cr%' AND COALESCE(fr.estado_pago,'') NOT IN ('NO PAGAR')
               AND COALESCE(NULLIF(fr.fecha_vencimiento,''), fr.fecha_emision) < ?`;
      args.push(new Date().toISOString().slice(0, 10));
    }
    // Días de vencida (mismos tramos del aging del dashboard): solo facturas pendientes de pago
    const tramo = searchParams.get("tramo") || "";
    const RANGOS: Record<string, string> = {
      al_dia: "<= 0", "1_30": "BETWEEN 1 AND 30", "31_60": "BETWEEN 31 AND 60", "61_90": "BETWEEN 61 AND 90", mas_90: "> 90",
    };
    if (RANGOS[tramo]) {
      sql += ` AND fr.estado = 'pendiente_pago' AND fr.tipo_comprobante NOT LIKE 'Nota de Cr%' AND COALESCE(fr.estado_pago,'') NOT IN ('NO PAGAR')
               AND CAST(julianday(?) - julianday(COALESCE(NULLIF(fr.fecha_vencimiento,''), fr.fecha_emision)) AS INTEGER) ${RANGOS[tramo]}`;
      args.push(new Date().toISOString().slice(0, 10));
    }
    sql += ` ORDER BY fr.fecha_emision DESC`;

    return NextResponse.json(await db.all(sql, args));
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  try {
    const body = await req.json();
    const {
      proveedor_id, tipo_comprobante, numero, fecha_emision, fecha_vencimiento,
      importe_neto, tipo_iva, importe_iva, importe_total, concepto, estado,
      neto_gravado, neto_no_gravado, exento, percepcion_iva, percepcion_iibb,
      nc_imputa_id,
    } = body;
    // Centro de costo: el que se eligió o, si no, el que tiene por defecto el proveedor
    let centroElegido = String(body.centro_costo ?? "").trim();
    if (centroElegido) {
      const c: any = await db.get(`SELECT nombre FROM centros_costo WHERE nombre=? COLLATE NOCASE`, [centroElegido]);
      if (!c) return NextResponse.json({ error: "Ese centro de costo no existe en el maestro" }, { status: 400 });
      centroElegido = c.nombre;
    } else if (body.centro_costo === undefined) {
      centroElegido = await centroPorDefecto(Number(proveedor_id));
    }

    if (!proveedor_id || !numero || !fecha_emision || !fecha_vencimiento) {
      return NextResponse.json({ error: "Campos requeridos faltantes" }, { status: 400 });
    }

    // Verificar período
    const esNC = /nota\s+de\s+cr[eé]dito/i.test(tipo_comprobante || "");
    // NCs no tienen fecha de vencimiento real; estado inicial es nc_aplicada si tiene factura imputada
    // Una NC que imputa una factura queda aplicada (no se paga ni resta de ningún lote), sin importar el estado que mande el formulario
    const estadoFinal = esNC && nc_imputa_id ? "nc_aplicada" : (estado || "pendiente_pago");
    const err = await checkPeriodoCerrado(fecha_emision);
    if (err) return NextResponse.json({ error: err }, { status: 422 });

    // Una NC que imputa una factura: la factura tiene que existir, ser del mismo proveedor y estar sin pagar ni anular
    if (nc_imputa_id) {
      if (!esNC) return NextResponse.json({ error: "Solo una nota de crédito puede imputar una factura" }, { status: 400 });
      const orig: any = await db.get(`SELECT id, proveedor_id, estado, tipo_comprobante, numero FROM facturas_recibidas WHERE id = ?`, [nc_imputa_id]);
      if (!orig) return NextResponse.json({ error: "La factura que se quiere imputar no existe" }, { status: 400 });
      if (Number(orig.proveedor_id) !== Number(proveedor_id)) {
        return NextResponse.json({ error: "La factura imputada es de otro proveedor" }, { status: 400 });
      }
      if (/nota\s+de\s+cr[eé]dito/i.test(orig.tipo_comprobante || "")) {
        return NextResponse.json({ error: "No se puede imputar una nota de crédito a otra nota de crédito" }, { status: 400 });
      }
      if (["pagada", "anulada", "anulada_nc", "rechazada", "nc_aplicada"].includes(orig.estado)) {
        return NextResponse.json({ error: `La factura ${orig.numero} está en estado "${orig.estado}" y no admite una nota de crédito` }, { status: 409 });
      }
    }

    const result = await db.run(
      `INSERT INTO facturas_recibidas
         (proveedor_id, tipo_comprobante, numero, fecha_emision, fecha_vencimiento,
          importe_neto, tipo_iva, importe_iva, importe_total, concepto, estado,
          neto_gravado, neto_no_gravado, exento, percepcion_iva, percepcion_iibb, nc_imputa_id, centro_costo)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        proveedor_id, tipo_comprobante || "A", numero, fecha_emision, fecha_vencimiento,
        importe_neto || 0, tipo_iva || "21%", importe_iva || 0, importe_total || 0,
        concepto || "", estadoFinal,
        neto_gravado || 0, neto_no_gravado || 0, exento || 0, percepcion_iva || 0, percepcion_iibb || 0,
        nc_imputa_id || null, centroElegido,
      ]
    );
    const facturaId = Number(result.lastInsertRowid);

    // Si la NC imputa una factura, marcarla como anulada_nc
    if (esNC && nc_imputa_id) {
      await db.run(
        `UPDATE facturas_recibidas SET estado='anulada_nc', nc_imputa_id=? WHERE id=? AND estado NOT IN ('pagada','anulada','rechazada')`,
        [facturaId, nc_imputa_id]
      );
    }

    // Asiento automático si se carga directo en pendiente_pago
    if (estadoFinal === "pendiente_pago" || estadoFinal === "nc_aplicada") {
      asientoCompra(facturaId).catch(e => console.warn("asientoCompra:", e));
    }

    return NextResponse.json({ id: String(facturaId) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
