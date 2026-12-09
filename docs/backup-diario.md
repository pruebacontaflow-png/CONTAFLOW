# Backup diario automático — ContaFlow

> Estado: **documentado, implementación pendiente** (configurar antes del 20/12)

---

## Qué se respalda

1. **`contaflow.db`** — base de datos SQLite (toda la información del sistema)
2. **`facturas-pdf/`** — PDFs de facturas importadas y generadas
3. **`datos/`** — archivos de importación, extractos y comprobantes adjuntos

---

## Destino

**Google Drive de la empresa** — dueña: info@itclickmedia.com  
Carpeta sugerida: `ContaFlow Backups / AAAA / MM / DD/`

---

## Opción recomendada: script PowerShell + Tarea Programada de Windows

Este script copia los archivos al Drive local sincronizado (Google Drive para Escritorio).

```powershell
# backup-contaflow.ps1
# Ejecutar como tarea programada a las 02:00 todos los días

$Fecha   = Get-Date -Format "yyyy-MM-dd"
$Hora    = Get-Date -Format "HH-mm"
$Origen  = "C:\Users\rocio\Documents\contaflow"
$Drive   = "G:\Mi unidad\ContaFlow Backups"  # Ajustar según letra del Drive para Escritorio

$Destino = "$Drive\$Fecha"
if (-not (Test-Path $Destino)) { New-Item -ItemType Directory -Force $Destino | Out-Null }

# Copiar DB con timestamp para mantener historial
Copy-Item "$Origen\contaflow.db" "$Destino\contaflow-$Hora.db"

# Copiar carpetas (sin sobrecargar si ya están sincronizadas)
robocopy "$Origen\facturas-pdf" "$Destino\facturas-pdf" /MIR /NFL /NDL /NJH /NJS 2>&1
robocopy "$Origen\datos"        "$Destino\datos"        /MIR /NFL /NDL /NJH /NJS 2>&1

Write-Host "Backup $Fecha $Hora completado."
```

### Configurar la tarea programada

```powershell
$Action  = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-NonInteractive -File C:\Users\rocio\Documents\contaflow\scripts\backup-contaflow.ps1"
$Trigger = New-ScheduledTaskTrigger -Daily -At 02:00
$Principal = New-ScheduledTaskPrincipal -UserId "rocio" -LogonType Interactive
Register-ScheduledTask -TaskName "ContaFlow Backup Diario" `
  -Action $Action -Trigger $Trigger -Principal $Principal
```

---

## Verificación

Para comprobar que el backup es restaurable:

```powershell
# En una carpeta separada (nunca sobre la DB en uso)
$Tmp = "C:\Temp\restore-test"
New-Item -ItemType Directory -Force $Tmp | Out-Null
Copy-Item "$Drive\(fecha)\contaflow-(hora).db" "$Tmp\contaflow-test.db"

# Abrir con node para verificar integridad
node -e "
const { createClient } = require('@libsql/client');
const c = createClient({ url: 'file:///C:/Temp/restore-test/contaflow-test.db' });
c.execute('PRAGMA integrity_check').then(r => console.log(r.rows[0]));
"
```

---

## Alertas

- Si la carpeta Drive no existe (no está sincronizada), el script falla silenciosamente. Agregar envío de email con `Send-MailMessage` o notificación en el dashboard.
- Revisar semanalmente que `G:\Mi unidad\ContaFlow Backups\` tenga archivos recientes.
- Retención sugerida: 30 días de backups diarios + un backup mensual indefinido.

---

## TODO para implementar

- [ ] Crear el script en `scripts/backup-contaflow.ps1`
- [ ] Configurar la tarea programada (ver arriba)
- [ ] Verificar la letra de unidad del Drive para Escritorio en la PC de producción
- [ ] Probar restore completo al menos una vez
- [ ] Agregar alerta en el dashboard si el backup tiene más de 48 horas
