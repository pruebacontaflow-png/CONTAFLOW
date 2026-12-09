# Backup diario automático — ContaFlow

> Estado: **LISTO** — script probado el 2026-12-09, DB 2.3 MB, integridad OK.  
> Configurar la tarea programada antes del 20/12 (ver paso a paso más abajo).

---

## Qué se respalda

1. **`contaflow.db`** — base de datos SQLite (toda la información del sistema)
2. **`facturas-pdf/`** — PDFs de facturas importadas y generadas
3. **`datos/`** — archivos de importación, extractos y comprobantes adjuntos

---

## Destino

**Google Drive de la empresa** — carpeta: `Mi unidad / ContaFlow Backups / AAAA-MM-DD /`  
El Drive para Escritorio sincroniza esta carpeta automáticamente a la nube.

---

## Script: `scripts/backup-contaflow.ps1`

El script ya está en `scripts/backup-contaflow.ps1`.  
Crea una subcarpeta por día (`2026-12-09/`) y copia la DB con timestamp (`contaflow-02-00.db`).

Parámetro opcional: `-DriveBase "X:\Mi unidad\ContaFlow Backups"` para cambiar la letra de unidad.

---

## Paso a paso: Programador de Tareas de Windows

### Opción A — Desde PowerShell (una sola vez, como administrador)

Abre PowerShell **como Administrador** y pega:

```powershell
$Action = New-ScheduledTaskAction `
  -Execute "powershell.exe" `
  -Argument "-NonInteractive -ExecutionPolicy Bypass -File C:\Users\rocio\Documents\contaflow\scripts\backup-contaflow.ps1"

$Trigger = New-ScheduledTaskTrigger -Daily -At 02:00

$Principal = New-ScheduledTaskPrincipal `
  -UserId "rocio" `
  -LogonType Interactive

Register-ScheduledTask `
  -TaskName "ContaFlow Backup Diario" `
  -Description "Copia contaflow.db y archivos adjuntos a Google Drive" `
  -Action $Action `
  -Trigger $Trigger `
  -Principal $Principal `
  -Force
```

Verificá que quedó registrada:
```powershell
Get-ScheduledTask -TaskName "ContaFlow Backup Diario"
```

Ejecutar manualmente para probar:
```powershell
Start-ScheduledTask -TaskName "ContaFlow Backup Diario"
Get-ScheduledTaskInfo -TaskName "ContaFlow Backup Diario"
```

---

### Opción B — Desde la interfaz gráfica (Programador de Tareas)

1. Abrir **Programador de Tareas** (buscar en inicio: "Programador de Tareas")
2. Click en **"Crear tarea básica..."** (panel derecho)
3. **Nombre**: `ContaFlow Backup Diario`  
   **Descripción**: `Copia contaflow.db y archivos a Google Drive`
4. **Desencadenador**: Diariamente, a las **02:00**
5. **Acción**: Iniciar un programa
   - **Programa**: `powershell.exe`
   - **Argumentos**: `-NonInteractive -ExecutionPolicy Bypass -File C:\Users\rocio\Documents\contaflow\scripts\backup-contaflow.ps1`
6. Click en **Finalizar**
7. Click derecho en la tarea → **Ejecutar** para probar

---

## Verificación de integridad del backup

Después de que se ejecute la tarea, comprobá que el backup funciona:

```powershell
# Reemplazar FECHA y HORA por los valores del backup
$backup = "G:\Mi unidad\ContaFlow Backups\2026-12-09\contaflow-02-00.db"
node -e "
const { createClient } = require('@libsql/client');
const c = createClient({ url: 'file:///$backup' });
c.execute('PRAGMA integrity_check').then(r => console.log('Integridad:', r.rows[0][0]));
c.execute('SELECT COUNT(*) FROM facturas_recibidas').then(r => console.log('Facturas recibidas:', r.rows[0][0]));
"
```

---

## Alertas recomendadas

- Revisar **semanalmente** que la carpeta del Drive tenga archivos del día anterior.
- Retención: **30 días** de backups diarios (eliminar manualmente los más viejos).
- Si Google Drive no está activo, el script falla con error claro (ver código).

---

## Estado al 2026-12-09

| Prueba | Resultado |
|--------|-----------|
| Script copia DB | ✅ |
| Integridad DB backup (`PRAGMA integrity_check`) | ✅ ok |
| Tamaño DB | 2.3 MB |
| facturas-pdf/ | pendiente (carpeta no existe aún) |
| datos/ | pendiente (carpeta no existe aún) |
| Tarea programada configurada | ⬜ a configurar por el usuario |
