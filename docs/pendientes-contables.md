# Pendientes Contables

Movimientos sin asiento generado automáticamente porque los datos son inconsistentes. Requieren revisión manual con la contadora.

## Facturas Recibidas

| ID | N° Comprobante | Tipo | Fecha | Neto | IVA | Total | Problema |
|----|---------------|------|-------|------|-----|-------|---------|
| 561 | 00022149 | Factura A | 2025-09-02 | 4.585.500 | 962.955 | 5.686.020 | Neto + IVA = 5.548.455 ≠ Total 5.686.020. Diferencia: 137.565 (posiblemente percepción IIBB 3%) |

## Órdenes de Pago

Ninguna — todas las OPs con importe_bruto ≠ importe_neto + total_retenciones fueron normalizadas usando bruto - ret = neto.

## Acción sugerida

Para FR-561: revisar el comprobante original. Si la diferencia de $137.565 es una percepción IIBB, cargar manualmente:
- Debe: 11401 IVA Crédito Fiscal ← ya incluido
- Debe: cuenta IIBB a definir ← 137.565
- Haber: 21101 Proveedores ← 5.686.020
