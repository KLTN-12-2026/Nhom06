import { Prisma } from '@prisma/client';
import { RiskLevel } from '../../risk/domain/lot-risk.domain';
import {
  LlmPlanInput,
  LlmPlanStepOutput,
  planAllowedDates,
  planAllowedNumbers,
  validateLlmPlan,
  ValidateLlmPlanResult,
} from './plan';
import { ProposalActionType } from './rules';

export const MAX_EXPLANATION_LENGTH = 1500;

export interface LlmExplanationInput {
  ma_lo: string;
  san_pham: string;
  ten_san_pham: string;
  don_vi_tinh: string;
  han_su_dung: string; // YYYY-MM-DD
  so_ngay_con_lai: number;
  ton_luc_phan_tich: number;
  nhu_cau_phan_bo_duoc: number;
  tieu_thu_uoc_tinh: number;
  ton_du_uoc_tinh: number;
  muc_rui_ro: Exclude<RiskLevel, 'low'> | RiskLevel;
  phuong_an: ProposalActionType;
  luong_de_xuat: number;
  allowed_actions: ProposalActionType[];
  /** Số liệu để AI lập kế hoạch thực hiện (D-030); không có thì AI chỉ diễn giải như prompt v2 */
  ke_hoach?: LlmPlanInput;
}

export interface BuildLlmInputParams {
  lotCode: string;
  productCode: string;
  productName: string;
  productUnit: string;
  expiryDate: string; // YYYY-MM-DD
  daysRemaining: number;
  onHandSnapshot: Prisma.Decimal | string | number;
  allocatedDemand: Prisma.Decimal | string | number;
  estimatedConsumption: Prisma.Decimal | string | number;
  estimatedSurplus: Prisma.Decimal | string | number;
  riskLevel: RiskLevel;
  actionType: ProposalActionType;
  proposedQty: Prisma.Decimal | string | number;
  allowedActions: readonly ProposalActionType[];
}

export interface ValidateLlmOutputResult {
  status: 'valid' | 'invalid';
  explanation?: string;
  action?: ProposalActionType;
  numbers?: Record<string, number>;
  errors: string[];
  /** Kết quả kiểm tra kế hoạch AI (độc lập với phần diễn giải) */
  plan?: ValidateLlmPlanResult;
}

const NUMERIC_INPUT_KEYS = [
  'ton_luc_phan_tich',
  'nhu_cau_phan_bo_duoc',
  'tieu_thu_uoc_tinh',
  'ton_du_uoc_tinh',
  'luong_de_xuat',
  'so_ngay_con_lai',
] as const;

type NumericInputKey = (typeof NUMERIC_INPUT_KEYS)[number];

const NUMERIC_INPUT_KEY_SET = new Set<string>(NUMERIC_INPUT_KEYS);

function toCleanNumber(value: Prisma.Decimal | string | number): number {
  const dec = value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
  return Number(dec.toString());
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseDecimalStrict(value: unknown): Prisma.Decimal | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return null;
    }
    return new Prisma.Decimal(value);
  }
  if (typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value.trim())) {
    return new Prisma.Decimal(value.trim());
  }
  return null;
}

function parseIsoDateParts(isoDate: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return null;
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/**
 * Chuyển một token số trích từ văn bản tiếng Việt sang các giá trị Decimal ứng viên hợp lệ:
 * - "1.294" → 1294 (nghìn vi-VN); nếu đúng 1 dấu chấm + 3 chữ số thì cũng xét 1.294 (thập phân chuẩn)
 * - "1.281,5" → 1281.5
 * - "12,5" → 12.5
 * - "251" / "12.5" → 251 / 12.5
 */
function parseTextNumberCandidates(token: string): Prisma.Decimal[] {
  const candidates: Prisma.Decimal[] = [];
  const trimmed = token.trim();

  // Dạng nghìn vi-VN (có thể kèm thập phân dấu phẩy): 1.294 hoặc 1.281,5
  if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(trimmed)) {
    const viNormalized = trimmed.replace(/\./g, '').replace(',', '.');
    candidates.push(new Prisma.Decimal(viNormalized));

    // Nếu chỉ có đúng 1 dấu chấm, không có dấu phẩy (vd "1.294"), cho phép cả nghĩa thập phân chuẩn
    if (/^-?\d{1,3}\.\d{3}$/.test(trimmed)) {
      candidates.push(new Prisma.Decimal(trimmed));
    }
    return candidates;
  }

  // Dạng thập phân dấu phẩy vi-VN: 12,5
  if (/^-?\d+,\d+$/.test(trimmed)) {
    candidates.push(new Prisma.Decimal(trimmed.replace(',', '.')));
    return candidates;
  }

  // Dạng nghìn dấu phẩy (kiểu Anh): 1,294 hoặc 1,294.5
  if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(trimmed)) {
    candidates.push(new Prisma.Decimal(trimmed.replace(/,/g, '')));
    return candidates;
  }

  // Dạng số nguyên hoặc thập phân chuẩn: 251, 12.5, -22
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    candidates.push(new Prisma.Decimal(trimmed));
  }

  return candidates;
}

