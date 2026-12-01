FROM node:22-alpine AS base
WORKDIR /app

# Install workspace manifests
COPY package.json package-lock.json* ./
COPY apps/api/package.json ./apps/api/
COPY packages/config/package.json ./packages/config/
COPY packages/types/package.json ./packages/types/

RUN npm ci --workspace=@ementaris/api --workspace=@ementaris/config --workspace=@ementaris/types --include-workspace-root

# Copy source
COPY tsconfig.base.json ./
COPY packages/types ./packages/types
COPY packages/config ./packages/config
COPY apps/api ./apps/api

# Build workspace packages and generate Prisma client
RUN mkdir -p /app/apps/api/node_modules \
  && npm run build --workspace=@ementaris/types \
  && npm run build --workspace=@ementaris/config \
  && npm run db:generate --workspace=@ementaris/api \
  && npm run build --workspace=@ementaris/api

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=base /app/package.json ./
COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app/packages/types/package.json ./packages/types/
COPY --from=base /app/packages/types/dist ./packages/types/dist
COPY --from=base /app/packages/config/package.json ./packages/config/
COPY --from=base /app/packages/config/dist ./packages/config/dist
COPY --from=base /app/apps/api/package.json ./apps/api/
COPY --from=base /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=base /app/apps/api/dist ./apps/api/dist
COPY --from=base /app/apps/api/prisma ./apps/api/prisma

EXPOSE 3001
CMD ["sh", "-c", "npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma && (sleep 10 && node apps/api/dist/scripts/seed-demo-end-to-end.js && node apps/api/dist/scripts/cleanup-and-translate-ptbr.js || true) & exec node apps/api/dist/main.js"]
