import Anthropic from '@anthropic-ai/sdk';
import { LlmExplanationInput } from '../domain/llm-guard';
import {
  LlmExplainOptions,
  LlmExplainResult,
  LlmProvider,
  LlmProviderError,
} from './llm-provider.interface';
import { buildLlmMessages } from './prompt';

export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-5';

export interface AnthropicProviderConfig {
  apiKey: string;
  /** Để trống: dùng địa chỉ chính thức của Anthropic */
  baseUrl?: string;
  model?: string;
  /** Cho test: thay client thật */
  client?: Pick<Anthropic, 'beta'>;
}

/**
 * Provider gọi Claude qua Messages API bằng SDK chính thức của Anthropic.
 * Dùng chung prompt và rào chắn với các provider khác: Claude chỉ viết JSON, backend kiểm tra.
 * Không thử lại ở đây (maxRetries = 0) để giữ đúng ngân sách LLM_TIMEOUT_MS;
 * lỗi sẽ chuyển sang nhánh dự phòng (FallbackLlmProvider) nếu có cấu hình.
 * Log và thông báo lỗi không chứa API key hay nội dung prompt.
 */
export class AnthropicProvider implements LlmProvider {
  readonly providerName = 'anthropic';
  private readonly apiKey: string;
  private readonly model: string;
  private readonly client: Pick<Anthropic, 'beta'> | null;

  constructor(config: AnthropicProviderConfig) {
    this.apiKey = config.apiKey.trim();
    this.model = (config.model ?? '').trim() || DEFAULT_ANTHROPIC_MODEL;
    const baseURL = (config.baseUrl ?? '').trim().replace(/\/+$/, '') || undefined;
    this.client =
      config.client ??
      (this.apiKey
        ? new Anthropic({
            // Cổng trung gian (LLM_BASE_URL khác rỗng) đọc khóa dạng auth token (Bearer)
            ...(baseURL ? { authToken: this.apiKey } : { apiKey: this.apiKey }),
            baseURL,
            maxRetries: 0,
          })
        : null);
  }

  async explain(input: LlmExplanationInput, options: LlmExplainOptions): Promise<LlmExplainResult> {
    const modelName = this.model.slice(0, 80);
    const meta = { provider: this.providerName, modelName };

    if (!this.client) {
      throw new LlmProviderError('Thiếu cấu hình dịch vụ LLM (cần LLM_API_KEY)', {
        ...meta,
        code: 'CONFIG_ERROR',
      });
    }

    const [systemMessage, ...chat] = buildLlmMessages(input);
    const timeoutMs = Math.max(1000, Math.trunc(options.timeoutMs));

    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await this.client.beta.messages.create(
        {
          model: this.model,
          max_tokens: 16000,
          system: systemMessage.content,
          messages: chat.map((message) => ({ role: 'user' as const, content: message.content })),
          // Việc viết diễn giải + kế hoạch ngắn từ số liệu có sẵn: effort thấp đủ tốt và trả lời nhanh
          output_config: { effort: 'low' },
          // Nếu bộ lọc an toàn từ chối, API tự chạy lại trên model dự phòng phù hợp
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        },
        { timeout: timeoutMs },
      );
    } catch (error) {
      throw this.toProviderError(error, modelName, timeoutMs);
    }

    if (response.stop_reason === 'refusal') {
      throw new LlmProviderError('Dịch vụ LLM từ chối trả lời yêu cầu này', {
        ...meta,
        code: 'EMPTY_RESPONSE',
      });
    }

    const text = response.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('')
      .trim();
    if (!text) {
      throw new LlmProviderError('Phản hồi từ dịch vụ LLM không chứa nội dung văn bản', {
        ...meta,
        code: 'EMPTY_RESPONSE',
      });
    }

    return {
      provider: this.providerName,
      modelName: (response.model || modelName).slice(0, 80),
      rawText: stripJsonFence(text),
    };
  }

  private toProviderError(error: unknown, modelName: string, timeoutMs: number): LlmProviderError {
    const meta = { provider: this.providerName, modelName };
    if (error instanceof Anthropic.APIConnectionTimeoutError) {
      return new LlmProviderError(`Dịch vụ LLM quá thời gian chờ (${timeoutMs} ms)`, {
        ...meta,
        code: 'TIMEOUT',
      });
    }
    if (error instanceof Anthropic.APIConnectionError) {
      return new LlmProviderError('Không kết nối được tới dịch vụ LLM', { ...meta, code: 'NETWORK' });
    }
    if (error instanceof Anthropic.APIError && typeof error.status === 'number') {
      return new LlmProviderError(`Dịch vụ LLM trả về mã lỗi HTTP ${error.status}`, {
        ...meta,
        code: 'HTTP_ERROR',
        httpStatus: error.status,
      });
    }
    return new LlmProviderError('Không kết nối được tới dịch vụ LLM', { ...meta, code: 'NETWORK' });
  }
}

/** Claude đôi khi bọc JSON trong ```json ... ```; bỏ lớp bọc để bộ kiểm tra đọc được */
export function stripJsonFence(text: string): string {
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text.trim());
  return match ? match[1] : text;
}
