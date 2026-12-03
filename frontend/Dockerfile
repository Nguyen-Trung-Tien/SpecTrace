# Stage 1: Prune monorepo for @spectrace/web
FROM node:22-alpine AS pruner
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
COPY . .
RUN npx turbo@2.4.4 prune @spectrace/web --docker

# Stage 2: Install dependencies from pruned lockfile
FROM node:22-alpine AS installer
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --frozen-lockfile

# Stage 3: Build @spectrace/shared and @spectrace/web standalone output
FROM node:22-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
COPY --from=installer /app/ .
COPY --from=pruner /app/out/full/ .

ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
ARG NEXT_PUBLIC_APP_NAME=SpecTrace
ARG NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_PUBLIC_APP_NAME=${NEXT_PUBLIC_APP_NAME}
ENV NEXT_PUBLIC_ENABLE_DEMO_LOGIN=${NEXT_PUBLIC_ENABLE_DEMO_LOGIN}
ENV NEXT_STANDALONE=true
ENV NEXT_TELEMETRY_DISABLED=1

RUN pnpm turbo run build --filter=@spectrace/web...

# Stage 4: Production runner (non-root nodejs UID 1001)
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nodejs

COPY --from=builder --chown=nodejs:nodejs /app/frontend/.next/standalone ./
COPY --from=builder --chown=nodejs:nodejs /app/frontend/.next/static ./frontend/.next/static
COPY --from=builder --chown=nodejs:nodejs /app/frontend/public ./frontend/public

USER nodejs
EXPOSE 3000

CMD ["node", "frontend/server.js"]
