# Server (Express + TypeScript).
#
# Targets:
#   dev   — `npm run dev` (tsx watch) with the source bind-mounted by docker-compose.dev.yml
#   build — compiles src/ (TypeScript + the legacy JavaScript under src/legacy) to dist/
#   prod  — production dependencies + dist/ only, non-root, `npm start` (node dist/main.js)
#
# TLS is not handled here: the host nginx reverse proxy in front of the stack owns certificates.

# ---------------------------------------------------------------------------------------------
FROM node:24-alpine AS base
WORKDIR /app
# Same npm as the developers' machines. The lock files carry the file: override for the canvas
# stub (client), which newer npm releases reject in `npm ci`; the version that wrote the lock
# installs it reproducibly.
ARG NPM_VERSION=11.6.1
RUN npm install -g "npm@${NPM_VERSION}" --no-audit --no-fund
COPY package.json package-lock.json ./

# ---------------------------------------------------------------------------------------------
FROM base AS dev
ENV NODE_ENV=development
RUN npm ci
COPY . .
EXPOSE 5002
CMD ["npm", "run", "dev"]

# ---------------------------------------------------------------------------------------------
FROM base AS build
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---------------------------------------------------------------------------------------------
FROM base AS prod
ENV NODE_ENV=production
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY scripts ./scripts
# The grade boundary tables the Grade Target calculator reads (built by scripts/grade-boundaries).
COPY data ./data
# Uploads live on a volume; the directory must exist and be writable by the runtime user.
RUN mkdir -p /app/uploads && chown -R node:node /app
USER node
EXPOSE 5002
# /api/health returns 503 until MongoDB is connected, so wget's non-2xx failure is the signal.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5002/api/health >/dev/null || exit 1
CMD ["npm", "start"]
