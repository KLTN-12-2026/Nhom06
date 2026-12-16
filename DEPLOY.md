# Deploy lên VPS

Các bước chạy KHO-AI trên VPS Ubuntu 24.04.

## Cài Docker và mở cổng

```bash
curl -fsSL https://get.docker.com | sh
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw --force enable
```

## Lấy code và cấu hình

```bash
git clone https://github.com/KLTN-12-2026/Nhom06.git /opt/kho-ai
cd /opt/kho-ai
cp .env.production.example .env
nano .env
```

Điền `POSTGRES_PASSWORD`, `JWT_SECRET` (sinh bằng `openssl rand -hex 32`), `SEED_DEMO_PASSWORD`, `SITE_ADDRESS` và `PUBLIC_URL`.

Chưa có tên miền thì dùng sslip.io, ví dụ IP 203.0.113.5:

```
SITE_ADDRESS=203-0-113-5.sslip.io
PUBLIC_URL=https://203-0-113-5.sslip.io
```

## Chạy

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Nạp dữ liệu demo:

```bash
docker compose -f docker-compose.prod.yml run --rm api npx prisma db seed
docker compose -f docker-compose.prod.yml run --rm -e NODE_ENV=development -e ALLOW_DEMO_SEED=true api npm run seed:demo -- --reset
```

## Cập nhật code

```bash
cd /opt/kho-ai
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

## Xem log, sao lưu

```bash
docker compose -f docker-compose.prod.yml logs -f api
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U kho_ai kho_ai > backup.sql
```
