# Guía: servicio en Docker + túnel ngrok (compu de Yajaira)

Tiempo estimado: 20 minutos la primera vez.

## Lo que pide el enunciado

| Prueba del profesor | Respuesta esperada |
|---|---|
| `curl -i https://<url>/health` | 200 · `{"status":"ok"}` |
| `curl -i https://<url>/info` | 401 |
| `curl -i -u usuario:clave https://<url>/info` | 200 · JSON con equipo, estación, versión y timestamp |

El servicio expone **solo esos dos endpoints**. `/docs`, `/redoc` y `/openapi.json` están apagados y responden 404.

## 1. Instalar (una sola vez)

1. **Docker Desktop**: https://www.docker.com/products/docker-desktop/ — instalar, abrirlo y esperar a que diga *Engine running*.
2. **Cuenta de ngrok** (gratis): https://dashboard.ngrok.com/signup
3. En el dashboard de ngrok:
   - **Getting Started → Your Authtoken** → copiar el token.
   - **Domains** → copiar el dominio fijo (termina en `.ngrok-free.dev` o `.ngrok-free.app`). Ese dominio no cambia nunca: es el que va en la portada del PDF.

## 2. Levantar todo con un solo comando

Abrir **PowerShell** en la carpeta `service` del repo (en el Explorador: clic derecho dentro de la carpeta → *Abrir en Terminal*) y correr:

```powershell
powershell -ExecutionPolicy Bypass -File .\iniciar.ps1
```

En macOS / Linux:

```bash
./iniciar.sh
```

La primera vez pide 3 datos y crea el archivo `.env` (no se sube a GitHub):

1. Authtoken de ngrok
2. Dominio de ngrok
3. Contraseña para `/info` (sin tildes ni ñ)

Después construye la imagen (API + dashboard), levanta la API y el túnel, espera a que la API esté sana y corre las pruebas contra la URL pública. Si todo sale **OK**, el servicio ya está publicado.

Las siguientes veces solo se corre el mismo comando; ya no pregunta nada.

## 3. Comandos útiles

```bash
docker compose ps            # estado: api "healthy", tunel "running"
docker compose logs -f tunel # ver el túnel en vivo (Ctrl+C para salir)
docker compose down          # apagar todo
```

Dashboard: la URL del túnel o http://localhost:8000 (el script la abre sola). El navegador pide `API_USER` y `API_PASS` del `.env`.

La primera vez que se abre el link de ngrok en un navegador sale una página de aviso de ngrok: presionar **Visit Site**.

Panel local de ngrok (cada petición que llega): http://localhost:4040

Para cambiar la contraseña: editar `API_PASS` en `service/.env` y correr `docker compose up -d --force-recreate api`.

## 4. Verificar desde afuera

Desde otra red (por ejemplo, el celular con datos o la compu de otro integrante):

```powershell
# Windows
.\probar.ps1 https://<dominio> imacasa maiz-pc08
```

```bash
# macOS / Linux
./probar.sh https://<dominio> imacasa maiz-pc08
```

Todas las líneas deben salir en **OK**. Tomar captura de esta salida y de los tres `curl -i` para la Fig. 9 del reporte.

## 5. El día de la clase

- Llegar con la compu cargada y conectada a internet estable (mejor cable o hotspot propio que el Wi-Fi del aula).
- **Desactivar la suspensión**: Windows → Configuración → Sistema → Energía → "Nunca". macOS → `caffeinate -d` en una terminal.
- Abrir Docker Desktop y correr `docker compose up -d` 15 minutos antes. Correr `probar.ps1` / `probar.sh` una vez.
- Los contenedores tienen `restart: unless-stopped`: si Docker se reinicia, vuelven solos.

## Problemas comunes

| Síntoma | Causa y arreglo |
|---|---|
| `ERR_NGROK_4018` / `authentication failed` | Token mal copiado en `.env`. Copiarlo de nuevo, `docker compose up -d`. |
| `ERR_NGROK_108` (sesión ya abierta) | El túnel está corriendo en otra compu con la misma cuenta. Cerrarlo allá. |
| `failed to bind ... domain` | `NGROK_URL` no coincide con el dominio de **tu** cuenta. Copiarlo de Dashboard → Domains. |
| En el navegador sale una página de advertencia de ngrok | Normal en el plan gratis para navegadores. `curl` no la ve. |
| `/info` devuelve 401 aun con clave | Revisar `API_PASS` en `.env` y reiniciar: `docker compose up -d --force-recreate api`. |
| Puerto 8000 ocupado | Cambiar `"8000:8000"` por `"8080:8000"` en `docker-compose.yml` (el túnel no cambia). |

## Plan B si ngrok falla en clase

```bash
docker run --rm cloudflare/cloudflared:latest tunnel --url http://host.docker.internal:8000
```

Da una URL `https://<algo>.trycloudflare.com` al instante, sin cuenta. Desventaja: cambia cada vez que se reinicia, así que hay que avisarle al profesor la URL nueva.
