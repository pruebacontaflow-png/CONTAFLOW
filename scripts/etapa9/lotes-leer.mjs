// Lectura de "Lote de Pagos - 2026.xlsx": una hoja por fecha de lote, con columnas que cambian de una hoja a otra.
import { XLSX, leerLibro, txt, norm } from './comun.mjs';

const serial = v => (typeof v === 'number' && v > 40000 && v < 50000 ? new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10) : '');

export function leerLotes() {
  const w = leerLibro('Lote de Pagos - 2026.xlsx');
  return w.SheetNames.map(hoja => {
    const filas = XLSX.utils.sheet_to_json(w.Sheets[hoja], { header: 1, raw: true, defval: '' });
    const i = filas.findIndex(r => r.some(x => /proveedor/i.test(String(x))) && r.some(x => /monto|importe/i.test(String(x))));
    const m = hoja.match(/^(Prov\.? )?(\d{2})\.(\d{2})\.(\d{4})$/);
    const res = { hoja, fecha: m ? `${m[4]}-${m[3]}-${m[2]}` : '', provisorio: !!m?.[1], items: [], despues: [], total: null };
    if (i < 0 || !m) return res;
    const cab = filas[i].map(x => norm(String(x)));
    const col = re => cab.findIndex(c => re.test(c));
    const c = {
      empresa: col(/empresa|proyecto/i), fecha: col(/^fecha/i), tipo: col(/^tipo/i), numero: col(/^numero/i), proveedor: col(/proveedor/i),
      quien: col(/quien/i), monto: col(/monto/i), mon: col(/^mon(eda)?$/i), cbu: col(/cbu/i), cuit: col(/cuit/i), concepto: col(/concepto|servicio|comentarios/i), mes: col(/^mes/i),
    };
    const ultima = Math.max(...Object.values(c));
    let tras = false;
    for (let n = i + 1; n < filas.length; n++) {
      const r = filas[n];
      const v = k => (c[k] >= 0 ? txt(r[c[k]]) : '');
      if (r.some(x => /TOTAL PAGOS|^TOTAL$/i.test(String(x).trim()))) { if (!tras) res.total = Number(r[c.monto]) || Number(r.find(x => typeof x === 'number' && x > 1000)) || null; tras = true; continue; }
      const importe = typeof r[c.monto] === 'number' ? r[c.monto] : Number(String(r[c.monto] ?? '').replace(/[^\d.-]/g, '')) || 0;
      const proveedor = v('proveedor');
      if (!proveedor && !importe) continue;
      const item = {
        fila: n + 1, empresa: v('empresa'), fechaFactura: serial(r[c.fecha]), tipo: v('tipo'), numero: v('numero'), proveedor, quien: v('quien'), importe,
        moneda: v('mon') || 'ARS', cbu: v('cbu'), cuit: v('cuit').replace(/\D/g, ''), concepto: v('concepto'), mes: serial(r[c.mes]).slice(0, 7) || v('mes'),
        nota: r.slice(ultima + 1).map(x => txt(x)).filter(Boolean).join(' · '),
      };
      (tras ? res.despues : res.items).push(item);
    }
    return res;
  });
}

/** Une cada renglón del lote con proveedor, factura(s) y orden de pago (bloque 3). Lo que no es único queda sin vincular. */
export async function vincular(db, lotes) {
  const provs = await db.all(`SELECT id, razon_social, cuit FROM proveedores`);
  const facturas = await db.all(`SELECT id, proveedor_id, numero, punto_venta, fecha_emision, importe_total FROM facturas_recibidas WHERE estado NOT IN ('anulada','rechazada')`);
  const ops = await db.all(`SELECT id, proveedor_id, fecha, numero, importe_neto, importe_bruto, linea_extracto_id FROM ordenes_pago WHERE estado='pagada'`);
  const opDeFactura = new Map();
  for (const r of await db.all(`SELECT orden_pago_id o, factura_id f FROM ordenes_pago_items WHERE factura_id IS NOT NULL`)) {
    const op = ops.find(x => x.id === r.o);
    if (op) (opDeFactura.get(r.f) || opDeFactura.set(r.f, []).get(r.f)).push(op);
  }
  const palabras = s => norm(s).toUpperCase().split(/[^A-Z0-9]+/).filter(p => p.length > 1 && !['SA', 'SRL', 'SAS'].includes(p));
  const provDe = x => {
    if (x.cuit.length === 11) { const p = provs.filter(p => String(p.cuit || '').replace(/\D/g, '') === x.cuit); if (p.length === 1) return p[0]; }
    for (const nombre of [x.quien, x.proveedor].filter(Boolean)) {
      const a = palabras(nombre);
      if (!a.length) continue;
      const p = provs.filter(p => { const b = palabras(p.razon_social); return b.length && (a.every(t => b.includes(t)) || (b.length > 1 && b.every(t => a.includes(t)))); });
      if (p.length === 1) return p[0];
    }
    return null;
  };
  const dias = (a, b) => Math.round((new Date(a) - new Date(b)) / 86400000);
  const cerca = (lista, fecha) => [...lista].sort((a, b) => Math.abs(dias(a.fecha, fecha)) - Math.abs(dias(b.fecha, fecha)))[0];
  for (const l of lotes) {
    for (const x of l.items) {
      const p = provDe(x);
      x.proveedor_id = p?.id ?? null;
      x.facturas = [];
      x.op = null;
      if (!p) continue;
      const suyas = facturas.filter(f => f.proveedor_id === p.id);
      for (const t of x.numero.split(/,|;|\/|\sy\s|\s-\s/i)) {
        const m = t.trim().match(/^(?:(\d{1,5})\s*[A-Za-z]\s*)?(\d{1,13})$/);
        if (!m) continue;
        const c = suyas.filter(f => Number(f.numero) === Number(m[2]) && (!m[1] || !f.punto_venta || Number(f.punto_venta) === Number(m[1])));
        if (c.length === 1) x.facturas.push(c[0]);
      }
      const deFacturas = [...new Set(x.facturas.flatMap(f => opDeFactura.get(f.id) || []))];
      if (deFacturas.length) x.op = cerca(deFacturas, l.fecha);
      else {
        const c = ops.filter(o => o.proveedor_id === p.id && (Math.abs(o.importe_neto - x.importe) < 1 || Math.abs(o.importe_bruto - x.importe) < 1) && Math.abs(dias(o.fecha, l.fecha)) <= 15);
        if (c.length === 1) x.op = c[0];
      }
      if (x.op) x.desfase = dias(x.op.fecha, l.fecha);
    }
  }
}
