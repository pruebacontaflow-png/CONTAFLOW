import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import db from "@/lib/db";
import { generarPdfRecibo } from "@/lib/pdf/recibo";
import { getEmpresaInfo } from "@/lib/empresa-info";

async function param(clave: string, def: string): Promise<string> {
  const r: any = await db.get(`SELECT valor FROM parametros WHERE clave = ?`, [clave]);
  return r?.valor || def;
}

const getEmpresa = getEmpresaInfo;

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return new NextResponse("No autorizado", { status: 401 });

  const rec: any = await db.get(
    `SELECT rc.*, c.razon_social AS cliente_nombre, c.cuit AS cliente_cuit, c.condicion_iva AS cliente_condicion_iva, cb.banco AS banco_nombre,
            (SELECT 'Extracto ' || l.fecha || ' · ' || substr(l.descripcion,1,60) FROM extractos_lineas l WHERE l.id = rc.linea_extracto_id) AS referencia_banco
     FROM recibos_cobro rc
     JOIN clientes c ON c.id = rc.cliente_id
     LEFT JOIN cuentas_bancarias cb ON cb.id = rc.cuenta_bancaria_id
     WHERE rc.id = ?`,
    [Number(params.id)]
  );
  if (!rec) return new NextResponse("Recibo no encontrado", { status: 404 });

  const items: any[] = await db.all(
    `SELECT ri.importe, fe.numero AS factura_numero, fe.punto_venta, fe.tipo_comprobante, fe.fecha_emision, fe.importe_total AS factura_total
     FROM recibos_cobro_items ri JOIN facturas_emitidas fe ON fe.id = ri.factura_id
     WHERE ri.recibo_id = ? ORDER BY ri.id`,
    [rec.id]
  );

  const rets: any[] = await db.all(`SELECT tipo, certificado_numero, fecha, importe FROM retenciones_sufridas WHERE recibo_id = ? ORDER BY id`, [rec.id]);
  const pdf = await generarPdfRecibo(rec, items, await getEmpresa(), rets);
  const fileName = `Recibo ${rec.numero} - ${String(rec.cliente_nombre || "").replace(/[\\/:*?"<>|]/g, "")}.pdf`;
  const disp = req.nextUrl.searchParams.get("descargar") ? "attachment" : "inline";
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disp}; filename="${fileName.replace(/[^\x20-\x7E]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    },
  });
}
