# syntax=docker/dockerfile:1
#
# One build recipe, seven images.
#
# The component code, the contracts package and the Prisma client are identical
# for every service, so duplicating a 40-line Dockerfile seven times would only
# create drift. Compose builds this file once per component with a different
# SERVICE build arg, producing independent, separately deployable images:
#
#   gallery-auth, gallery-album, gallery-upload, gallery-worker,
#   gallery-notification, gallery-report, gallery-payment
#
# The command is the only thing that differs between them.
#
# Build a single component by hand:
#   docker build -f docker/Dockerfile --build-arg SERVICE=services/album -t gallery-album .

FROM node:22-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/common/package.json packages/common/package.json
COPY packages/db/package.json packages/db/package.json
COPY services/auth/package.json services/auth/package.json
COPY services/album/package.json services/album/package.json
COPY services/upload/package.json services/upload/package.json
COPY services/worker/package.json services/worker/package.json
COPY services/notification/package.json services/notification/package.json
COPY services/report/package.json services/report/package.json
COPY services/payment/package.json services/payment/package.json
COPY apps/web/package.json apps/web/package.json
COPY tests/integration/package.json tests/integration/package.json
RUN npm ci --no-audit --no-fund

FROM deps AS source
COPY tsconfig.base.json ./
COPY packages ./packages
COPY services ./services
RUN npx prisma generate --schema packages/db/prisma/schema.prisma

FROM source AS runtime
ARG SERVICE
ENV SERVICE=${SERVICE}
ENV NODE_ENV=production
# Healthchecks use busybox wget from the alpine base image.
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-4010}/health" >/dev/null 2>&1 || exit 1
CMD ["sh", "-c", "exec npx tsx \"$SERVICE/src/index.ts\""]
