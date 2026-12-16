FROM node:22-alpine AS base
WORKDIR /app

FROM base AS dev
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]

FROM dev AS builder
# Biến VITE_* được gắn cứng vào file JS lúc build, nên truyền bằng build arg
ARG VITE_API_URL=/api
ARG VITE_COMPANY_NAME=
ARG VITE_WAREHOUSE_NAME=
ARG VITE_SHOW_DEMO_ACCOUNTS=false
ENV VITE_API_URL=$VITE_API_URL \
    VITE_COMPANY_NAME=$VITE_COMPANY_NAME \
    VITE_WAREHOUSE_NAME=$VITE_WAREHOUSE_NAME \
    VITE_SHOW_DEMO_ACCOUNTS=$VITE_SHOW_DEMO_ACCOUNTS
RUN npm run build

# Bản production: Caddy phục vụ file tĩnh, chuyển /api sang backend, tự cấp HTTPS
FROM caddy:2-alpine AS prod
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=builder /app/dist /srv
