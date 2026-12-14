FROM node:24-alpine AS base
WORKDIR /app
COPY package*.json ./

FROM base AS dev
RUN npm ci
COPY . .
CMD ["npm", "run", "start:dev"]

FROM base AS build
RUN npm ci
COPY . .
RUN npm run build

FROM base AS prod
ENV NODE_ENV=production
# optional : better-auth déclare le CLI prisma en peer optionnel, soit 1,5 Go d'outils de dev
# npm et yarn ne servent plus à l'exécution et portent leurs propres CVE.
RUN npm ci --omit=dev --omit=optional \
  && apk upgrade --no-cache \
  && rm -rf /root/.npm /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn*
COPY --from=build /app/dist ./dist
# 1000 = node
USER 1000
CMD ["node", "dist/main"]
