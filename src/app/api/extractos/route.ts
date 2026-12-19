import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import * as XLSX from "xlsx";
import crypto from "crypto";
import { parseExtracto, normalizeAmount, type LineaExtracto } from "@/lib/extracto-parser";
import { borrarExtracto, resumenExtracto, actualizarSaldoBanco } from "@/lib/extractos-borrar";

// ──────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────

// ──────────────────────────────────────────────────────────────────
// GET — listar extractos
// ──────────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin","contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const cuenta = searchParams.get("cuenta");

  let sql = `SELECT eb.*, cb.banco, cb.tipo as tipo_cuenta, cb.moneda,
             (SELECT COUNT(*) FROM extractos_lineas WHERE extracto_id=eb.id) as total_lineas,
             (SELECT COUNT(*) FROM extractos_lineas WHERE extracto_id=eb.id AND conciliado=1) as lineas_conciliadas
             FROM extractos_bancarios eb
             JOIN cuentas_bancarias cb ON cb.id=eb.cuenta_bancaria_id`;
  const args: any[] = [];
  if (cuenta) { sql += ` WHERE eb.cuenta_bancaria_id=?`; args.push(cuenta); }
  sql += ` ORDER BY eb.fecha_hasta DESC, eb.id DESC`;

  const rows = await db.all(sql, args);
  return NextResponse.json(rows);
}

