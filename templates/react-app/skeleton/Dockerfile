# syntax=docker/dockerfile:1
# Build the static site with pnpm on Node.js 22, serve it with nginx (unprivileged image) as
# UID 10001 on port 8080 with a read-only root filesystem. Base images are pinned by digest;
# Renovate/Dependabot bump them.

FROM docker.io/library/node:22.24.0-trixie-slim@sha256:8aab0e10f343ab58893adc2250a47ec2bd1d3bf0d255e2d971a3045abbaea4e1 AS build
ENV CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# public/config.json (development defaults) becomes the image's default runtime config; in
# Kubernetes the chart mounts the environment's config over /etc/app.
RUN pnpm build && mv dist/config.json /app/config.json

# Mainline (nginx.org's recommended branch): the stable 1.30.6 image carries CRITICAL nginx CVEs
# fixed in 1.30.7, which has no image yet.
FROM docker.io/nginxinc/nginx-unprivileged:1.31.7-alpine-slim@sha256:a8cb0f33d51fa107c96fd2bd3a71aaf564ec131e9d2bdf8700944f0ed8b170d7
COPY nginx/nginx.conf nginx/security-headers.conf /etc/nginx/
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /app/config.json /etc/app/config.json
USER 10001:10001
EXPOSE 8080
# Run nginx directly: the image's entrypoint scripts rewrite files under /etc/nginx, which is
# read-only here, and this nginx.conf needs none of them.
ENTRYPOINT ["nginx", "-g", "daemon off;"]
