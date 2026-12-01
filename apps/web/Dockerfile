FROM node:22-alpine AS builder
WORKDIR /app

ARG VITE_API_URL=http://localhost:3001/api/v1
ARG VITE_DEPLOYMENT_MODE=self-hosted
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_DEPLOYMENT_MODE=$VITE_DEPLOYMENT_MODE

COPY package.json package-lock.json* ./
COPY apps/web/package.json ./apps/web/
COPY packages/types/package.json ./packages/types/
COPY packages/i18n/package.json ./packages/i18n/
COPY packages/ui/package.json ./packages/ui/

RUN npm ci --workspace=@ementaris/web --workspace=@ementaris/types --workspace=@ementaris/i18n --workspace=@ementaris/ui --include-workspace-root

COPY tsconfig.base.json ./
COPY packages/types ./packages/types
COPY packages/i18n ./packages/i18n
COPY packages/ui ./packages/ui
COPY apps/web ./apps/web

RUN npm run build --workspace=@ementaris/types \
  && npm run build --workspace=@ementaris/i18n \
  && npm run build --workspace=@ementaris/ui \
  && npm run build --workspace=@ementaris/web

FROM nginx:1.27-alpine AS runner
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
