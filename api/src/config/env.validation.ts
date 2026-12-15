import { Transform, plainToInstance } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export class EnvironmentVariables {
  @IsOptional()
  @IsString()
  NODE_ENV?: string = 'development';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT?: number = 3000;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @IsString()
  @IsNotEmpty()
  JWT_SECRET!: string;

  @IsOptional()
  @IsString()
  JWT_EXPIRES_IN?: string = '15m';

  /** Số ngày refresh token (cookie httpOnly) còn hiệu lực */
  @IsOptional()
  @IsInt()
  @Min(1)
  REFRESH_TOKEN_TTL_DAYS?: number = 7;

  /** true khi chạy qua HTTPS: cookie refresh token chỉ gửi qua kết nối mã hóa */
  @IsOptional()
  @IsIn(['true', 'false'])
  COOKIE_SECURE?: 'true' | 'false' = 'false';

  @IsString()
  @IsNotEmpty()
  ML_SERVICE_URL!: string;

  @IsOptional()
  @IsInt()
  @Min(1000)
  ML_TIMEOUT_MS?: number = 10000;

  @IsOptional()
  @IsString()
  CORS_ORIGIN?: string = 'http://localhost:5173';

  @IsOptional()
  @IsIn(['none', 'mock', 'openai_compatible', 'anthropic'])
  LLM_PROVIDER?: 'none' | 'mock' | 'openai_compatible' | 'anthropic' = 'none';

  @IsOptional()
  @IsString()
  LLM_BASE_URL?: string = '';

  @IsOptional()
  @IsString()
  LLM_API_KEY?: string = '';

  @IsOptional()
  @IsString()
  LLM_MODEL?: string = '';

  @IsOptional()
  @IsString()
  LLM_FALLBACK_BASE_URL?: string = '';

  @IsOptional()
  @IsString()
  LLM_FALLBACK_API_KEY?: string = '';

  @IsOptional()
  @IsString()
  LLM_FALLBACK_MODEL?: string = '';

  @IsOptional()
  @Transform(({ obj, key }) => {
    const raw: unknown = (obj as Record<string, unknown>)[key];
    if (raw === undefined || raw === null) {
      return undefined;
    }
    if (typeof raw === 'string' && raw.trim() === '') {
      return undefined;
    }
    return Number(raw);
  })
  @IsInt()
  @Min(1000)
  LLM_FALLBACK_TIMEOUT_MS?: number;

  @IsOptional()
  @IsInt()
  @Min(1000)
  LLM_TIMEOUT_MS?: number = 20000;

  @IsOptional()
  @IsIn(['true', 'false'])
  LLM_DEMO_TOGGLE?: 'true' | 'false' = 'false';

  @IsOptional()
  @IsIn(['true', 'false'])
  EXPIRY_CRON_ENABLED?: 'true' | 'false' = 'true';

  @IsOptional()
  @IsIn(['true', 'false'])
  ANALYSIS_CRON_ENABLED?: 'true' | 'false' = 'true';

  @IsOptional()
  @IsIn(['true', 'false'])
  ANALYSIS_AUTO_ENABLED?: 'true' | 'false' = 'true';

  @IsOptional()
  @IsInt()
  @Min(0)
  ANALYSIS_AUTO_DEBOUNCE_MS?: number = 30000;
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const details = errors
      .map((err) => Object.values(err.constraints ?? {}).join(', '))
      .join('; ');
    throw new Error(`Cấu hình biến môi trường không hợp lệ: ${details}`);
  }

  return validatedConfig;
}
