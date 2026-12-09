# backup-contaflow.ps1
# Backup diario de ContaFlow: contaflow.db + facturas-pdf/ + datos/
# Destino: carpeta de Google Drive para Escritorio (ajustar $DriveBase si la letra cambia)
#
# Para configurar la tarea programada automatica ver docs/backup-diario.md

param(
    [string]$DriveBase = "G:\Mi unidad\ContaFlow Backups"
)

$Origen  = "C:\Users\rocio\Documents\contaflow"
$Fecha   = Get-Date -Format "yyyy-MM-dd"
$Hora    = Get-Date -Format "HH-mm"

# Destino del dia
$Destino = Join-Path $DriveBase $Fecha
if (-not (Test-Path $DriveBase)) {
    Write-Error "ERROR: No existe la carpeta de destino '$DriveBase'. Verificar que Google Drive para Escritorio este activo."
    exit 1
}
if (-not (Test-Path $Destino)) {
    New-Item -ItemType Directory -Force $Destino | Out-Null
}

# 1. Backup de la base de datos con timestamp
$dbSrc  = Join-Path $Origen "contaflow.db"
$dbDest = Join-Path $Destino "contaflow-$Hora.db"
Copy-Item $dbSrc $dbDest -Force
Write-Host "DB copiada: $dbDest"

# 2. Carpeta facturas-pdf
$pdfSrc = Join-Path $Origen "facturas-pdf"
if (Test-Path $pdfSrc) {
    robocopy $pdfSrc (Join-Path $Destino "facturas-pdf") /MIR /NFL /NDL /NJH /NJS | Out-Null
    Write-Host "facturas-pdf sincronizada"
}

# 3. Carpeta datos
$datosSrc = Join-Path $Origen "datos"
if (Test-Path $datosSrc) {
    robocopy $datosSrc (Join-Path $Destino "datos") /MIR /NFL /NDL /NJH /NJS | Out-Null
    Write-Host "datos sincronizada"
}

Write-Host "Backup $Fecha $Hora completado OK." -ForegroundColor Green
