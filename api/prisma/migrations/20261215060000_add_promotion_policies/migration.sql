-- CreateTable
CREATE TABLE "promotion_policies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "min_days" INTEGER NOT NULL,
    "max_days" INTEGER NOT NULL,
    "max_discount_pct" DECIMAL(5,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promotion_policies_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_promotion_policies_days" CHECK ("min_days" >= 0 AND "max_days" >= "min_days"),
    CONSTRAINT "chk_promotion_policies_pct" CHECK ("max_discount_pct" >= 0 AND "max_discount_pct" <= 100)
);

-- Chính sách mặc định (D-030): quản lý kho sửa được trên trang Ngưỡng cảnh báo
INSERT INTO "promotion_policies" ("min_days", "max_days", "max_discount_pct") VALUES
    (1, 7, 20.00),
    (8, 14, 10.00),
    (15, 30, 5.00);
