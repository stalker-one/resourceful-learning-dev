# Client (React + Vite).
#
# Three targets:
#   dev   — Vite dev server with HMR; source is bind-mounted by docker-compose.dev.yml
#   build — compiles the static bundle (intermediate)
#   prod  — nginx serving the bundle; the edge nginx in the prod profile proxies to this

# ---------------------------------------------------------------------------------------------
FROM node:24-alpine AS base
WORKDIR /app
# Same npm as the developers' machines. The lock files carry the file: override for the canvas
# stub (client), which newer npm releases reject in `npm ci`; the version that wrote the lock
# installs it reproducibly.
ARG NPM_VERSION=11.6.1
RUN npm install -g "npm@${NPM_VERSION}" --no-audit --no-fund
ENV NODE_ENV=development
COPY package.json package-lock.json ./

# ---------------------------------------------------------------------------------------------
FROM base AS dev
RUN npm ci
COPY . .
EXPOSE 5173
# --host so the dev server binds inside the container; the proxy target comes from the
# environment (VITE_APP_DEV_API_URL=http://server:5002/api) so /api reaches the server container.
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]

# ---------------------------------------------------------------------------------------------
FROM base AS build
RUN npm ci
COPY . .
# Build-time API base baked into the bundle. In the prod profile the edge nginx serves both the
# bundle and /api from one origin, so a relative path is correct and avoids CORS entirely.
ARG VITE_APP_API_URL=/api
ENV VITE_APP_API_URL=${VITE_APP_API_URL}
# Analytics measurement id (#596). Every `VITE_*` value is read by Vite at **build** time and
# baked into the bundle, and a Docker build sees none of the host's `.env` unless it is passed in
# as a build arg — so setting this on the server and restarting does nothing at all, and setting
# it and rebuilding did nothing either until it was declared here (#702).
# Empty by default: no id means no analytics and no cookie banner, which is the right behaviour
# for a build that was never given one.
ARG VITE_GA_MEASUREMENT_ID=""
ENV VITE_GA_MEASUREMENT_ID=${VITE_GA_MEASUREMENT_ID}
RUN npm run build

# ---------------------------------------------------------------------------------------------
FROM nginx:alpine AS prod
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