/**
 * Tạo đối tượng đầu vào tối thiểu 14 trường gửi sang LLM (D-026, prompt v2, mockup 23).
 * Tuyệt đối không đưa tên người dùng, tên đại lý, nhà cung cấp hay bí mật hệ thống.
 */
export function buildLlmInput(params: BuildLlmInputParams): LlmExplanationInput {
  return {
    ma_lo: params.lotCode,
    san_pham: params.productCode,
    ten_san_pham: params.productName.trim(),
    don_vi_tinh: params.productUnit.trim(),
    han_su_dung: params.expiryDate,
    so_ngay_con_lai: Math.trunc(params.daysRemaining),
    ton_luc_phan_tich: toCleanNumber(params.onHandSnapshot),
    nhu_cau_phan_bo_duoc: toCleanNumber(params.allocatedDemand),
    tieu_thu_uoc_tinh: toCleanNumber(params.estimatedConsumption),
    ton_du_uoc_tinh: toCleanNumber(params.estimatedSurplus),
    muc_rui_ro: params.riskLevel,
    phuong_an: params.actionType,
    luong_de_xuat: toCleanNumber(params.proposedQty),
    allowed_actions: [...params.allowedActions],
  };
}

/**
 * Rào chắn kiểm tra chặt đầu ra LLM (bất biến 7, D-001, D-026):
 * 1. Parse JSON + đủ 3 trường bắt buộc (explanation, action, numbers không rỗng).
 * 2. Văn bản không rỗng và <= 1500 ký tự.
 * 3. action thuộc allowed_actions VÀ trùng khớp phương án chính phuong_an.
 * 4. Mọi số trong numbers khớp chính xác trường số tương ứng của input.
 * 5. Mọi ngày và con số trong explanation đều thuộc tập dữ liệu đầu vào (bỏ qua đúng token ma_lo/san_pham).
 */
