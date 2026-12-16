# Deploy KHO-AI lên VPS

Hướng dẫn chạy KHO-AI trên một VPS Ubuntu, dùng `docker-compose.prod.yml`. Đã thử trên Ubuntu 24.04, VPS 2 vCPU và 8 GB RAM.

Bản production chạy bốn container:
- `web`: Caddy phục vụ giao diện đã build, chuyển `/api` sang backend và tự cấp HTTPS.
- `api`: NestJS.
- `ml`: FastAPI dự báo nhu cầu.
- `db`: PostgreSQL.

Chỉ cổng 80 và 443 mở ra Internet.

## 1. Chuẩn bị VPS

Cài **Ubuntu 24.04** (bản trống, không kèm bảng điều khiển) và đặt mật khẩu root.

Ghi lại địa chỉ IP của VPS. Các lệnh bên dưới dùng `203.0.113.5` làm ví dụ, bạn thay bằng IP thật của mình.

Đăng nhập vào VPS từ máy mình:

```bash
ssh root@203.0.113.5
```

Lần đầu SSH sẽ hỏi có tin máy này không, gõ `yes`, rồi nhập mật khẩu root.

## 2. Cài Docker và tường lửa

```bash
curl -fsSL https://get.docker.com | sh
```

Lệnh này tải script cài đặt chính thức của Docker rồi chạy. Docker và Docker Compose được cài cùng lúc.

```bash
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
```

Bật tường lửa, chỉ cho phép SSH (để bạn vẫn đăng nhập được), HTTP và HTTPS.

## 3. Lấy mã nguồn

```bash
git clone https://github.com/KLTN-12-2026/Nhom06.git /opt/kho-ai
cd /opt/kho-ai
```

Tải repo về thư mục `/opt/kho-ai` rồi chuyển vào đó. Mọi lệnh phía sau đều chạy trong thư mục này.

## 4. Tạo file cấu hình

```bash
cp .env.production.example .env.production
openssl rand -hex 24   # dùng làm POSTGRES_PASSWORD
openssl rand -hex 32   # dùng làm JWT_SECRET
nano .env.production
```

Ba bước trên:
- chép file mẫu;
- sinh hai chuỗi ngẫu nhiên;
- mở trình soạn thảo `nano` để điền cấu hình.

Trong `nano`, sửa xong thì bấm `Ctrl+O`, `Enter` để lưu, rồi `Ctrl+X` để thoát.

Những dòng phải điền:
- `POSTGRES_PASSWORD`, `JWT_SECRET`: dán hai chuỗi vừa sinh.
- `SEED_DEMO_PASSWORD`: mật khẩu chung cho các tài khoản demo. Web công khai trên Internet nên đừng để `123456`.
- `SITE_ADDRESS` và `PUBLIC_URL`, tùy trường hợp:

| Trường hợp | `SITE_ADDRESS` | `PUBLIC_URL` | `COOKIE_SECURE` |
|---|---|---|---|
| Có tên miền, đã trỏ bản ghi A về IP VPS | `kho.example.com` | `https://kho.example.com` | `true` |
| Chưa có tên miền | `203-0-113-5.sslip.io` | `https://203-0-113-5.sslip.io` | `true` |
| Chỉ dùng IP, không HTTPS | `:80` | `http://203.0.113.5` | `false` |

`sslip.io` là dịch vụ DNS miễn phí: tên `203-0-113-5.sslip.io` tự trỏ về IP `203.0.113.5`. Nhờ vậy Caddy vẫn xin được chứng chỉ HTTPS mà không cần mua tên miền.

Muốn bật diễn giải bằng LLM thì điền các dòng `LLM_*` giống file `.env` trên máy dev. Để `LLM_PROVIDER=none` thì hệ thống dùng tóm tắt do bộ quy tắc sinh.

## 5. Chạy

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

Lệnh này build bốn image rồi chạy nền. Lần đầu mất khoảng 5–10 phút. Container `api` tự chạy migration database trước khi khởi động.

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production ps
```

Xem trạng thái các container. Chờ đến khi `db`, `ml` và `api` đều hiện `healthy`.

Để khỏi gõ lại đoạn dài, có thể đặt tên tắt (chỉ có hiệu lực trong phiên SSH hiện tại):

```bash
alias dc='docker compose -f docker-compose.prod.yml --env-file .env.production'
```

Từ đây `dc ps` tương đương lệnh ở trên.

## 6. Nạp dữ liệu demo

```bash
dc run --rm api npx prisma db seed
```

Seed cơ bản gồm phân quyền, tài khoản demo, danh mục và lịch sử nhu cầu mô phỏng.

```bash
dc run --rm -e NODE_ENV=development -e ALLOW_DEMO_SEED=true api npm run seed:demo -- --reset
```

Dựng bộ dữ liệu demo qua các service nghiệp vụ thật, mất khoảng 1 phút. Script này tự từ chối chạy khi `NODE_ENV=production`. Vì vậy lệnh tạm đặt `NODE_ENV=development` cho riêng container chạy một lần này, còn `api` đang phục vụ web không bị ảnh hưởng.

Chạy lại lệnh thứ hai bất cứ lúc nào để đưa dữ liệu về trạng thái demo ban đầu, ví dụ ngay trước buổi bảo vệ.

## 7. Kiểm tra

Mở `PUBLIC_URL` trên trình duyệt rồi đăng nhập. Tên đăng nhập xem ở mục Tài khoản demo trong README; mật khẩu là `SEED_DEMO_PASSWORD` bạn vừa đặt.

```bash
curl -s https://203-0-113-5.sslip.io/api/health
```

Gọi thử API qua Caddy. Trả `{"status":"ok",...}` là backend đã chạy.

Xem log khi có lỗi:

```bash
dc logs -f api
```

Theo dõi log của `api`, bấm `Ctrl+C` để thoát. Thay `api` bằng `web`, `ml` hoặc `db` để xem log dịch vụ khác. Nếu HTTPS chưa lên, xem log `web`: Caddy ghi rõ lý do xin chứng chỉ thất bại, thường do tên miền chưa trỏ đúng IP hoặc cổng 80 bị chặn.

## 8. Cập nhật khi có code mới

```bash
cd /opt/kho-ai
git pull
dc up -d --build
```

Kéo code mới nhất từ nhánh `main`, build lại những image có thay đổi rồi khởi động lại. Dữ liệu trong database được giữ nguyên.

## 9. Sao lưu và dừng

```bash
dc exec -T db pg_dump -U kho_ai kho_ai > backup-$(date +%F).sql
```

Xuất toàn bộ database ra một file `.sql` trong thư mục hiện tại.

```bash
dc down
```

Dừng và xóa container. Dữ liệu vẫn nằm trong volume. Thêm `-v` (`dc down -v`) thì **xóa luôn database**, chỉ dùng khi muốn làm lại từ đầu.
