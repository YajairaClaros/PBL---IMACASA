#!/usr/bin/env bash
# Levanta el servicio PC08 + túnel ngrok y lo prueba.
# Uso (en la carpeta service):  ./iniciar.sh
set -e
cd "$(dirname "$0")"
fallar() { echo "$1"; exit 1; }

command -v docker >/dev/null || fallar "Docker no está instalado. Instala Docker Desktop y vuelve a correr este script."
docker info >/dev/null 2>&1 || fallar "Docker Desktop no está abierto. Ábrelo y vuelve a correr este script."

if [ ! -f .env ]; then
  echo "Primera vez: necesito 3 datos (sin tildes ni ñ)."
  read -rp "1) Authtoken de ngrok: " token
  read -rp "2) Dominio de ngrok (ej. abc-123.ngrok-free.dev): " dominio
  read -rp "3) Contraseña para /info (ej. maiz-pc08): " clave
  dominio="${dominio#https://}"; dominio="${dominio#http://}"; dominio="${dominio%/}"
  printf "API_USER=imacasa\nAPI_PASS=%s\nNGROK_AUTHTOKEN=%s\nNGROK_URL=https://%s\nCORS_ORIGINS=*\n" "$clave" "$token" "$dominio" > .env
  echo ".env creado."
fi

set -a; . ./.env; set +a
for k in API_USER API_PASS NGROK_AUTHTOKEN NGROK_URL; do
  v="${!k}"
  if [ -z "$v" ] || [[ "$v" == *pegar* ]] || [[ "$v" == *tu-dominio* ]]; then fallar "Falta $k en .env."; fi
done

echo; echo "Construyendo y levantando contenedores (la primera vez tarda 2-3 minutos)..."
docker compose up -d --build

printf "Esperando a que la API esté lista"
for i in $(seq 1 30); do
  estado=$(docker inspect -f '{{.State.Health.Status}}' pc08-api 2>/dev/null || true)
  [ "$estado" = "healthy" ] && break
  printf "."; sleep 2
done
echo " $estado"
[ "$estado" = "healthy" ] || fallar "La API no arrancó. Mira: docker compose logs api"

sleep 5
echo; echo "Últimas líneas del túnel:"; docker compose logs --tail 5 tunel
echo; echo "Probando a través del túnel:"; ./probar.sh "$NGROK_URL" "$API_USER" "$API_PASS"
echo; echo "URL pública: $NGROK_URL"
echo "Dashboard:   http://localhost:3000  (supervisor / maiz2026)"
echo "Panel de peticiones: http://localhost:4040"
(command -v open >/dev/null && open http://localhost:3000) || (command -v xdg-open >/dev/null && xdg-open http://localhost:3000) || true
echo "Para apagar: docker compose down"