// ──────────────────────────────────────────────────────────────────
// POST — importar extracto (CSV o XLSX)
// ──────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !["admin","contador"].includes((session.user as any).role)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const formData    = await req.formData();
  const file        = formData.get("archivo") as File | null;
  const cuentaId    = formData.get("cuenta_bancaria_id");
  const saldoInicial= formData.get("saldo_inicial");
  const saldoFinal  = formData.get("saldo_final");
  const observaciones = formData.get("observaciones") as string || "";

  if (!file || !cuentaId) {
    return NextResponse.json({ error: "Archivo y cuenta requeridos" }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());

  const hashArchivo = crypto.createHash("sha256").update(buf).digest("hex");
  const reemplazar  = String(formData.get("reemplazar") ?? "") === "1";

  let lineas: LineaExtracto[] = [];
  let hojas: { hoja: string; lineas: number }[] = [];
  try {
    ({ lineas, hojas } = parseExtracto(buf));
  } catch {
    return NextResponse.json({ error: "No se pudo leer el archivo. Usá formato CSV o XLSX." }, { status: 400 });
  }
  if (lineas.length === 0) {
    return NextResponse.json({ error: "No se encontraron movimientos. El archivo tiene que tener una fila de encabezados con Fecha y Débito/Crédito (o Importe)." }, { status: 400 });
  }
  // Orden cronológico (las hojas pueden venir por mes)
  lineas.sort((a, b) => a.fecha.localeCompare(b.fecha));

  // Calcular fechas y totales
  const fechas = lineas.map(l => l.fecha).filter(Boolean).sort();
  const fechaDesde = fechas[0] ?? "";
  const fechaHasta = fechas[fechas.length - 1] ?? "";
  const totalDeb   = lineas.reduce((s, l) => s + l.debito,  0);
  const totalCred  = lineas.reduce((s, l) => s + l.credito, 0);

  // Duplicados: mismo archivo (hash) o período que se superpone con otro extracto con líneas de la misma cuenta.
  // Importar dos veces el mismo período duplicaría todas las líneas, así que se avisa y solo se reemplaza si el usuario lo confirma.
  const existentes = await db.all(
    `SELECT eb.id, eb.fecha_desde, eb.fecha_hasta, eb.nombre_archivo, eb.created_at,
            (SELECT COUNT(*) FROM extractos_lineas WHERE extracto_id=eb.id) AS lineas
     FROM extractos_bancarios eb
     WHERE eb.cuenta_bancaria_id=?
       AND ((eb.fecha_desde <= ? AND eb.fecha_hasta >= ?) OR eb.hash_archivo=?)
       AND EXISTS (SELECT 1 FROM extractos_lineas WHERE extracto_id=eb.id)`,
    [Number(cuentaId), fechaHasta, fechaDesde, hashArchivo]
  );
  if (existentes.length > 0) {
    const detalle: any[] = [];
    for (const e of existentes) detalle.push({ ...e, ...(await resumenExtracto(Number(e.id))) });
    const conTrabajo = detalle.filter(d => d.conciliadas > 0 || d.con_asiento > 0);
    const lista = detalle.map(d => `#${d.id} (${d.fecha_desde} a ${d.fecha_hasta}, ${d.lineas} líneas, ${d.conciliadas} conciliadas)`).join("; ");
    if (!reemplazar) {
      return NextResponse.json(
        { codigo: "DUPLICADO", error: `Ya hay un extracto de este período en la misma cuenta: ${lista}.`, existentes: detalle },
        { status: 409 }
      );
    }
    if (conTrabajo.length > 0) {
      return NextResponse.json(
        { codigo: "DUPLICADO_CONCILIADO", error: `No se puede reemplazar: ya hay líneas conciliadas o con asiento en ${conTrabajo.map(d => "#" + d.id).join(", ")}. Desconciliá esas líneas o eliminá el extracto desde la lista antes de reimportar.`, existentes: detalle },
        { status: 409 }
      );
    }
    for (const e of existentes) {
      const b = await borrarExtracto(Number(e.id));
      if (!b.ok) return NextResponse.json({ codigo: "DUPLICADO_CONCILIADO", error: b.error }, { status: 409 });
    }
  }

  // Saldos: si no se cargan, se calculan desde el extracto (saldo de la primera línea antes del movimiento; saldo de la última)
  const primera = lineas[0], ultima = lineas[lineas.length - 1];
  const saldoIni = String(saldoInicial ?? "").trim() !== "" ? normalizeAmount(saldoInicial)
    : Math.round((primera.saldo + primera.debito - primera.credito) * 100) / 100;
  const saldoFin = String(saldoFinal ?? "").trim() !== "" ? normalizeAmount(saldoFinal) : ultima.saldo;

  // Insertar extracto
  const r = await db.run(
    `INSERT INTO extractos_bancarios (cuenta_bancaria_id,fecha_desde,fecha_hasta,saldo_inicial,saldo_final,total_debitos,total_creditos,cantidad_lineas,nombre_archivo,observaciones,hash_archivo)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [Number(cuentaId), fechaDesde, fechaHasta,
     saldoIni, saldoFin,
     totalDeb, totalCred, lineas.length, file.name, observaciones, hashArchivo]
  );
  const extractoId = Number(r.lastInsertRowid);

  // Obtener reglas activas
  const reglas = await db.all(`SELECT * FROM reglas_clasificacion WHERE activo=1 ORDER BY prioridad DESC`);

  // Insertar líneas con clasificación automática
  for (const l of lineas) {
    let categoria = "";
    let cuentaContableId: number | null = null;

    for (const regla of reglas) {
      const desc = l.descripcion.toLowerCase();
      const pat  = (regla.patron as string).toLowerCase();
      let match = false;
      if (regla.tipo_match === "contiene") match = desc.includes(pat);
      else if (regla.tipo_match === "empieza") match = desc.startsWith(pat);
      else if (regla.tipo_match === "termina") match = desc.endsWith(pat);
      else if (regla.tipo_match === "exacto")  match = desc === pat;
      if (match) {
        categoria = regla.categoria as string || "";
        cuentaContableId = regla.cuenta_contable_id ? Number(regla.cuenta_contable_id) : null;
        break;
      }
    }

    // La cuenta de Tango del extracto manda sobre la regla automática
    if (l.cuenta_tango) {
      const codigo = String(l.cuenta_tango).match(/\d{5,6}/)?.[0];
      const pc: any = codigo ? await db.get(`SELECT id FROM plan_cuentas WHERE codigo = ?`, [codigo]) : null;
      if (pc) cuentaContableId = Number(pc.id);
    }

    await db.run(
      `INSERT INTO extractos_lineas (extracto_id,fecha,descripcion,referencia,debito,credito,saldo,categoria,cuenta_contable_id,
         nro_comprobante,codigo_banco,comentario,comentario_ro,linea_negocio,cuenta_tango,tiene_dos_cuentas,origen)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [extractoId, l.fecha, l.descripcion, l.referencia, l.debito, l.credito, l.saldo, categoria, cuentaContableId,
       l.referencia, l.codigo_banco, l.comentario, l.comentario_ro, l.linea_negocio, l.cuenta_tango,
       /\d{5}\D+\d{5}/.test(l.cuenta_tango) ? 1 : 0, "importacion"]
    );
  }

  // El saldo de la cuenta pasa a ser el del extracto más reciente
  const saldoBanco = await actualizarSaldoBanco(Number(cuentaId));

  // Control: el saldo final calculado tiene que coincidir con el del extracto
  const saldoCalc = Math.round((saldoIni - totalDeb + totalCred) * 100) / 100;
  const diferencia = Math.round((saldoFin - saldoCalc) * 100) / 100;

  return NextResponse.json({ id: extractoId, lineas: lineas.length, hojas, desde: fechaDesde, hasta: fechaHasta,
    saldo_inicial: saldoIni, saldo_final: saldoFin, diferencia_saldo: diferencia,
    saldo_banco_actualizado: saldoBanco ? saldoBanco.saldo : null,
    reemplazados: existentes.map((e: any) => Number(e.id)) }, { status: 201 });
}
