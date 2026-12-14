import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import * as request from 'supertest';
import { configureApp } from '../src/app.config';
import { AppModule } from '../src/app.module';
import { hashRefreshToken, REFRESH_COOKIE_NAME } from '../src/modules/auth/domain/refresh-token';
import { PrismaService } from '../src/prisma/prisma.service';

const USERNAME = 'e2e_refresh_staff';
const PASSWORD = 'MatKhau@123';

/** Lấy giá trị refresh token từ header Set-Cookie của phản hồi. */
function refreshCookie(res: request.Response): { raw: string; value: string } | null {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  const raw = header?.find((c) => c.startsWith(`${REFRESH_COOKIE_NAME}=`));
  if (!raw) return null;
  const value = raw.split(';')[0].slice(REFRESH_COOKIE_NAME.length + 1);
  return { raw, value };
}

describe('Refresh token trong cookie httpOnly (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userId: string;

  const login = () =>
    request(app.getHttpServer()).post('/api/auth/login').send({ username: USERNAME, password: PASSWORD });
  const refresh = (token?: string) => {
    const req = request(app.getHttpServer()).post('/api/auth/refresh');
    return token ? req.set('Cookie', `${REFRESH_COOKIE_NAME}=${token}`) : req;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    await prisma.user.deleteMany({ where: { username: USERNAME } });
    const staffRole = await prisma.role.findUniqueOrThrow({ where: { code: 'WAREHOUSE_STAFF' } });
    const user = await prisma.user.create({
      data: {
        username: USERNAME,
        email: `${USERNAME}@kho-ai.local`,
        fullName: 'Tài khoản test refresh',
        passwordHash: await bcrypt.hash(PASSWORD, 4),
        userRoles: { create: { roleId: staffRole.id } },
      },
    });
    userId = user.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { OR: [{ actorUserId: userId }, { entityId: userId }] },
    });
    // refresh_tokens xóa theo người dùng (ON DELETE CASCADE)
    await prisma.user.deleteMany({ where: { username: USERNAME } });
    await app.close();
  });

  it('đăng nhập đặt refresh token vào cookie httpOnly, SameSite=Strict, chỉ cho /api/auth; JSON không chứa refresh token', async () => {
    const res = await login().expect(200);
    const cookie = refreshCookie(res);
    expect(cookie).not.toBeNull();
    expect(cookie!.raw).toMatch(/HttpOnly/i);
    expect(cookie!.raw).toMatch(/SameSite=Strict/i);
    expect(cookie!.raw).toMatch(/Path=\/api\/auth/i);
    expect(cookie!.raw).toMatch(/Max-Age=\d+/i);
    expect(res.body).toEqual({ accessToken: expect.any(String), user: expect.objectContaining({ username: USERNAME }) });
    expect(JSON.stringify(res.body)).not.toContain(cookie!.value);

    // Database chỉ lưu SHA-256, không lưu token gốc
    const row = await prisma.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(cookie!.value) } });
    expect(row).toMatchObject({ userId, revokedAt: null });
    expect(await prisma.refreshToken.count({ where: { tokenHash: cookie!.value } })).toBe(0);
  });

  it('làm mới: cấp access token mới dùng được, xoay vòng refresh token (token cũ bị thu hồi)', async () => {
    const first = refreshCookie(await login().expect(200))!.value;

    const res = await refresh(first).expect(200);
    const next = refreshCookie(res)!.value;
    expect(next).not.toBe(first);
    expect(res.body.user.username).toBe(USERNAME);

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.accessToken}`)
      .expect(200);

    const oldRow = await prisma.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(first) } });
    expect(oldRow?.revokedAt).not.toBeNull();
  });

  it('không có cookie hoặc token lạ: 401 và xóa cookie', async () => {
    await refresh().expect(401);
    const res = await refresh('token-khong-ton-tai').expect(401);
    expect(refreshCookie(res)?.raw).toMatch(/Expires=Thu, 01 Jan 1970/i);
  });

  it('dùng lại token đã xoay vòng quá thời gian ân hạn: 401, thu hồi mọi phiên (access token cũng mất hiệu lực)', async () => {
    const loginRes = await login().expect(200);
    const first = refreshCookie(loginRes)!.value;
    const rotated = await refresh(first).expect(200);
    const current = refreshCookie(rotated)!.value;

    // Giả lập token cũ đã bị thu hồi từ 1 phút trước (quá 30 giây ân hạn)
    await prisma.refreshToken.update({
      where: { tokenHash: hashRefreshToken(first) },
      data: { revokedAt: new Date(Date.now() - 60_000) },
    });

    await refresh(first).expect(401);

    // Token mới nhất và access token đang dùng cũng bị thu hồi
    await refresh(current).expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${rotated.body.accessToken}`)
      .expect(401);
    const audit = await prisma.auditLog.count({
      where: { entityId: userId, eventType: 'AUTH_REFRESH_REUSED' },
    });
    expect(audit).toBe(1);
  });

  it('đăng xuất: xóa cookie và refresh token cũ không làm mới được nữa', async () => {
    const loginRes = await login().expect(200);
    const token = refreshCookie(loginRes)!.value;

    const res = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .expect(204);
    expect(refreshCookie(res)?.raw).toMatch(/Expires=Thu, 01 Jan 1970/i);

    await refresh(token).expect(401);
  });

  it('khóa tài khoản (token_version tăng): refresh token cũ bị từ chối', async () => {
    const token = refreshCookie(await login().expect(200))!.value;
    await prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
    await refresh(token).expect(401);
  });

  it('refresh token hết hạn bị từ chối', async () => {
    const token = refreshCookie(await login().expect(200))!.value;
    await prisma.refreshToken.update({
      where: { tokenHash: hashRefreshToken(token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await refresh(token).expect(401);
  });
});
