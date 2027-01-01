# Railway seulement : Compose monte son Caddyfile dans l'image caddy officielle.
FROM caddy:2-alpine
RUN apk upgrade --no-cache
COPY Caddyfile.railway /etc/caddy/Caddyfile
