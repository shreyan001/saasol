# Hardened multi-stage Docker build for SASSOL Confidential Inference Enclave
# Build from repository root:
#   docker build -f docker/inference-enclave/Dockerfile .
# Or via docker compose:
#   docker compose -f docker/docker-compose.yml build

FROM node:22-alpine AS builder

WORKDIR /workspace

# Copy workspace manifests & lockfile for reproducible install
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/tsconfig.json ./packages/shared/
COPY agent/package.json agent/tsconfig.json ./agent/
COPY web/package.json ./web/

RUN npm ci --workspace=@sassol/shared --workspace=@sassol/agent

# Copy source for @sassol/shared and @sassol/agent only
COPY packages/shared/src ./packages/shared/src
COPY agent/src ./agent/src

RUN npm run build --workspace=@sassol/shared && \
    npm run build --workspace=@sassol/agent && \
    npm prune --omit=dev

FROM node:22-alpine AS runtime

RUN apk add --no-cache ca-certificates wget

WORKDIR /app

# Non-root enclave user for minimal attack surface
RUN addgroup -S enclave && adduser -S enclave -G enclave

COPY --from=builder --chown=enclave:enclave /workspace/package.json ./package.json
COPY --from=builder --chown=enclave:enclave /workspace/node_modules ./node_modules
COPY --from=builder --chown=enclave:enclave /workspace/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder --chown=enclave:enclave /workspace/packages/shared/dist ./packages/shared/dist
COPY --from=builder --chown=enclave:enclave /workspace/agent/package.json ./agent/package.json
COPY --from=builder --chown=enclave:enclave /workspace/agent/dist ./agent/dist

ENV NODE_ENV=production
ENV PORT=8787

USER enclave

EXPOSE 8787

CMD ["node", "agent/dist/index.js"]
