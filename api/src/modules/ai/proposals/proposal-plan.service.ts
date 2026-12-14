import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { diffCalendarDays, formatDateOnly, getVnTodayDateString } from '../../expiry/domain/vn-date';
import { ExpiryThresholdsService } from '../../expiry/expiry-thresholds.service';
import { AGENCY_LOOKBACK_DAYS, buildPlanFacts, buildRulePlan, PlanFacts, ProposalPlan } from './domain/plan';
import { ProposalActionType } from './domain/rules';

export interface PlanContext {
  lotId: string;
  productId: string;
  unit: string;
  expiryDate: string; // YYYY-MM-DD
  proposedQty: string;
  currentOnHandQty: string;
  actionType: ProposalActionType;
  allowedActions: ProposalActionType[];
}

/**
 * Lấy số liệu thật từ DB cho kế hoạch thực hiện (D-030): đại lý mua nhiều, NCC của lô,
 * số ngày giao tối thiểu, chính sách khuyến mãi. Chỉ đọc, không đổi dữ liệu.
 */
@Injectable()
export class ProposalPlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly thresholdsService: ExpiryThresholdsService,
  ) {}

  async buildFacts(ctx: PlanContext): Promise<PlanFacts> {
    const today = getVnTodayDateString();
    const daysRemaining = diffCalendarDays(ctx.expiryDate, today);

    const [minDeliveryDays, agencies, lot, policies] = await Promise.all([
      this.thresholdsService.getMinDeliveryDays(today),
      this.prisma.$queryRaw<Array<{ code: string; name: string; qty: string }>>`
        SELECT a.code, a.name, SUM(oi.quantity)::text AS qty
        FROM outbound_receipt_items oi
        JOIN outbound_receipts o ON o.id = oi.outbound_id
        JOIN agency_orders ao ON ao.id = o.order_id
        JOIN agencies a ON a.id = ao.agency_id
        JOIN lots l ON l.id = oi.lot_id
        WHERE o.status = 'confirmed'
          AND o.outbound_type = 'ORDER'
          AND a.status = 'active'
          AND l.product_id = ${ctx.productId}::uuid
          AND o.confirmed_at >= now() - (${AGENCY_LOOKBACK_DAYS}::int * interval '1 day')
        GROUP BY a.code, a.name
      `,
      this.prisma.lot.findUnique({
        where: { id: ctx.lotId },
        select: { supplier: { select: { code: true, name: true } } },
      }),
      this.prisma.promotionPolicy.findMany({ orderBy: { minDays: 'asc' } }),
    ]);

    // Tồn dư dùng cho kế hoạch không vượt tồn hiện tại (có thể đã xuất bớt sau lúc phân tích)
    const proposed = new Prisma.Decimal(ctx.proposedQty);
    const onHand = new Prisma.Decimal(ctx.currentOnHandQty);
    const surplus = Prisma.Decimal.max(0, Prisma.Decimal.min(proposed, onHand));

    return buildPlanFacts({
      evaluationDate: today,
      expiryDate: ctx.expiryDate,
      daysRemaining,
      isExpired: daysRemaining < 0,
      minDeliveryDays,
      surplusQty: surplus,
      unit: ctx.unit,
      agencies: agencies.map((row) => ({
        agencyCode: row.code,
        agencyName: row.name,
        qtyInLookback: row.qty,
      })),
      supplier: lot?.supplier ?? null,
      promotionPolicies: policies.map((row) => ({
        minDays: row.minDays,
        maxDays: row.maxDays,
        maxDiscountPct: row.maxDiscountPct,
      })),
    });
  }

  async buildRulePlan(ctx: PlanContext): Promise<ProposalPlan> {
    const facts = await this.buildFacts(ctx);
    return buildRulePlan(ctx.actionType, ctx.allowedActions, facts);
  }

  /** Dựng số liệu + kế hoạch quy tắc cho một đề xuất (dùng khi gửi AI lập kế hoạch). */
  async buildForProposal(proposalId: string): Promise<{ facts: PlanFacts; rulePlan: ProposalPlan } | null> {
    const row = await this.prisma.treatmentProposal.findUnique({
      where: { id: proposalId },
      select: {
        actionType: true,
        proposedQty: true,
        snapshot: true,
        lot: {
          select: {
            id: true,
            productId: true,
            expiryDate: true,
            balance: { select: { onHandQty: true } },
            product: { select: { unit: true } },
          },
        },
      },
    });
    if (!row) return null;
    const snapshot =
      row.snapshot && typeof row.snapshot === 'object' && !Array.isArray(row.snapshot)
        ? (row.snapshot as { allowedActions?: ProposalActionType[] })
        : {};
    const actionType = row.actionType as ProposalActionType;
    const ctx: PlanContext = {
      lotId: row.lot.id,
      productId: row.lot.productId,
      unit: row.lot.product.unit,
      expiryDate: formatDateOnly(row.lot.expiryDate),
      proposedQty: row.proposedQty.toString(),
      currentOnHandQty: (row.lot.balance?.onHandQty ?? 0).toString(),
      actionType,
      allowedActions:
        Array.isArray(snapshot.allowedActions) && snapshot.allowedActions.length > 0
          ? snapshot.allowedActions
          : [actionType],
    };
    const facts = await this.buildFacts(ctx);
    return { facts, rulePlan: buildRulePlan(ctx.actionType, ctx.allowedActions, facts) };
  }
}
