# Uso: .\probar.ps1 https://tu-dominio.ngrok-free.dev imacasa maiz-pc08
param([Parameter(Mandatory)][string]$Url, [Parameter(Mandatory)][string]$Usuario, [Parameter(Mandatory)][string]$Clave)
$Url = $Url.TrimEnd('/')
$fallos = 0

function Codigo($ruta, $user = $null, $pass = $null) {
  $curlArgs = @('-s', '-o', 'NUL', '-w', '%{http_code}')
  if ($user) { $curlArgs += @('-u', "${user}:${pass}") }
  return (& curl.exe @curlArgs "$Url$ruta")
}
function Check($nombre, $esperado, $obtenido) {
  if ("$esperado" -eq "$obtenido") { Write-Host "  OK    $nombre -> $obtenido" -ForegroundColor Green }
  else { Write-Host "  FALLA $nombre -> $obtenido (esperado $esperado)" -ForegroundColor Red; $script:fallos++ }
}

Write-Host "Probando $Url"
Check "GET /health sin credenciales" 200 (Codigo '/health')
Check "cuerpo de /health" '{"status":"ok"}' (& curl.exe -s "$Url/health")
Check "GET /info sin credenciales" 401 (Codigo '/info')
Check "GET /info clave incorrecta" 401 (Codigo '/info' $Usuario 'incorrecta')
Check "GET /info con credenciales" 200 (Codigo '/info' $Usuario $Clave)
Check "GET /docs (no debe existir)" 404 (Codigo '/docs')
Check "GET /openapi.json (no debe existir)" 404 (Codigo '/openapi.json')

Write-Host "`nJSON de /info:"; & curl.exe -s -u "${Usuario}:${Clave}" "$Url/info"; Write-Host ""
if ($fallos -eq 0) { Write-Host "Todo listo para la prueba en vivo." -ForegroundColor Green } else { Write-Host "$fallos prueba(s) fallaron." -ForegroundColor Red; exit 1 }
