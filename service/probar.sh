#!/usr/bin/env bash
# Uso: ./probar.sh https://tu-dominio.ngrok-free.dev imacasa maiz-pc08
URL="${1%/}"; USER="$2"; PASS="$3"
[ -z "$URL" ] || [ -z "$USER" ] || [ -z "$PASS" ] && { echo "Uso: $0 <url> <usuario> <clave>"; exit 1; }

fallos=0
check() {  # nombre, esperado, obtenido
  if [ "$2" = "$3" ]; then echo "  OK    $1 -> $3"; else echo "  FALLA $1 -> $3 (esperado $2)"; fallos=$((fallos+1)); fi
}

echo "Probando $URL"
check "GET /health sin credenciales" 200 "$(curl -s -o /dev/null -w '%{http_code}' "$URL/health")"
check "cuerpo de /health" '{"status":"ok"}' "$(curl -s "$URL/health")"
check "GET /info sin credenciales" 401 "$(curl -s -o /dev/null -w '%{http_code}' "$URL/info")"
check "GET /info clave incorrecta" 401 "$(curl -s -o /dev/null -w '%{http_code}' -u "$USER:incorrecta" "$URL/info")"
check "GET /info con credenciales" 200 "$(curl -s -o /dev/null -w '%{http_code}' -u "$USER:$PASS" "$URL/info")"
check "GET /docs (no debe existir)" 404 "$(curl -s -o /dev/null -w '%{http_code}' "$URL/docs")"
check "GET /openapi.json (no debe existir)" 404 "$(curl -s -o /dev/null -w '%{http_code}' "$URL/openapi.json")"

DIR="$(cd "$(dirname "$0")" && pwd)"
check "POST /predict sin credenciales" 401 "$(curl -s -o /dev/null -w '%{http_code}' -F "file=@$DIR/samples/machete_ok.jpg" "$URL/predict")"
check "POST /predict machete OK" 200 "$(curl -s -o /dev/null -w '%{http_code}' -u "$USER:$PASS" -F "file=@$DIR/samples/machete_ok.jpg" "$URL/predict")"
check "POST /predict machete con defecto" 200 "$(curl -s -o /dev/null -w '%{http_code}' -u "$USER:$PASS" -F "file=@$DIR/samples/machete_defecto_sintetico.jpg" "$URL/predict")"

echo; echo "JSON de /info:"; curl -s -u "$USER:$PASS" "$URL/info"; echo
echo; echo "JSON de /predict (machete con defecto):"; curl -s -u "$USER:$PASS" -F "file=@$DIR/samples/machete_defecto_sintetico.jpg" "$URL/predict"; echo
[ $fallos -eq 0 ] && echo "Todo listo para la prueba en vivo." || { echo "$fallos prueba(s) fallaron."; exit 1; }
