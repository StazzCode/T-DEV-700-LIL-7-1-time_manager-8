#!/usr/bin/env bash
# Démarre les images de production derrière le proxy et vérifie le parcours réel :
# front servi, API jointe, accès refusé sans session, connexion, accès autorisé.
# Usage : IMAGE_TAG=local scripts/smoke.sh   (après `npm ci` dans backend/)
set -euo pipefail
cd "$(dirname "$0")/.."

export IMAGE_TAG="${IMAGE_TAG:?IMAGE_TAG manquant, par exemple local}"
export SMOKE_PORT="${SMOKE_PORT:-8088}" SMOKE_DB_PORT="${SMOKE_DB_PORT:-5433}"
base="http://localhost:$SMOKE_PORT"
tmp=$(mktemp -d)
compose() {
  docker compose -p time-manager-smoke -f docker-compose.prod.yml -f docker-compose.smoke.yml "$@"
}
cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then compose logs --no-color --tail 100 || true; fi
  compose down -v --remove-orphans >/dev/null 2>&1 || true
  rm -rf "$tmp"
  exit "$status"
}
trap cleanup EXIT

# check <description> <code attendu> <texte attendu dans le corps> <arguments curl...>
check() {
  local name=$1 want=$2 text=$3 got
  shift 3
  : >"$tmp/body"
  got=$(curl -sS --max-time 10 -o "$tmp/body" -w '%{http_code}' "$@") || got="curl en échec"
  if [ "$got" != "$want" ] || [[ "$(<"$tmp/body")" != *"$text"* ]]; then
    echo "KO  $name : attendu $want avec « $text », reçu $got"
    head -c 500 "$tmp/body" 2>/dev/null || true
    exit 1
  fi
  echo "OK  $name ($got)"
}

compose up -d --wait --wait-timeout 60 db
(
  cd backend
  export DATABASE_URL="postgresql://postgres:postgres@localhost:$SMOKE_DB_PORT/postgres"
  npx prisma db init --yes >"$tmp/init" 2>&1 || { cat "$tmp/init"; exit 1; }
  npm run --silent seed
)
compose up -d --wait --wait-timeout 90

json=(-H 'Content-Type: application/json' -H "Origin: $base")
# Premier manager du seed.
manager=$(compose exec -T db psql -U postgres -Atc \
  "select email from \"User\" where role = 'manager' order by email limit 1")

check "front servi par le proxy" 200 'id="root"' "$base/"
check "route du front inconnue du serveur" 200 'id="root"' "$base/une/page"
check "API jointe par le proxy" 200 'Hello World' "$base/api/v1"
check "API refusée sans session" 401 '' "$base/api/v1/users"
check "inscription publique fermée" 400 '' "${json[@]}" \
  -d '{"email":"smoke@trinity-market.example","password":"smoke-password","name":"Smoke"}' \
  "$base/api/v1/auth/sign-up/email"
check "mauvais mot de passe refusé" 401 '' "${json[@]}" \
  -d "{\"email\":\"$manager\",\"password\":\"mauvais-mot-de-passe\"}" \
  "$base/api/v1/auth/sign-in/email"
check "connexion d'un manager" 200 "$manager" "${json[@]}" -c "$tmp/cookies" \
  -d "{\"email\":\"$manager\",\"password\":\"demo1234\"}" "$base/api/v1/auth/sign-in/email"
check "API ouverte avec la session" 200 '' -b "$tmp/cookies" "$base/api/v1/users"
