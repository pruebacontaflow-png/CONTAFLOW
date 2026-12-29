# Crea la tarea del Programador de tareas de Windows: ContaFlow - Sincronizacion 00hs
#   - todos los dias a las 00:00 (hora de esta PC: tiene que estar en hora de Argentina)
#   - si la PC estaba apagada a las 00:00, corre apenas se puede (StartWhenAvailable)
#   - tambien al iniciar sesion (3 minutos despues) y solo corre si la de hoy no se hizo
# Se desinstala con scripts/desinstalar-tarea-programada.ps1. No necesita permisos de administrador.
$nombre = "ContaFlow - Sincronizacion 00hs"
$script = Join-Path $PSScriptRoot "sincronizar-contaflow.ps1"
$accion = New-ScheduledTaskAction -Execute "powershell.exe" -Argument ("-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"{0}`"" -f $script)
$diaria = New-ScheduledTaskTrigger -Daily -At "00:00"
$config = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew
$desc = "Sincroniza ContaFlow con el Drive (facturas de proveedores y comprobantes de pago). Ver docs/conexion-google-drive.md"
$ErrorActionPreference = "Stop"
$conInicio = $true
try {
    # Con aviso extra al iniciar sesion (a veces Windows pide administrador para este disparador)
    $alIniciar = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    $alIniciar.Delay = "PT3M"
    Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger @($diaria, $alIniciar) -Settings $config -Description $desc -Force | Out-Null
} catch {
    $conInicio = $false
    try {
        # Solo diaria a las 00:00; StartWhenAvailable la corre al prender la PC si estaba apagada.
        Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $diaria -Settings $config -Description $desc -Force | Out-Null
    } catch {
        Write-Host "No se pudo crear la tarea: $($_.Exception.Message)" -ForegroundColor Red
        exit 1
    }
}
Write-Host "Tarea creada: $nombre" $(if ($conInicio) { "(00:00 y al iniciar sesion)" } else { "(00:00; si la PC estaba apagada corre al prenderla)" })
Get-ScheduledTask -TaskName $nombre | Get-ScheduledTaskInfo | Select-Object NextRunTime | Format-List
