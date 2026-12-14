import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { configureApp } from '../src/app.config';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || '123456';
const DEFAULTS = [
  { minDays: 1, maxDays: 7, maxDiscountPct: 20 },
  { minDays: 8, maxDays: 14, maxDiscountPct: 10 },
  { minDays: 15, maxDays: 30, maxDiscountPct: 5 },
];

describe('Chính sách khuyến mãi (D-030 E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let managerToken: string;
  let staffToken: string;
  const startedAt = new Date();

  const login = async (username: string) =>
    (
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ username, password: DEMO_PASSWORD })
        .expect(200)
    ).body.accessToken as string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    managerToken = await login('quanly');
    staffToken = await login('nhanvien');
  });

  afterAll(async () => {
    // Khôi phục chính sách mặc định của migration
    await prisma.promotionPolicy.deleteMany();
    await prisma.promotionPolicy.createMany({ data: DEFAULTS });
    await prisma.auditLog.deleteMany({
      where: { eventType: 'PROMOTION_POLICY_UPDATED', createdAt: { gte: startedAt } },
    });
    await app.close();
  });

  it('migration nạp sẵn 3 khoảng mặc định; nhân viên kho xem được', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/promotion-policies')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(res.body.map((r: { minDays: number; maxDays: number; maxDiscountPct: number }) => [r.minDays, r.maxDays, r.maxDiscountPct])).toEqual([
      [1, 7, 20],
      [8, 14, 10],
      [15, 30, 5],
    ]);
  });

  it('nhân viên kho không có expiry.manage: không được sửa (403)', async () => {
    await request(app.getHttpServer())
      .put('/api/promotion-policies')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ items: DEFAULTS })
      .expect(403);
  });

  it('từ chối khoảng chồng nhau, min > max và mức giảm ngoài 0–100% (400)', async () => {
    const put = (items: unknown) =>
      request(app.getHttpServer())
        .put('/api/promotion-policies')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ items });
    await put([{ minDays: 1, maxDays: 10, maxDiscountPct: 20 }, { minDays: 8, maxDays: 14, maxDiscountPct: 10 }]).expect(400);
    await put([{ minDays: 10, maxDays: 5, maxDiscountPct: 10 }]).expect(400);
    await put([{ minDays: 1, maxDays: 5, maxDiscountPct: 120 }]).expect(400);
  });

  it('quản lý kho thay toàn bộ chính sách, có ghi nhật ký', async () => {
    const res = await request(app.getHttpServer())
      .put('/api/promotion-policies')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ items: [{ minDays: 1, maxDays: 10, maxDiscountPct: 15.5 }] })
      .expect(200);
    expect(res.body).toEqual([expect.objectContaining({ minDays: 1, maxDays: 10, maxDiscountPct: 15.5 })]);
    const audit = await prisma.auditLog.count({
      where: { eventType: 'PROMOTION_POLICY_UPDATED', createdAt: { gte: startedAt } },
    });
    expect(audit).toBe(1);
  });
});
