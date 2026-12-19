// Etapa 9, bloque 7: legajo de la empresa. Copia los documentos a datos/legajo-empresa/ y los da de alta.
// Las fechas salen de cada documento. Sin --aplicar solo muestra qué haría.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { APLICAR, ORIGEN, db } from './comun.mjs';

const LEGAL = '05. Legal y Societario', B24 = '04. Impuestos y Contabilidad/BALANCES/2024', B25 = '04. Impuestos y Contabilidad/BALANCES/2025';
const BP = 'Bienes Personales Acc. y Part.', PS = 'Participaciones societarias', GA = 'Impuesto a las Ganancias';
const DOCS = [
  ['Estatuto', '2015-01-15', '', 'Escritura N° 6 de constitución; inscripta en IGJ el 09/02/2015 (N° 2051, Libro 72)', `${LEGAL}/Estatuto - IT CLICK VIDEO .pdf`],
  ['Constancia de CUIT', '2026-04-06', '2026-05-06', 'Constancia de inscripción ARCA', `${LEGAL}/Constancia de CUIT - IC.pdf`],
  ['Inscripción Convenio Multilateral', '2026-05-13', '', 'CM01, trámite 23914832 confirmado el 16/05/2026: CABA y Buenos Aires desde el 01/05/2026', `${LEGAL}/It Click constancia de Inscripcion Convenio Multilateral.pdf`],
  ['Certificado de cumplimiento fiscal', '2026-05-18', '', 'A-404 de ARBA; vale 90 días hábiles desde la emisión: ya vencido', `${LEGAL}/A404PDF.pdf`],
  ['Balance', '2026-03-31', '', 'Ejercicio 2024: estados contables legalizados', `${B24}/Estados Contables 2024 Legalizados.pdf`],
  ['Balance', '2025-04-25', '', 'Ejercicio 2024: estados contables sin legalizar (fecha del informe de auditoría)', `${B24}/Estados Contables 2024.pdf`],
  ['Balance', '2026-03-31', '', 'Ejercicio 2024: constancia de presentación en ARCA (F.8250)', `${B24}/Ic Presenta Estados Contables 2024 en ARCA.pdf`],
  ['Balance', '2026-03-31', '', 'Ejercicio 2024: pago de la legalización', `${B24}/Ic comprobante de Pago Legalizacion Estados Contables 2024.pdf`],
  ['Balance', '2026-06-30', '', 'Ejercicio 2025: estados contables', `${B25}/EECC_30714759724_2025.pdf`],
  ['Balance', '2026-06-30', '', 'Ejercicio 2025: constancia de presentación en ARCA (F.8250)', `${B25}/IC present de estados Contables 2025 en Arca.pdf`],
  ['Balance', '2026-06-30', '', 'Ejercicio 2025: pago de la legalización', `${B25}/Comprobane de Pago legalizacion Estados Contables 2025.pdf`],
  [BP, '2026-03-31', '', 'Período 2024: DDJJ (F.899)', `${B24}/Ic Bs Pers Acc y Part 2024.pdf`],
  [BP, '2026-03-31', '', 'Período 2024: acuse de presentación', `${B24}/Ic Present Bs Pers Acc y Part 2024.pdf`],
  [BP, '2026-03-31', '', 'Período 2024: compensación del impuesto, $917.891,46 (F.1151)', `${B24}/Ic comp  Bs Pers Acc y Part 2024.pdf`],
  [BP, '2026-03-31', '', 'Período 2024: compensación de intereses, $247.984,45 (F.1151)', `${B24}/Ic comp intereses Bs Pers Acc y Part 2024.pdf`],
  [PS, '2026-03-31', '', 'Período 2024: DDJJ (F.657)', `${B24}/Ic Partic Soc 2024.pdf`],
  [PS, '2026-03-31', '', 'Período 2024: acuse de presentación', `${B24}/Ic Present Partic Soc 2024.pdf`],
  [GA, '2026-03-31', '', 'Período 2024: DDJJ (F.713)', `${B24}/Ic ganancias 2024.pdf`],
  [GA, '2026-03-31', '', 'Período 2024: acuse de presentación', `${B24}/Ic  Present ganancias 2024.pdf`],
];

const destino = 'datos/legajo-empresa';
if (APLICAR) fs.mkdirSync(destino, { recursive: true });
let cargados = 0, salteados = 0;
for (const [tipo, fecha, vence, descripcion, rel] of DOCS) {
  const contenido = fs.readFileSync(path.join(ORIGEN, rel));
  if (contenido.length > 10 * 1024 * 1024) throw new Error(`${rel} supera los 10 MB`);
  const enDisco = `${crypto.createHash('sha1').update(contenido).digest('hex').slice(0, 16)}.pdf`;
  if (!APLICAR) { cargados++; continue; }
  if (await db.get(`SELECT id FROM empresa_documentos WHERE archivo=?`, [enDisco])) { salteados++; continue; }
  fs.writeFileSync(path.join(destino, enDisco), contenido);
  await db.run(`INSERT INTO empresa_documentos (tipo, descripcion, fecha, vencimiento, archivo, nombre_archivo, subido_por) VALUES (?,?,?,?,?,?,'Carga 2026')`,
    [tipo, descripcion, fecha, vence, enDisco, path.basename(rel)]);
  cargados++;
}
console.log({ cargados, salteados }, APLICAR ? 'APLICADO' : 'PRUEBA');
process.exit(0);
