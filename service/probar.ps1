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

function Predict($archivo, $user = $null, $pass = $null) {
  $curlArgs = @('-s', '-o', 'NUL', '-w', '%{http_code}', '-F', "file=@$PSScriptRoot\samples\$archivo")
  if ($user) { $curlArgs += @('-u', "${user}:${pass}") }
  return (& curl.exe @curlArgs "$Url/predict")
}
Check "POST /predict sin credenciales" 401 (Predict 'machete_ok.jpg')
Check "POST /predict recorte OK" 200 (Predict 'sup_mesa_03.jpg' $Usuario $Clave)
Check "POST /predict recorte con golpe" 200 (Predict 'sup_golpes_sintetico.jpg' $Usuario $Clave)

function Veredicto($archivo, $vista) {
  for ($i = 0; $i -lt 2; $i++) {  # un reintento si el túnel no responde
    $j = & curl.exe -s -u "${Usuario}:${Clave}" -F "file=@$PSScriptRoot\samples\$archivo" "$Url/predict?vista=$vista"
    try { $v = ($j | ConvertFrom-Json).verdict; if ($v) { return $v } } catch { }
    Start-Sleep -Seconds 2
  }
  return "sin respuesta"
}
Check "vista superior: recorte OK" 'OK' (Veredicto 'sup_mesa_03.jpg' 'superior')
function Etiqueta($archivo) {
  for ($i = 0; $i -lt 2; $i++) {
    $j = & curl.exe -s -u "${Usuario}:${Clave}" -F "file=@$PSScriptRoot\samples\$archivo" "$Url/predict"
    try { $e = (($j | ConvertFrom-Json).detections | Select-Object -First 1).label; if ($e) { return $e } } catch { }
    Start-Sleep -Seconds 2
  }
  return "sin respuesta"
}
foreach ($d in 'golpes', 'huellas', 'poros', 'pulido', 'quemada') {
  Check "vista superior: $d (sintetico)" 'DEFECTO' (Veredicto "sup_${d}_sintetico.jpg" 'superior')
  Check "vista superior: clase de $d (modo c)" $d (Etiqueta "sup_${d}_sintetico.jpg")
}
Check "vista lateral: hoja recta" 'OK' (Veredicto 'lateral_recto.jpg' 'lateral')
Check "vista lateral: hoja doblada" 'DEFECTO' (Veredicto 'lateral_doblado.jpg' 'lateral')

Write-Host "`nJSON de /info:"; & curl.exe -s -u "${Usuario}:${Clave}" "$Url/info"; Write-Host ""
Write-Host "`nJSON de /predict (recorte OK, vista superior):"; & curl.exe -s -u "${Usuario}:${Clave}" -F "file=@$PSScriptRoot\samples\sup_mesa_03.jpg" "$Url/predict"; Write-Host ""
Write-Host "`nJSON de /predict (hoja doblada, vista lateral):"; & curl.exe -s -u "${Usuario}:${Clave}" -F "file=@$PSScriptRoot\samples\lateral_doblado.jpg" "$Url/predict?vista=lateral"; Write-Host ""
Write-Host "`nJSON de /predict (golpes, vista superior):"; & curl.exe -s -u "${Usuario}:${Clave}" -F "file=@$PSScriptRoot\samples\sup_golpes_sintetico.jpg" "$Url/predict"; Write-Host ""
if ($fallos -eq 0) { Write-Host "Todo listo para la prueba en vivo." -ForegroundColor Green } else { Write-Host "$fallos prueba(s) fallaron." -ForegroundColor Red; exit 1 }
