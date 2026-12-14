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
