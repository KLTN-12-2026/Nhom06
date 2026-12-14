import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from './api';
import { getAccessToken, onUnauthorized, setAccessToken } from './auth';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('apiFetch: tự làm mới access token bằng refresh token (cookie httpOnly)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('gặp 401 thì gọi /auth/refresh một lần, lưu access token mới và gửi lại yêu cầu', async () => {
    setAccessToken('het-han');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(401, { message: 'hết hạn' }))
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: 'moi', user: { id: 'u-1' } }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));

    const result = await apiFetch<{ ok: boolean }>('/products');

    expect(result).toEqual({ ok: true });
    expect(getAccessToken()).toBe('moi');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [refreshUrl, refreshInit] = fetchMock.mock.calls[1];
    expect(String(refreshUrl)).toMatch(/\/auth\/refresh$/);
    expect(refreshInit).toMatchObject({ method: 'POST', credentials: 'include' });
    const retryHeaders = new Headers((fetchMock.mock.calls[2][1] as RequestInit).headers);
    expect(retryHeaders.get('Authorization')).toBe('Bearer moi');
  });

  it('nhiều yêu cầu cùng gặp 401 chỉ gọi /auth/refresh một lần', async () => {
    setAccessToken('het-han');
    let refreshCalls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return jsonResponse(200, { accessToken: 'moi' });
      }
      const auth = new Headers((init as RequestInit).headers).get('Authorization');
      return auth === 'Bearer moi' ? jsonResponse(200, { url }) : jsonResponse(401, {});
    });

    await Promise.all([apiFetch('/a'), apiFetch('/b'), apiFetch('/c')]);

    expect(refreshCalls).toBe(1);
  });

  it('làm mới thất bại thì báo hết phiên (xóa token, phát sự kiện) và ném lỗi 401', async () => {
    setAccessToken('het-han');
    const listener = vi.fn();
    const unsubscribe = onUnauthorized(listener);
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(401, { message: 'hết hạn' }))
      .mockResolvedValueOnce(jsonResponse(401, { message: 'refresh hết hạn' }));

    await expect(apiFetch('/products')).rejects.toMatchObject({ statusCode: 401 });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
    unsubscribe();
  });

  it('sai mật khẩu ở /auth/login không gọi làm mới', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(401, { message: 'Tên đăng nhập hoặc mật khẩu không đúng' }));

    await expect(
      apiFetch('/auth/login', { method: 'POST', body: '{}', skipAuthRedirect: true }),
    ).rejects.toMatchObject({ statusCode: 401 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
