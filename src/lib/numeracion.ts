import type { Client } from "@libsql/client";

const TABLAS = [
  { tabla: "proveedores", col: "codigo_proveedor" },
  { tabla: "clientes", col: "codigo_cliente" },
];

/** Número correlativo de proveedor y de cliente. El código anterior queda en codigo_anterior. */
export async function migrarNumeracion(c: Client) {
  const alter = async (sql: string) => { try { await c.execute(sql); } catch {} };
  for (const { tabla, col } of TABLAS) {
    await alter(`ALTER TABLE ${tabla} ADD COLUMN ${col} TEXT DEFAULT ''`);
    await alter(`ALTER TABLE ${tabla} ADD COLUMN codigo_anterior TEXT`);
    // Solo la primera vez: guarda el código viejo y libera la columna para numerar
    await c.execute(`UPDATE ${tabla} SET codigo_anterior = COALESCE(${col},''), ${col} = '' WHERE codigo_anterior IS NULL`);
    const pendientes = await c.execute(`SELECT id FROM ${tabla} WHERE COALESCE(${col},'')='' ORDER BY id`);
    if (pendientes.rows.length) {
      const max = await c.execute(`SELECT COALESCE(MAX(CAST(${col} AS INTEGER)),0) AS m FROM ${tabla}`);
      let n = Number(max.rows[0].m);
      for (const r of pendientes.rows) {
        await c.execute({ sql: `UPDATE ${tabla} SET ${col}=? WHERE id=?`, args: [String(++n).padStart(4, "0"), r.id as number] });
      }
    }
    // Todo alta (pantalla, importación, ingesta) toma el número siguiente
    await c.execute(`CREATE TRIGGER IF NOT EXISTS ${tabla}_numero AFTER INSERT ON ${tabla} BEGIN
      UPDATE ${tabla} SET codigo_anterior = COALESCE(NEW.${col},''),
        ${col} = printf('%04d', (SELECT COALESCE(MAX(CAST(${col} AS INTEGER)),0)+1 FROM ${tabla} WHERE id <> NEW.id))
      WHERE id = NEW.id;
    END`);
  }
}
