import {
  checkRefreshToken,
  generateRefreshToken,
  hashRefreshToken,
  readCookie,
  REUSE_GRACE_MS,
} from './refresh-token';

describe('refresh token (hàm thuần)', () => {
  const now = new Date('2026-12-15T02:00:00.000Z');
  const later = new Date('2026-12-22T02:00:00.000Z');

  it('sinh token 256 bit dạng base64url, mỗi lần khác nhau; chỉ lưu SHA-256', () => {
    const a = generateRefreshToken();
    const b = generateRefreshToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
    expect(hashRefreshToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashRefreshToken(a)).toBe(hashRefreshToken(a));
    expect(hashRefreshToken(a)).not.toBe(a);
  });

  it('đọc đúng cookie trong header nhiều cookie', () => {
    expect(readCookie('a=1; kho_ai_rt=abc_DEF-123; b=2', 'kho_ai_rt')).toBe('abc_DEF-123');
    expect(readCookie('a=1', 'kho_ai_rt')).toBeNull();
    expect(readCookie(undefined, 'kho_ai_rt')).toBeNull();
  });

  it('hợp lệ khi chưa thu hồi, chưa hết hạn và token_version khớp', () => {
    expect(checkRefreshToken({ revokedAt: null, expiresAt: later, tokenVersion: 3 }, 3, now)).toEqual({
      ok: true,
    });
  });

  it('từ chối token không tồn tại, hết hạn, hoặc token_version cũ (sau đăng xuất / đổi mật khẩu / khóa)', () => {
    expect(checkRefreshToken(null, 3, now)).toEqual({ ok: false, reason: 'not_found' });
    expect(
      checkRefreshToken({ revokedAt: null, expiresAt: now, tokenVersion: 3 }, 3, now),
    ).toEqual({ ok: false, reason: 'expired' });
    expect(
      checkRefreshToken({ revokedAt: null, expiresAt: later, tokenVersion: 2 }, 3, now),
    ).toEqual({ ok: false, reason: 'stale_version' });
    // Tài khoản bị khóa / không tồn tại: truyền null
    expect(
      checkRefreshToken({ revokedAt: null, expiresAt: later, tokenVersion: 3 }, null, now),
    ).toEqual({ ok: false, reason: 'stale_version' });
  });

  it('token đã xoay vòng: trong thời gian ân hạn là hai tab làm mới cùng lúc, quá thì là dùng lại (bị lộ)', () => {
    const justRevoked = new Date(now.getTime() - 5_000);
    const longAgo = new Date(now.getTime() - REUSE_GRACE_MS - 1);
    expect(
      checkRefreshToken({ revokedAt: justRevoked, expiresAt: later, tokenVersion: 3 }, 3, now),
    ).toEqual({ ok: false, reason: 'concurrent' });
    expect(
      checkRefreshToken({ revokedAt: longAgo, expiresAt: later, tokenVersion: 3 }, 3, now),
    ).toEqual({ ok: false, reason: 'reused' });
  });
});