export function validateLlmOutput(
  raw: unknown,
  input: LlmExplanationInput,
): ValidateLlmOutputResult {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw.trim());
    } catch {
      return { status: 'invalid', errors: ['Sai định dạng: Không parse được JSON'] };
    }
  }

  if (!isPlainObject(parsed)) {
    return { status: 'invalid', errors: ['Sai định dạng: Phản hồi phải là đối tượng JSON'] };
  }

  const rawExplanation = parsed.explanation;
  const rawAction = parsed.action;
  const rawNumbers = parsed.numbers;

  if (
    typeof rawExplanation !== 'string' ||
    typeof rawAction !== 'string' ||
    !isPlainObject(rawNumbers) ||
    Object.keys(rawNumbers).length === 0
  ) {
    return {
      status: 'invalid',
      errors: ['Sai định dạng: Thiếu trường bắt buộc (explanation, action, numbers)'],
    };
  }

  const errors: string[] = [];
  const explanation = rawExplanation.trim();

  if (explanation.length === 0) {
    errors.push('Nội dung diễn giải rỗng');
  } else if (explanation.length > MAX_EXPLANATION_LENGTH) {
    errors.push(`Nội dung diễn giải vượt quá ${MAX_EXPLANATION_LENGTH} ký tự`);
  }

  if (!input.allowed_actions.includes(rawAction as ProposalActionType)) {
    errors.push('Phương án ngoài danh sách cho phép');
  } else if (rawAction !== input.phuong_an) {
    errors.push('Phương án ngoài danh sách cho phép hoặc không khớp phương án chính');
  }

  const normalizedNumbers: Record<string, number> = {};
  for (const [key, value] of Object.entries(rawNumbers)) {
    if (!NUMERIC_INPUT_KEY_SET.has(key)) {
      errors.push(`Số liệu không khớp: trường không hợp lệ (${key})`);
      continue;
    }

    const actualDecimal = parseDecimalStrict(value);
    const expectedDecimal = new Prisma.Decimal(input[key as NumericInputKey]);
    if (!actualDecimal || !actualDecimal.equals(expectedDecimal)) {
      errors.push(`Số liệu không khớp tại trường ${key}`);
      continue;
    }

    normalizedNumbers[key] = Number(actualDecimal.toString());
  }

  // Kế hoạch AI (D-030): kiểm tra độc lập, không làm hỏng phần diễn giải
  let planResult: ValidateLlmPlanResult | undefined;
  if (input.ke_hoach) {
    planResult = validateLlmPlan((parsed as Record<string, unknown>).ke_hoach, input.ke_hoach, {
      phuongAn: input.phuong_an,
      allowedActions: input.allowed_actions,
    });
  }
  const validPlanSteps: LlmPlanStepOutput[] = planResult?.status === 'valid' ? planResult.steps : [];

  // Tập số, ngày và mã được phép xuất hiện trong lời văn (diễn giải và ghi chú kế hoạch)
  const allowedDates: string[] = [input.han_su_dung];
  const allowedDecimals: Prisma.Decimal[] = [
    new Prisma.Decimal(input.ton_luc_phan_tich),
    new Prisma.Decimal(input.nhu_cau_phan_bo_duoc),
    new Prisma.Decimal(input.tieu_thu_uoc_tinh),
    new Prisma.Decimal(input.ton_du_uoc_tinh),
    new Prisma.Decimal(input.luong_de_xuat),
    new Prisma.Decimal(input.so_ngay_con_lai),
    new Prisma.Decimal(Math.abs(input.so_ngay_con_lai)),
  ];
  const identifierList: string[] = [input.ten_san_pham, input.ma_lo, input.san_pham];
  if (input.ke_hoach) {
    for (const value of planAllowedNumbers(input.ke_hoach, validPlanSteps)) {
      allowedDecimals.push(new Prisma.Decimal(value));
    }
    allowedDates.push(...planAllowedDates(input.ke_hoach, validPlanSteps));
    identifierList.push(...input.ke_hoach.dai_ly.map((d) => d.ma_dai_ly));
    if (input.ke_hoach.ma_nha_cung_cap) identifierList.push(input.ke_hoach.ma_nha_cung_cap);
  }
  const allowedDateParts = allowedDates
    .map((d) => parseIsoDateParts(d))
    .filter((d): d is { year: number; month: number; day: number } => d !== null);
  for (const parts of allowedDateParts) {
    allowedDecimals.push(
      new Prisma.Decimal(parts.day),
      new Prisma.Decimal(parts.month),
      new Prisma.Decimal(parts.year),
    );
  }
  const isAllowedDate = (y: number, m: number, d: number) =>
    allowedDateParts.some((p) => p.year === y && p.month === m && p.day === d);

  // Loại bỏ đúng tên sản phẩm, mã lô, mã sản phẩm, mã đại lý, mã NCC (ưu tiên chuỗi dài trước)
  // theo biên chữ-số Unicode để tránh nhận nhầm chữ số trong tên/mã (vd "180ml lốc 4")
  const identifiers = identifierList
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .sort((a, b) => b.length - a.length);

  /** Trả danh sách số / ngày trong văn bản không có trong dữ liệu nguồn. */
  const scanText = (text: string): string[] => {
    const found: string[] = [];
    let textToScan = text;
    for (const trimmedId of identifiers) {
      const idRegex = new RegExp(
        `(?<![\\p{L}\\p{N}])${escapeRegExp(trimmedId)}(?![\\p{L}\\p{N}])`,
        'giu',
      );
      textToScan = textToScan.replace(idRegex, ' ');
    }
    // Đối chiếu toàn vẹn ngày dd/MM/yyyy và YYYY-MM-DD trước khi quét số đơn lẻ
    textToScan = textToScan.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (full, d, m, y) => {
      if (!isAllowedDate(Number(y), Number(m), Number(d))) {
        found.push(`Có số liệu không có trong dữ liệu nguồn: ngày ${full}`);
      }
      return ' ';
    });
    textToScan = textToScan.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (full, y, m, d) => {
      if (!isAllowedDate(Number(y), Number(m), Number(d))) {
        found.push(`Có số liệu không có trong dữ liệu nguồn: ngày ${full}`);
      }
      return ' ';
    });
    const numberTokens = textToScan.match(/(?:(?<=^|[\s(])-)?\d+(?:[.,]\d+)*/g) ?? [];
    for (const token of numberTokens) {
      const candidates = parseTextNumberCandidates(token);
      const matched =
        candidates.length > 0 &&
        candidates.some((cand) => allowedDecimals.some((allowed) => cand.equals(allowed)));
      if (!matched) {
        found.push(`Có số liệu không có trong dữ liệu nguồn: ${token}`);
      }
    }
    return found;
  };

  if (explanation.length > 0 && explanation.length <= MAX_EXPLANATION_LENGTH) {
    errors.push(...scanText(explanation));
  }

  // Ghi chú từng bước kế hoạch cũng chỉ được dùng số / ngày / mã có nguồn
  if (planResult?.status === 'valid') {
    const noteErrors = planResult.steps.flatMap((step, index) =>
      scanText(step.ghi_chu).map((message) => `Kế hoạch bước ${index + 1}: ${message}`),
    );
    if (noteErrors.length > 0) {
      planResult = { status: 'invalid', steps: [], errors: noteErrors };
    }
  }

  if (errors.length > 0) {
    return { status: 'invalid', errors, plan: planResult };
  }

  return {
    status: 'valid',
    explanation,
    action: rawAction as ProposalActionType,
    numbers: normalizedNumbers,
    errors: [],
    plan: planResult,
  };
}
