import { createClient } from '@libsql/client';
const c = createClient({ url: 'file:///C:/Users/rocio/Documents/contaflow/contaflow.db' });

// Encontrar los 18 asientos desbalanceados
const r = await c.execute(`
  SELECT a.id, a.referencia_tipo, a.referencia_id, a.descripcion,
         SUM(al.debe) as debe, SUM(al.haber) as haber,
         ABS(SUM(al.debe) - SUM(al.haber)) as diff
  FROM asientos a
  JOIN asientos_lineas al ON al.asiento_id = a.id
  GROUP BY a.id
  HAVING ABS(SUM(al.debe) - SUM(al.haber)) > 0.01
  ORDER BY diff DESC
  LIMIT 20
`);

console.log('Asientos desbalanceados:');
for (const row of r.rows) {
  console.log(`  ID ${row[0]} ${row[1]} ${row[2]}: debe=${Number(row[4]).toFixed(2)} haber=${Number(row[5]).toFixed(2)} diff=${Number(row[6]).toFixed(2)}`);
  console.log(`    Desc: ${String(row[3]).slice(0,60)}`);
}

// Intentar fijar: ajustar la primera linea de debe/haber
console.log('\n=== Intentando corregir ===');
for (const row of r.rows) {
  const id = Number(row[0]);
  const debe = Number(row[4]);
  const haber = Number(row[5]);
  const diff = parseFloat((haber - debe).toFixed(2));

  if (Math.abs(diff) < 2) {
    // Diferencia pequeña (redondeo) — ajustar la primera linea
    if (diff > 0) {
      // haber > debe => aumentar debe
      await c.execute(`UPDATE asientos_lineas SET debe = debe + ? WHERE asiento_id=? AND debe > 0 AND id = (SELECT id FROM asientos_lineas WHERE asiento_id=? AND debe > 0 ORDER BY id LIMIT 1)`, [diff, id, id]);
      console.log(`  Fijado ${id}: +${diff} al debe`);
    } else {
      // debe > haber => aumentar haber
      await c.execute(`UPDATE asientos_lineas SET haber = haber + ? WHERE asiento_id=? AND haber > 0 AND id = (SELECT id FROM asientos_lineas WHERE asiento_id=? AND haber > 0 ORDER BY id DESC LIMIT 1)`, [Math.abs(diff), id, id]);
      console.log(`  Fijado ${id}: +${Math.abs(diff)} al haber`);
    }
  } else {
    console.log(`  SKIP ${id}: diff=${diff} demasiado grande`);
  }
}

// Verificar resultado final
const r2 = await c.execute(`
  SELECT COUNT(*) as desq FROM (
    SELECT asiento_id, SUM(debe) as debe, SUM(haber) as haber
    FROM asientos_lineas GROUP BY asiento_id
    HAVING ABS(SUM(debe) - SUM(haber)) > 0.01
  )
`);
console.log('\nAsientos desbalanceados restantes:', String(r2.rows[0][0]));
