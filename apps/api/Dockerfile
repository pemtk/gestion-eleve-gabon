# Contexte de construction : la racine du dépôt (docker build -f apps/api/Dockerfile .)
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY packages ./packages
COPY apps/api ./apps/api
RUN npm ci -w @sge/api -w @sge/shared -w @sge/design-tokens
RUN npm run build:packages && npm run build -w @sge/api

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY packages/shared/package.json packages/shared/
COPY packages/design-tokens/package.json packages/design-tokens/
COPY apps/api/package.json apps/api/
RUN npm ci --omit=dev -w @sge/api -w @sge/shared -w @sge/design-tokens
# Certaines dépendances sont installées dans l'application elle-même plutôt qu'à la racine : l'image doit les contenir aussi.
RUN mkdir -p apps/api/node_modules

FROM node:22-alpine
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/packages/shared/package.json /app/packages/shared/
COPY --from=build /app/packages/shared/dist /app/packages/shared/dist
COPY --from=build /app/packages/design-tokens/package.json /app/packages/design-tokens/
COPY --from=build /app/packages/design-tokens/dist /app/packages/design-tokens/dist
COPY --from=build /app/apps/api/package.json /app/apps/api/
COPY --from=build /app/apps/api/dist /app/apps/api/dist
# Migrations SQL appliquées au démarrage (RUN_MIGRATIONS=false pour les jouer à part : npm run db:migrate)
COPY --from=build /app/apps/api/drizzle /app/apps/api/drizzle
# Fichiers téléversés (stockage disque par défaut) : dossier propre à l'utilisateur « node », à monter sur un volume.
RUN mkdir -p /data/files && chown node:node /data/files
ENV FILES_DIR=/data/files
VOLUME /data/files
# Édition locale (deploy/local) : la clé publique de l'éditeur, écrite dans l'image, rend la licence obligatoire. Vide = plateforme hébergée.
ARG LICENSE_PUBLIC_KEY=""
RUN if [ -n "$LICENSE_PUBLIC_KEY" ]; then echo "$LICENSE_PUBLIC_KEY" > /app/apps/api/license-public-key.txt; fi
ARG SCOVIA_VERSION=""
ENV SCOVIA_VERSION=$SCOVIA_VERSION
USER node
EXPOSE 3000
# DATABASE_URL et JWT_SECRET sont obligatoires en production (voir .env.example)
CMD ["node", "apps/api/dist/main.js"]
