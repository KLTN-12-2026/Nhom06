import { createHash, randomBytes } from 'node:crypto';

/** Tên cookie chứa refresh token (httpOnly, chỉ gửi kèm các API /api/auth). */
export const REFRESH_COOKIE_NAME = 'kho_ai_rt';
export const REFRESH_COOKIE_PATH = '/api/auth';

/**
 * Token cũ bị dùng lại trong khoảng này sau khi đã xoay vòng thì coi là hai tab gọi làm mới
 * cùng lúc (chỉ từ chối), quá khoảng này thì coi là token bị lộ và thu hồi mọi phiên.
 */
export const REUSE_GRACE_MS = 30_000;

/** Sinh refresh token ngẫu nhiên 256 bit, dạng base64url. */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Chỉ lưu SHA-256 của token: lộ database cũng không dùng được token. */
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Đọc một cookie từ header Cookie (không cần thêm thư viện cookie-parser). */
export function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      const value = part.slice(index + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

export type RefreshTokenCheck =
  | { ok: true }
  | { ok: false; reason: 'not_found' | 'expired' | 'stale_version' | 'concurrent' | 'reused' };

/**
 * Quyết định một refresh token có được dùng để làm mới không (hàm thuần để unit test).
 * - Đã thu hồi: trong REUSE_GRACE_MS là hai tab làm mới cùng lúc; quá thì là dùng lại token cũ (bị lộ).
 * - token_version phải khớp users.token_version: đăng xuất, đổi/đặt lại mật khẩu, khóa tài khoản
 *   đều tăng token_version nên mọi refresh token cũ mất hiệu lực.
 */
export function checkRefreshToken(
  row: { revokedAt: Date | null; expiresAt: Date; tokenVersion: number } | null,
  userTokenVersion: number | null,
  now: Date,
): RefreshTokenCheck {
  if (!row) return { ok: false, reason: 'not_found' };
  if (row.revokedAt) {
    return now.getTime() - row.revokedAt.getTime() <= REUSE_GRACE_MS
      ? { ok: false, reason: 'concurrent' }
      : { ok: false, reason: 'reused' };
  }
  if (row.expiresAt.getTime() <= now.getTime()) return { ok: false, reason: 'expired' };
  if (userTokenVersion === null || row.tokenVersion !== userTokenVersion) {
    return { ok: false, reason: 'stale_version' };
  }
  return { ok: true };
}
