# Levanta el servicio PC08 + túnel ngrok y lo prueba.
# Uso (en la carpeta service):  powershell -ExecutionPolicy Bypass -File .\iniciar.ps1
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot

function Fallar($msg) { Write-Host $msg -ForegroundColor Red; exit 1 }

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Fallar "Docker no está instalado. Instala Docker Desktop y vuelve a correr este script." }
docker info *> $null
if ($LASTEXITCODE -ne 0) { Fallar "Docker Desktop no está abierto. Ábrelo, espera a que diga 'Engine running' y vuelve a correr este script." }

if (-not (Test-Path .env)) {
  Write-Host "Primera vez: necesito 3 datos (sin tildes ni ñ)." -ForegroundColor Cyan
  $token   = (Read-Host "1) Authtoken de ngrok").Trim()
  $dominio = (Read-Host "2) Dominio de ngrok (ej. abc-123.ngrok-free.dev)").Trim() -replace '^https?://', '' -replace '/$', ''
  $clave   = (Read-Host "3) Contraseña para /info (ej. maiz-pc08)").Trim()
  @("API_USER=imacasa", "API_PASS=$clave", "NGROK_AUTHTOKEN=$token", "NGROK_URL=https://$dominio", "CORS_ORIGINS=*") |
    Set-Content -Encoding ascii .env
  Write-Host ".env creado." -ForegroundColor Green
}

$cfg = @{}
Get-Content .env | ForEach-Object { if ($_ -match '^\s*([^#=]+)=(.*)$') { $cfg[$matches[1].Trim()] = $matches[2].Trim() } }
foreach ($k in 'API_USER', 'API_PASS', 'NGROK_AUTHTOKEN', 'NGROK_URL') {
  if (-not $cfg[$k] -or $cfg[$k] -like '*pegar*' -or $cfg[$k] -like '*tu-dominio*') { Fallar "Falta $k en .env. Ábrelo con el Bloc de notas y complétalo." }
}

Write-Host "`nConstruyendo y levantando contenedores (la primera vez tarda 2-3 minutos)..." -ForegroundColor Cyan
docker compose up -d --build --remove-orphans
if ($LASTEXITCODE -ne 0) { Fallar "docker compose falló. Revisa el mensaje de arriba." }

Write-Host "Esperando a que la API esté lista..." -NoNewline
for ($i = 0; $i -lt 30; $i++) {
  $estado = docker inspect -f '{{.State.Health.Status}}' pc08-api 2>$null
  if ($estado -eq 'healthy') { break }
  Write-Host "." -NoNewline; Start-Sleep 2
}
Write-Host " $estado"
if ($estado -ne 'healthy') { Fallar "La API no arrancó. Mira: docker compose logs api" }

Start-Sleep 5
Write-Host "`nÚltimas líneas del túnel:" -ForegroundColor Cyan
docker compose logs --tail 5 tunel

Write-Host "`nProbando a través del túnel:" -ForegroundColor Cyan
& "$PSScriptRoot\probar.ps1" $cfg.NGROK_URL $cfg.API_USER $cfg.API_PASS

Write-Host "`nURL pública: $($cfg.NGROK_URL)" -ForegroundColor Green
Write-Host "Dashboard:   $($cfg.NGROK_URL)  (usuario y contraseña del .env)" -ForegroundColor Green
Write-Host "Panel de peticiones: http://localhost:4040"
Start-Process $cfg.NGROK_URL
Write-Host "Para apagar: docker compose down"
