# Crea la tarea del Programador de tareas de Windows: ContaFlow - Sincronizacion 00hs
#   - todos los dias a las 00:00 (hora de esta PC: tiene que estar en hora de Argentina)
#   - si la PC estaba apagada a las 00:00, corre apenas se puede (StartWhenAvailable)
#   - tambien al iniciar sesion (3 minutos despues) y solo corre si la de hoy no se hizo
# Se desinstala con scripts/desinstalar-tarea-programada.ps1. No necesita permisos de administrador.
$nombre = "ContaFlow - Sincronizacion 00hs"
$script = Join-Path $PSScriptRoot "sincronizar-contaflow.ps1"
$accion = New-ScheduledTaskAction -Execute "powershell.exe" -Argument ("-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"{0}`"" -f $script)
$diaria = New-ScheduledTaskTrigger -Daily -At "00:00"
$alIniciar = New-ScheduledTaskTrigger -AtLogOn
$alIniciar.Delay = "PT3M"
$alIniciar.Id = "inicio"
$config = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger @($diaria, $alIniciar) -Settings $config -Description "Sincroniza ContaFlow con el Drive (facturas de proveedores y comprobantes de pago). Ver docs/conexion-google-drive.md" -Force | Out-Null
Write-Host "Tarea creada: $nombre"
Get-ScheduledTask -TaskName $nombre | Get-ScheduledTaskInfo | Select-Object NextRunTime | Format-List
