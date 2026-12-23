# syntax=docker/dockerfile:1
#
# Web application image.
#
# The browser talks to each component through its published HTTP interface, so
# the public component URLs are baked in at build time (Next.js inlines
# NEXT_PUBLIC_* values into the client bundle).

FROM node:22-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat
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

FROM deps AS builder
WORKDIR /app
ARG NEXT_PUBLIC_AUTH_URL=http://localhost:4010
ARG NEXT_PUBLIC_ALBUM_URL=http://localhost:4011
ARG NEXT_PUBLIC_UPLOAD_URL=http://localhost:4012
ARG NEXT_PUBLIC_NOTIFICATION_URL=http://localhost:4014
ARG NEXT_PUBLIC_REPORT_URL=http://localhost:4015
ARG NEXT_PUBLIC_PAYMENT_URL=http://localhost:4016
ENV NEXT_PUBLIC_AUTH_URL=$NEXT_PUBLIC_AUTH_URL \
    NEXT_PUBLIC_ALBUM_URL=$NEXT_PUBLIC_ALBUM_URL \
    NEXT_PUBLIC_UPLOAD_URL=$NEXT_PUBLIC_UPLOAD_URL \
    NEXT_PUBLIC_NOTIFICATION_URL=$NEXT_PUBLIC_NOTIFICATION_URL \
    NEXT_PUBLIC_REPORT_URL=$NEXT_PUBLIC_REPORT_URL \
    NEXT_PUBLIC_PAYMENT_URL=$NEXT_PUBLIC_PAYMENT_URL \
    NEXT_TELEMETRY_DISABLED=1
COPY tsconfig.base.json ./
COPY packages/contracts ./packages/contracts
COPY apps/web ./apps/web
RUN npm run build -w @gallery/web

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000
RUN apk add --no-cache libc6-compat
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY --from=builder /app/apps/web ./apps/web
WORKDIR /app/apps/web
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/ >/dev/null 2>&1 || exit 1
CMD ["npx", "next", "start", "-p", "3000"]
