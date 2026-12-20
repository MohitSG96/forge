# syntax=docker/dockerfile:1
# Same shape for every Node golden path: build with pnpm, run on distroless as UID 10001 with
# a read-only root filesystem. Base images are pinned by digest; Renovate/Dependabot bump them.

FROM docker.io/library/node:22.24.0-trixie-slim@sha256:8aab0e10f343ab58893adc2250a47ec2bd1d3bf0d255e2d971a3045abbaea4e1 AS base
ENV CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY prisma ./prisma

# Compile TypeScript (the postinstall step generates the Prisma client).
FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# Runtime dependencies only; includes the Prisma CLI for the migration init container.
FROM base AS prod-deps
RUN pnpm install --frozen-lockfile --prod

FROM gcr.io/distroless/nodejs22-debian13:nonroot@sha256:985b7a195968208e02e7af9713e0941b395b71a0cc861f218991076a73a28533
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=prod-deps /app/package.json /app/prisma.config.ts ./
COPY --from=prod-deps /app/prisma ./prisma
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER 10001:10001
EXPOSE 8080
# The image entrypoint is node; migrations run as: node_modules/prisma/build/index.js migrate deploy
CMD ["dist/main.js"]
