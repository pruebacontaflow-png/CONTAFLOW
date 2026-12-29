# Sincronizacion diaria de ContaFlow (00:00, hora de Argentina).
# La lanza el Programador de tareas de Windows (ver scripts/instalar-tarea-programada.ps1 y docs/conexion-google-drive.md).
# Llama a ContaFlow (http://localhost:3000) con la clave AUTOMATICO_API_KEY de .env.local. La clave nunca se muestra ni se guarda en el log.
param([string]$Disparo = "00:00", [string]$Url = "http://localhost:3000")

$raiz = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $raiz "datos"
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
$log = Join-Path $logDir "sync-programada.log"
function Escribir($t) { Add-Content -Path $log -Value ("[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $t) }

$linea = Select-String -Path (Join-Path $raiz ".env.local") -Pattern '^AUTOMATICO_API_KEY=' | Select-Object -First 1
if (-not $linea) { Escribir "Falta AUTOMATICO_API_KEY en .env.local"; exit 2 }
$clave = $linea.Line.Substring($linea.Line.IndexOf("=") + 1).Trim()

# ContaFlow tiene que estar abierto. Si recien se prendio la PC, se espera hasta 10 minutos.
$intentos = 0
while ($true) {
  try {
    $r = Invoke-RestMethod -Method Post -Uri "$Url/api/automatico/ejecutar" -Headers @{ "x-api-key" = $clave } `
         -ContentType "application/json" -Body (@{ disparo = $Disparo } | ConvertTo-Json) -TimeoutSec 1800
    if ($r.omitida) { Escribir "($Disparo) $($r.omitida)" }
    else { Escribir "($Disparo) Facturas: $($r.facturas) | Comprobantes: $($r.comprobantes)" }
    exit 0
  } catch {
    $intentos++
    if ($intentos -ge 10) {
      Escribir "($Disparo) ContaFlow no responde en $Url: la sincronizacion se hace sola al abrir ContaFlow. Detalle: $($_.Exception.Message)"
      exit 1
    }
    Start-Sleep -Seconds 60
  }
}
