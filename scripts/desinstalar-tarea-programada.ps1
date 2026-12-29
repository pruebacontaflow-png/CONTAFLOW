# Quita la tarea "ContaFlow - Sincronizacion 00hs" del Programador de tareas de Windows.
Unregister-ScheduledTask -TaskName "ContaFlow - Sincronizacion 00hs" -Confirm:$false
Write-Host "Tarea eliminada."
