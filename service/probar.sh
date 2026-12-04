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
check "POST /predict recorte OK" 200 "$(curl -s -o /dev/null -w '%{http_code}' -u "$USER:$PASS" -F "file=@$DIR/samples/sup_mesa_03.jpg" "$URL/predict")"
check "POST /predict recorte con golpe" 200 "$(curl -s -o /dev/null -w '%{http_code}' -u "$USER:$PASS" -F "file=@$DIR/samples/sup_golpes_sintetico.jpg" "$URL/predict")"

veredicto() {  # archivo, vista (un reintento si el túnel no responde)
  for _ in 1 2; do
    v=$(curl -s -u "$USER:$PASS" -F "file=@$DIR/samples/$1" "$URL/predict?vista=$2" | grep -o '"verdict":"[A-Z]*"' | cut -d'"' -f4)
    [ -n "$v" ] && { echo "$v"; return; }
    sleep 2
  done
  echo "sin respuesta"
}
check "vista superior: recorte OK" OK "$(veredicto sup_mesa_03.jpg superior)"
etiqueta() {  # archivo -> clase de la primera caja (modo c)
  for _ in 1 2; do
    e=$(curl -s -u "$USER:$PASS" -F "file=@$DIR/samples/$1" "$URL/predict" | grep -o '"label":"[a-z]*"' | head -1 | cut -d'"' -f4)
    [ -n "$e" ] && { echo "$e"; return; }
    sleep 2
  done
  echo "sin respuesta"
}
for d in golpes huellas poros pulido quemada; do
  check "vista superior: $d (sintetico)" DEFECTO "$(veredicto sup_${d}_sintetico.jpg superior)"
  check "vista superior: clase de $d (modo c)" "$d" "$(etiqueta sup_${d}_sintetico.jpg)"
done
check "vista lateral: hoja recta" OK "$(veredicto lateral_recto.jpg lateral)"
check "vista lateral: hoja doblada" DEFECTO "$(veredicto lateral_doblado.jpg lateral)"

echo; echo "JSON de /info:"; curl -s -u "$USER:$PASS" "$URL/info"; echo
echo; echo "JSON de /predict (recorte OK, vista superior):"; curl -s -u "$USER:$PASS" -F "file=@$DIR/samples/sup_mesa_03.jpg" "$URL/predict"; echo
echo; echo "JSON de /predict (hoja doblada, vista lateral):"; curl -s -u "$USER:$PASS" -F "file=@$DIR/samples/lateral_doblado.jpg" "$URL/predict?vista=lateral"; echo
echo; echo "JSON de /predict (golpes, vista superior):"; curl -s -u "$USER:$PASS" -F "file=@$DIR/samples/sup_golpes_sintetico.jpg" "$URL/predict"; echo
[ $fallos -eq 0 ] && echo "Todo listo para la prueba en vivo." || { echo "$fallos prueba(s) fallaron."; exit 1; }
