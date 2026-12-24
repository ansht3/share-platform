# syntax=docker/dockerfile:1.7
# Multi-stage distroless build for Pass It On Fastify API

FROM node:22-slim AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/tsconfig.json ./packages/shared/
COPY apps/api/package.json apps/api/tsconfig.json ./apps/api/

RUN pnpm install --frozen-lockfile --filter @pass-it-on/shared... --filter @pass-it-on/api...

COPY packages/shared/src ./packages/shared/src
COPY apps/api/src ./apps/api/src

RUN pnpm --filter @pass-it-on/shared build && pnpm --filter @pass-it-on/api build
RUN pnpm --filter @pass-it-on/api --prod deploy /app/pruned

# Distroless non-root runtime stage
FROM gcr.io/distroless/nodejs22-debian12:nonroot AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000
ENV HOST=0.0.0.0

COPY --from=builder --chown=nonroot:nonroot /app/pruned/node_modules ./node_modules
COPY --from=builder --chown=nonroot:nonroot /app/apps/api/dist ./dist
COPY --from=builder --chown=nonroot:nonroot /app/apps/api/package.json ./package.json

EXPOSE 4000
USER nonroot
CMD ["dist/server.js"]
