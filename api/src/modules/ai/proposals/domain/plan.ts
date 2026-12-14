import { Prisma } from '@prisma/client';
import { QUANTITY_DECIMAL_PLACES } from '../../risk/domain/lot-risk.domain';
import { ACTION_LABELS, formatIsoDateVi, formatNumberVi, ProposalActionType } from './rules';

/**
 * Kế hoạch thực hiện gợi ý (D-030): "làm thế nào" cho phương án đã chọn.
 * Các hàm ở đây là hàm thuần: số liệu đầu vào do service lấy từ DB, ở đây chỉ tính toán.
 */

/** Số ngày nhìn lại lịch sử mua của đại lý. */
export const AGENCY_LOOKBACK_DAYS = 90;
/** Số đại lý tối đa đưa vào kế hoạch. */
export const MAX_AGENCY_CANDIDATES = 3;

export interface AgencyPurchaseHistory {
  agencyCode: string;
  agencyName: string;
  /** Tổng lượng sản phẩm này đại lý đã nhận (phiếu xuất ORDER đã xác nhận) trong AGENCY_LOOKBACK_DAYS ngày */
  qtyInLookback: Prisma.Decimal | string | number;
}

export interface PromotionPolicyRow {
  minDays: number;
  maxDays: number;
  maxDiscountPct: Prisma.Decimal | string | number;
}

export interface BuildPlanFactsInput {
  evaluationDate: string; // YYYY-MM-DD (hôm nay theo giờ VN)
  expiryDate: string; // YYYY-MM-DD
  daysRemaining: number;
  isExpired: boolean;
  minDeliveryDays: number;
  surplusQty: Prisma.Decimal | string | number;
  unit: string;
  agencies: AgencyPurchaseHistory[];
  supplier: { code: string; name: string } | null;
  promotionPolicies: PromotionPolicyRow[];
}

export interface PlanAgencyCandidate {
  agencyCode: string;
  agencyName: string;
  qtyInLookback: string;
  avgDailyQty: string;
  /** Lượng ước tính đại lý nhận thêm được trước hạn xuất chót = sức mua/ngày × số ngày còn xuất được */
  absorbableQty: string;
}

export interface PlanFacts {
  evaluationDate: string;
  expiryDate: string;
  daysRemaining: number;
  minDeliveryDays: number;
  /** Hạn xuất chót = HSD − số ngày giao tối thiểu */
  shipByDate: string;
  /** Số ngày còn xuất được cho đại lý (tính cả hôm nay), 0 nếu đã quá hạn xuất */
  daysToShip: number;
  surplusQty: string;
  unit: string;
  lookbackDays: number;
  agencyCandidates: PlanAgencyCandidate[];
  supplier: { code: string; name: string } | null;
  promotion: { minDays: number; maxDays: number; maxDiscountPct: number } | null;
}

export interface PlanStep {
  order: number;
  action: ProposalActionType;
  actionLabel: string;
  agencyCode: string | null;
  agencyName: string | null;
  qty: string;
  deadline: string | null; // YYYY-MM-DD
  discountPct: number | null;
  note: string;
}

export interface ProposalPlan {
  source: 'rule' | 'llm';
  actionType: ProposalActionType;
  steps: PlanStep[];
  summary: string;
  facts: PlanFacts;
}

const ZERO = new Prisma.Decimal(0);

function toDecimal(value: Prisma.Decimal | string | number): Prisma.Decimal {
  return value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
}

