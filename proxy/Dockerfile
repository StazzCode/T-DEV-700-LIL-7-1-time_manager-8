# Railway seulement : Compose monte son Caddyfile dans l'image caddy officielle.
FROM caddy:2-alpine AS prod
RUN apk upgrade --no-cache
COPY Caddyfile.railway /etc/caddy/Caddyfile
