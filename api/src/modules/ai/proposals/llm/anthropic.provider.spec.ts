import Anthropic from '@anthropic-ai/sdk';
import { ConfigService } from '@nestjs/config';
import { createLlmProvider } from '../../ai.module';
import { LlmExplanationInput } from '../domain/llm-guard';
import { AnthropicProvider, DEFAULT_ANTHROPIC_MODEL, stripJsonFence } from './anthropic.provider';
import { FallbackLlmProvider } from './fallback.provider';
import { LlmProviderError } from './llm-provider.interface';

const input: LlmExplanationInput = {
  ma_lo: 'SP002-B0197',
  san_pham: 'SP002',
  ten_san_pham: 'Sữa tươi ít đường 180ml lốc 4',
  don_vi_tinh: 'thùng',
  han_su_dung: '2026-12-22',
  so_ngay_con_lai: 8,
  ton_luc_phan_tich: 220,
  nhu_cau_phan_bo_duoc: 56.46,
  tieu_thu_uoc_tinh: 56.46,
  ton_du_uoc_tinh: 163.54,
  muc_rui_ro: 'high',
  phuong_an: 'CONTACT_AGENCY',
  luong_de_xuat: 163.54,
  allowed_actions: ['CONTACT_AGENCY', 'CONSIDER_PROMOTION', 'RETURN_TO_SUPPLIER'],
};

function fakeClient(create: jest.Mock) {
  return { beta: { messages: { create } } } as unknown as Pick<Anthropic, 'beta'>;
}

function message(overrides: Partial<Anthropic.Beta.BetaMessage>): Anthropic.Beta.BetaMessage {
  return {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content: [],
    stop_reason: 'end_turn',
    ...overrides,
  } as Anthropic.Beta.BetaMessage;
}

describe('AnthropicProvider (Claude Messages API)', () => {
  it('gửi system + user tách riêng, effort thấp, fallback mặc định; trả JSON đã bỏ lớp ```json', async () => {
    const create = jest.fn().mockResolvedValue(
      message({ content: [{ type: 'text', text: '```json\n{"tom_tat":"ok"}\n```' } as never] }),
    );
    const provider = new AnthropicProvider({ apiKey: 'k', client: fakeClient(create) });

    const result = await provider.explain(input, { timeoutMs: 30000 });

    expect(result).toEqual({
      provider: 'anthropic',
      modelName: 'claude-opus-5-5',
      rawText: '{"tom_tat":"ok"}',
    });
    const [body, requestOptions] = create.mock.calls[0];
    expect(body.model).toBe(DEFAULT_ANTHROPIC_MODEL);
    expect(typeof body.system).toBe('string');
    expect(body.messages).toHaveLength(1);
    expect(body.messages[0].role).toBe('user');
    expect(body.messages[0].content).toContain('SP002-B0197');
    expect(body.output_config).toEqual({ effort: 'low' });
    expect(body.fallbacks).toBe('default');
    expect(body.betas).toEqual(['server-side-fallback-2026-07-01']);
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('thinking');
    expect(requestOptions).toEqual({ timeout: 30000 });
  });

  it('từ chối (refusal) hoặc không có văn bản → LlmProviderError để chuyển sang dự phòng', async () => {
    const refusal = new AnthropicProvider({
      apiKey: 'k',
      client: fakeClient(jest.fn().mockResolvedValue(message({ stop_reason: 'refusal' }))),
    });
    await expect(refusal.explain(input, { timeoutMs: 5000 })).rejects.toBeInstanceOf(LlmProviderError);

    const empty = new AnthropicProvider({
      apiKey: 'k',
      client: fakeClient(jest.fn().mockResolvedValue(message({ content: [] }))),
    });
    await expect(empty.explain(input, { timeoutMs: 5000 })).rejects.toMatchObject({
      code: 'EMPTY_RESPONSE',
    });
  });

  it('lỗi SDK được đổi sang mã lỗi chung, không lộ khóa', async () => {
    const timeout = new AnthropicProvider({
      apiKey: 'sk-bi-mat',
      client: fakeClient(jest.fn().mockRejectedValue(new Anthropic.APIConnectionTimeoutError())),
    });
    await expect(timeout.explain(input, { timeoutMs: 5000 })).rejects.toMatchObject({ code: 'TIMEOUT' });

    const http = new AnthropicProvider({
      apiKey: 'sk-bi-mat',
      client: fakeClient(
        jest
          .fn()
          .mockRejectedValue(
            Anthropic.APIError.generate(529, { error: { type: 'overloaded_error' } }, 'quá tải', new Headers()),
          ),
      ),
    });
    const error = await http.explain(input, { timeoutMs: 5000 }).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: 'HTTP_ERROR', httpStatus: 529 });
    expect((error as Error).message).not.toContain('sk-bi-mat');
  });

  it('thiếu LLM_API_KEY → CONFIG_ERROR', async () => {
    await expect(new AnthropicProvider({ apiKey: '' }).explain(input, { timeoutMs: 5000 })).rejects.toMatchObject({
      code: 'CONFIG_ERROR',
    });
  });

  it('stripJsonFence giữ nguyên JSON không bọc', () => {
    expect(stripJsonFence('{"a":1}')).toBe('{"a":1}');
    expect(stripJsonFence('```\n{"a":1}\n```')).toBe('{"a":1}');
  });

  it('LLM_PROVIDER=anthropic → AnthropicProvider; có đủ biến dự phòng → bọc FallbackLlmProvider', () => {
    const makeConfig = (values: Record<string, string>) =>
      ({ get: (key: string) => values[key] }) as unknown as ConfigService;

    expect(
      createLlmProvider(makeConfig({ LLM_PROVIDER: 'anthropic', LLM_API_KEY: 'k' })),
    ).toBeInstanceOf(AnthropicProvider);
    expect(
      createLlmProvider(
        makeConfig({
          LLM_PROVIDER: 'anthropic',
          LLM_API_KEY: 'k',
          LLM_FALLBACK_BASE_URL: 'https://api.deepseek.com',
          LLM_FALLBACK_API_KEY: 'f',
          LLM_FALLBACK_MODEL: 'deepseek-flash',
        }),
      ),
    ).toBeInstanceOf(FallbackLlmProvider);
  });
});