function qtyText(value: Prisma.Decimal): string {
  return value.toFixed(QUANTITY_DECIMAL_PLACES);
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function diffDays(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00.000Z`);
  const to = Date.parse(`${toIso}T00:00:00.000Z`);
  return Math.round((to - from) / 86_400_000);
}

/** Tính số liệu cho kế hoạch từ dữ liệu thật (hạn xuất chót, đại lý mua nhiều, NCC, mức giảm tối đa). */
export function buildPlanFacts(input: BuildPlanFactsInput): PlanFacts {
  const shipByDate = addDays(input.expiryDate, -Math.max(0, input.minDeliveryDays));
  const daysToShip =
    input.isExpired || shipByDate < input.evaluationDate
      ? 0
      : diffDays(input.evaluationDate, shipByDate) + 1;

  const agencyCandidates = input.agencies
    .map((agency) => ({ ...agency, qty: toDecimal(agency.qtyInLookback) }))
    .filter((agency) => agency.qty.gt(ZERO))
    .sort((a, b) => b.qty.comparedTo(a.qty) || a.agencyCode.localeCompare(b.agencyCode))
    .slice(0, MAX_AGENCY_CANDIDATES)
    .map((agency) => {
      const avgDaily = agency.qty.div(AGENCY_LOOKBACK_DAYS);
      // Làm tròn xuống đơn vị nguyên: không hứa hẹn đẩy nhiều hơn sức mua thật
      const absorbable = avgDaily.mul(daysToShip).floor();
      return {
        agencyCode: agency.agencyCode,
        agencyName: agency.agencyName,
        qtyInLookback: qtyText(agency.qty),
        avgDailyQty: avgDaily.toDecimalPlaces(QUANTITY_DECIMAL_PLACES).toFixed(QUANTITY_DECIMAL_PLACES),
        absorbableQty: qtyText(absorbable),
      };
    });

  const policy = input.isExpired
    ? undefined
    : input.promotionPolicies.find(
        (row) => input.daysRemaining >= row.minDays && input.daysRemaining <= row.maxDays,
      );

  return {
    evaluationDate: input.evaluationDate,
    expiryDate: input.expiryDate,
    daysRemaining: input.daysRemaining,
    minDeliveryDays: input.minDeliveryDays,
    shipByDate,
    daysToShip,
    surplusQty: qtyText(toDecimal(input.surplusQty)),
    unit: input.unit,
    lookbackDays: AGENCY_LOOKBACK_DAYS,
    agencyCandidates,
    supplier: input.supplier,
    promotion: policy
      ? {
          minDays: policy.minDays,
          maxDays: policy.maxDays,
          maxDiscountPct: Number(toDecimal(policy.maxDiscountPct).toString()),
        }
      : null,
  };
}

interface StepDraft {
  action: ProposalActionType;
  agencyCode?: string;
  agencyName?: string;
  qty: Prisma.Decimal;
  deadline: string | null;
  discountPct?: number | null;
  note: string;
}

/**
 * Kế hoạch theo quy tắc (tất định) cho một phương án. Luôn có, dùng khi AI tắt / lỗi / trả sai,
 * và là khung để AI viết lại. Tổng lượng các bước không vượt tồn dư.
 */
export function buildRulePlan(
  actionType: ProposalActionType,
  allowedActions: readonly ProposalActionType[],
  facts: PlanFacts,
): ProposalPlan {
  const surplus = toDecimal(facts.surplusQty);
  const unit = facts.unit;
  const shipBy = facts.daysToShip > 0 ? facts.shipByDate : null;
  const today = facts.evaluationDate;
  const allows = (action: ProposalActionType) => allowedActions.includes(action);
  const drafts: StepDraft[] = [];
  const supplierName = facts.supplier ? `${facts.supplier.code} ${facts.supplier.name}` : 'nhà cung cấp của lô';

  // Lô đã hết tồn (đã xuất / hủy xong): không còn bước nào cần làm
  if (surplus.lte(ZERO)) {
    return {
      source: 'rule',
      actionType,
      steps: [],
      summary: 'Lô đã hết tồn, không còn lượng nào cần xử lý thêm.',
      facts,
    };
  }

  const pushAgencySteps = (remaining: Prisma.Decimal): Prisma.Decimal => {
    let left = remaining;
    for (const agency of facts.agencyCandidates) {
      if (left.lte(ZERO) || !shipBy) break;
      const take = Prisma.Decimal.min(toDecimal(agency.absorbableQty), left);
      if (take.lte(ZERO)) continue;
      drafts.push({
        action: 'CONTACT_AGENCY',
        agencyCode: agency.agencyCode,
        agencyName: agency.agencyName,
        qty: take,
        deadline: shipBy,
        note: `Đại lý đã nhận ${formatNumberVi(agency.qtyInLookback)} ${unit} sản phẩm này trong ${facts.lookbackDays} ngày qua (khoảng ${formatNumberVi(agency.avgDailyQty)} ${unit}/ngày).`,
      });
      left = left.minus(take);
    }
    return left;
  };

  const pushRemainder = (left: Prisma.Decimal) => {
    if (left.lte(ZERO)) return;
    if (allows('CONSIDER_PROMOTION') && facts.promotion && shipBy) {
      drafts.push({
        action: 'CONSIDER_PROMOTION',
        qty: left,
        deadline: shipBy,
        discountPct: facts.promotion.maxDiscountPct,
        note: `Giảm tối đa ${formatNumberVi(facts.promotion.maxDiscountPct)}% theo chính sách cho lô còn ${facts.promotion.minDays}–${facts.promotion.maxDays} ngày.`,
      });
      return;
    }
    if (allows('RETURN_TO_SUPPLIER')) {
      drafts.push({
        action: 'RETURN_TO_SUPPLIER',
        qty: left,
        deadline: shipBy ?? today,
        note: `Nếu không đẩy hết, liên hệ ${supplierName} để trả lại phần còn lại.`,
      });
      return;
    }
    drafts.push({
      action: 'PRIORITIZE_FEFO',
      qty: left,
      deadline: shipBy,
      note: 'Phần còn lại: xếp lô này lên trước khi lập phiếu xuất cho các đơn tiếp theo.',
    });
  };

  switch (actionType) {
    case 'DISPOSE':
      drafts.push({
        action: 'DISPOSE',
        qty: surplus,
        deadline: today,
        note: 'Khóa lô để không xuất nhầm, lập phiếu xuất hủy và biên bản hủy trong Theo dõi thực hiện.',
      });
      break;
    case 'RETURN_TO_SUPPLIER':
      drafts.push({
        action: 'RETURN_TO_SUPPLIER',
        qty: surplus,
        deadline: shipBy ?? today,
        note: `Liên hệ ${supplierName} thỏa thuận trả hàng, sau đó lập phiếu trả nhà cung cấp trong Theo dõi thực hiện.`,
      });
      break;
    case 'CONTACT_AGENCY': {
      const left = pushAgencySteps(surplus);
      if (drafts.length) {
        pushRemainder(left);
        break;
      }
      // Không đại lý nào nhận thêm được theo sức mua thường ngày: chào hàng kèm khuyến mãi (nếu chính sách cho phép)
      const discount =
        allows('CONSIDER_PROMOTION') && facts.promotion ? facts.promotion.maxDiscountPct : null;
      const names = facts.agencyCandidates.map((a) => a.agencyName).join(', ');
      const discountText =
        discount !== null ? ` kèm giảm tối đa ${formatNumberVi(discount)}% theo chính sách` : '';
      drafts.push({
        action: 'CONTACT_AGENCY',
        qty: left,
        deadline: shipBy ?? today,
        discountPct: discount,
        note: names
          ? `Sức mua thường ngày của các đại lý không đủ để hết lô trước hạn xuất: chào hàng cho ${names}${discountText}.`
          : `Chưa có đại lý nào nhận sản phẩm này trong ${facts.lookbackDays} ngày qua: chào hàng cho các đại lý đang hoạt động${discountText}.`,
      });
      break;
    }
    case 'PRIORITIZE_FEFO': {
      const absorbable = facts.agencyCandidates.reduce(
        (sum, agency) => sum.plus(toDecimal(agency.absorbableQty)),
        ZERO,
      );
      const fefoQty = Prisma.Decimal.min(surplus, absorbable.gt(ZERO) ? absorbable : surplus);
      const names = facts.agencyCandidates.map((a) => a.agencyName).join(', ');
      drafts.push({
        action: 'PRIORITIZE_FEFO',
        qty: fefoQty,
        deadline: shipBy,
        note: names
          ? `Xếp lô này lên trước các lô khác cùng sản phẩm khi lập phiếu xuất, ưu tiên đơn của ${names}.`
          : 'Xếp lô này lên trước các lô khác cùng sản phẩm khi lập phiếu xuất.',
      });
      pushRemainder(surplus.minus(fefoQty));
      break;
    }
    case 'CONSIDER_PROMOTION': {
      const names = facts.agencyCandidates.map((a) => a.agencyName).join(', ');
      drafts.push({
        action: 'CONSIDER_PROMOTION',
        qty: surplus,
        deadline: shipBy ?? today,
        discountPct: facts.promotion?.maxDiscountPct ?? null,
        note: facts.promotion
          ? `Giảm tối đa ${formatNumberVi(facts.promotion.maxDiscountPct)}% theo chính sách${names ? `, chào trước cho ${names}` : ''}.`
          : 'Chưa có chính sách khuyến mãi cho số ngày còn lại này: quản lý kho tự quyết mức giảm.',
      });
      break;
    }
  }

  const steps: PlanStep[] = drafts.map((draft, index) => ({
    order: index + 1,
    action: draft.action,
    actionLabel: ACTION_LABELS[draft.action],
    agencyCode: draft.agencyCode ?? null,
    agencyName: draft.agencyName ?? null,
    qty: qtyText(draft.qty),
    deadline: draft.deadline,
    discountPct: draft.discountPct ?? null,
    note: draft.note,
  }));

  const deadlineText = shipBy ? `trước ${formatIsoDateVi(shipBy)}` : 'ngay';
  const summary = `${ACTION_LABELS[actionType]} cho ${formatNumberVi(surplus)} ${unit} tồn dư, ${deadlineText}.`;

  return { source: 'rule', actionType, steps, summary, facts };
}

// ---------------------------------------------------------------------------
// Kế hoạch do AI lập (PR B): dữ liệu gửi AI và rào chắn kiểm tra kế hoạch AI trả về
// ---------------------------------------------------------------------------

export const MAX_PLAN_STEPS = 6;
export const MAX_PLAN_NOTE_LENGTH = 300;

/** Số liệu kế hoạch gửi cho AI. Chỉ gửi mã đại lý / mã NCC, không gửi tên (giữ nguyên tắc D-026). */
export interface LlmPlanInput {
  ngay_danh_gia: string;
  han_xuat_chot: string;
  so_ngay_con_xuat_duoc: number;
  so_ngay_giao_toi_thieu: number;
  ton_du_can_xu_ly: number;
  dai_ly: Array<{
    ma_dai_ly: string;
    da_nhan_90_ngay: number;
    trung_binh_ngay: number;
    nhan_them_uoc_tinh: number;
  }>;
  ma_nha_cung_cap: string | null;
  giam_toi_da_phan_tram: number | null;
  khoang_ngay_khuyen_mai: [number, number] | null;
  ke_hoach_quy_tac: LlmPlanStepOutput[];
}

/** Một bước kế hoạch theo định dạng AI trả về. */
export interface LlmPlanStepOutput {
  hanh_dong: ProposalActionType;
  ma_dai_ly: string | null;
  so_luong: number;
  han: string | null;
  giam_phan_tram: number | null;
  ghi_chu: string;
}

export interface ValidateLlmPlanResult {
  status: 'valid' | 'invalid' | 'missing';
  steps: LlmPlanStepOutput[];
  errors: string[];
}

function toNumber(value: string): number {
  return Number(new Prisma.Decimal(value).toString());
}

export function buildLlmPlanInput(facts: PlanFacts, rulePlan: ProposalPlan): LlmPlanInput {
  return {
    ngay_danh_gia: facts.evaluationDate,
    han_xuat_chot: facts.shipByDate,
    so_ngay_con_xuat_duoc: facts.daysToShip,
    so_ngay_giao_toi_thieu: facts.minDeliveryDays,
    ton_du_can_xu_ly: toNumber(facts.surplusQty),
    dai_ly: facts.agencyCandidates.map((agency) => ({
      ma_dai_ly: agency.agencyCode,
      da_nhan_90_ngay: toNumber(agency.qtyInLookback),
      trung_binh_ngay: toNumber(agency.avgDailyQty),
      nhan_them_uoc_tinh: toNumber(agency.absorbableQty),
    })),
    ma_nha_cung_cap: facts.supplier?.code ?? null,
    giam_toi_da_phan_tram: facts.promotion?.maxDiscountPct ?? null,
    khoang_ngay_khuyen_mai: facts.promotion ? [facts.promotion.minDays, facts.promotion.maxDays] : null,
    ke_hoach_quy_tac: rulePlan.steps.map((step) => ({
      hanh_dong: step.action,
      ma_dai_ly: step.agencyCode,
      so_luong: toNumber(step.qty),
      han: step.deadline,
      giam_phan_tram: step.discountPct,
      // Ghi chú quy tắc có tên đại lý / NCC: không gửi cho AI, AI tự viết ghi chú từ mã
      ghi_chu: '',
    })),
  };
}

/** Các số được phép xuất hiện trong lời văn khi có số liệu kế hoạch (ngoài các số của lô). */
export function planAllowedNumbers(plan: LlmPlanInput, validSteps: LlmPlanStepOutput[]): number[] {
  const numbers = [
    plan.so_ngay_con_xuat_duoc,
    plan.so_ngay_giao_toi_thieu,
    plan.ton_du_can_xu_ly,
    ...plan.dai_ly.flatMap((d) => [d.da_nhan_90_ngay, d.trung_binh_ngay, d.nhan_them_uoc_tinh]),
    ...plan.ke_hoach_quy_tac.map((s) => s.so_luong),
    ...validSteps.map((s) => s.so_luong),
    90,
  ];
  if (plan.giam_toi_da_phan_tram !== null) numbers.push(plan.giam_toi_da_phan_tram);
  if (plan.khoang_ngay_khuyen_mai) numbers.push(...plan.khoang_ngay_khuyen_mai);
  for (const step of [...plan.ke_hoach_quy_tac, ...validSteps]) {
    if (step.giam_phan_tram !== null) numbers.push(step.giam_phan_tram);
  }
  return numbers;
}

/** Các ngày được phép xuất hiện trong lời văn khi có số liệu kế hoạch. */
export function planAllowedDates(plan: LlmPlanInput, validSteps: LlmPlanStepOutput[]): string[] {
  const dates = [plan.ngay_danh_gia, plan.han_xuat_chot];
  for (const step of [...plan.ke_hoach_quy_tac, ...validSteps]) {
    if (step.han) dates.push(step.han);
  }
  return dates;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Rào chắn kiểm tra kế hoạch AI trả về (D-030). Không đạt bất kỳ điều nào → 'invalid' và hệ thống
 * dùng kế hoạch theo quy tắc. Kiểm tra số liệu trong ghi chú do validateLlmOutput làm (dùng chung bộ quét).
 */
export function validateLlmPlan(
  raw: unknown,
  plan: LlmPlanInput,
  context: { phuongAn: ProposalActionType; allowedActions: readonly ProposalActionType[] },
): ValidateLlmPlanResult {
  if (raw === undefined || raw === null) {
    return { status: 'missing', steps: [], errors: [] };
  }
  if (!Array.isArray(raw)) {
    return { status: 'invalid', steps: [], errors: ['Kế hoạch: phải là danh sách bước'] };
  }
  // Bước có số lượng đúng bằng 0 không làm gì: bỏ qua thay vì loại cả kế hoạch
  raw = raw.filter((item) => !(isPlainRecord(item) && item.so_luong === 0));
  if (!Array.isArray(raw) || raw.length === 0) {
    return { status: 'invalid', steps: [], errors: ['Kế hoạch: phải là danh sách bước không rỗng'] };
  }
  if (raw.length > MAX_PLAN_STEPS) {
    return { status: 'invalid', steps: [], errors: [`Kế hoạch: tối đa ${MAX_PLAN_STEPS} bước`] };
  }

  const errors: string[] = [];
  const steps: LlmPlanStepOutput[] = [];
  const agencyCodes = new Set(plan.dai_ly.map((d) => d.ma_dai_ly));
  const maxDeadline = plan.han_xuat_chot > plan.ngay_danh_gia ? plan.han_xuat_chot : plan.ngay_danh_gia;
  let total = new Prisma.Decimal(0);

  raw.forEach((item, index) => {
    const label = `Kế hoạch bước ${index + 1}`;
    if (!isPlainRecord(item)) {
      errors.push(`${label}: sai định dạng`);
      return;
    }
    const action = item.hanh_dong;
    if (typeof action !== 'string' || !context.allowedActions.includes(action as ProposalActionType)) {
      errors.push(`${label}: hành động ngoài danh sách cho phép`);
      return;
    }
    if (index === 0 && action !== context.phuongAn) {
      errors.push(`${label}: bước đầu tiên phải là phương án đã chọn`);
    }

    const agency = item.ma_dai_ly ?? null;
    if (agency !== null && (typeof agency !== 'string' || !agencyCodes.has(agency))) {
      errors.push(`${label}: đại lý không có trong danh sách hệ thống cung cấp`);
    }

    const qty = typeof item.so_luong === 'number' && Number.isFinite(item.so_luong) ? item.so_luong : NaN;
    if (!(qty > 0)) {
      errors.push(`${label}: số lượng phải lớn hơn 0`);
    } else {
      total = total.plus(new Prisma.Decimal(qty));
    }

    const deadline = item.han ?? null;
    if (deadline !== null) {
      if (typeof deadline !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
        errors.push(`${label}: hạn sai định dạng`);
      } else if (deadline < plan.ngay_danh_gia || deadline > maxDeadline) {
        errors.push(`${label}: hạn phải từ hôm nay đến hạn xuất chót`);
      }
    }

    const discount = item.giam_phan_tram ?? null;
    if (discount !== null) {
      if (typeof discount !== 'number' || !Number.isFinite(discount) || discount <= 0) {
        errors.push(`${label}: mức giảm không hợp lệ`);
      } else if (plan.giam_toi_da_phan_tram === null || discount > plan.giam_toi_da_phan_tram) {
        errors.push(`${label}: mức giảm vượt chính sách khuyến mãi`);
      }
    }

    const note = typeof item.ghi_chu === 'string' ? item.ghi_chu.trim() : '';
    if (note.length > MAX_PLAN_NOTE_LENGTH) {
      errors.push(`${label}: ghi chú quá ${MAX_PLAN_NOTE_LENGTH} ký tự`);
    }

    steps.push({
      hanh_dong: action as ProposalActionType,
      ma_dai_ly: typeof agency === 'string' ? agency : null,
      so_luong: qty,
      han: typeof deadline === 'string' ? deadline : null,
      giam_phan_tram: typeof discount === 'number' ? discount : null,
      ghi_chu: note,
    });
  });

  if (total.gt(new Prisma.Decimal(plan.ton_du_can_xu_ly).plus('0.001'))) {
    errors.push('Kế hoạch: tổng số lượng vượt tồn dư');
  }

  return errors.length > 0
    ? { status: 'invalid', steps: [], errors }
    : { status: 'valid', steps, errors: [] };
}

/** Chuyển kế hoạch AI đã kiểm tra sang dạng hiển thị, bổ sung tên đại lý từ số liệu hệ thống. */
export function toProposalPlanFromLlm(
  steps: LlmPlanStepOutput[],
  actionType: ProposalActionType,
  facts: PlanFacts,
  summary: string,
): ProposalPlan {
  const names = new Map(facts.agencyCandidates.map((a) => [a.agencyCode, a.agencyName]));
  // AI chỉ biết mã đại lý: khi hiển thị thay mã bằng "tên (mã)" cho dễ đọc
  const withNames = (note: string) =>
    facts.agencyCandidates.reduce(
      (text, agency) =>
        text.replace(
          new RegExp(`(?<![\\p{L}\\p{N}(])${agency.agencyCode}(?![\\p{L}\\p{N}])`, 'gu'),
          `${agency.agencyName} (${agency.agencyCode})`,
        ),
      note,
    );
  return {
    source: 'llm',
    actionType,
    summary,
    facts,
    steps: steps.map((step, index) => ({
      order: index + 1,
      action: step.hanh_dong,
      actionLabel: ACTION_LABELS[step.hanh_dong],
      agencyCode: step.ma_dai_ly,
      agencyName: step.ma_dai_ly ? (names.get(step.ma_dai_ly) ?? null) : null,
      qty: new Prisma.Decimal(step.so_luong).toFixed(QUANTITY_DECIMAL_PLACES),
      deadline: step.han,
      discountPct: step.giam_phan_tram,
      note: withNames(step.ghi_chu),
    })),
  };
}
