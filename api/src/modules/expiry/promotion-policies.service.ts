import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { writeAuditLog } from '../../common/utils/audit-log.util';
import { PrismaService } from '../../prisma/prisma.service';
import { validatePromotionRanges } from './domain/promotion-policy';
import { ReplacePromotionPoliciesDto } from './dto/promotion-policy.dto';

export interface PromotionPolicyResponse {
  id: string;
  minDays: number;
  maxDays: number;
  maxDiscountPct: number;
}

function toResponse(row: { id: string; minDays: number; maxDays: number; maxDiscountPct: Prisma.Decimal }): PromotionPolicyResponse {
  return {
    id: row.id,
    minDays: row.minDays,
    maxDays: row.maxDays,
    maxDiscountPct: Number(row.maxDiscountPct.toString()),
  };
}

/** Chính sách khuyến mãi theo số ngày còn lại (D-030), dùng giới hạn mức giảm trong kế hoạch xử lý. */
@Injectable()
export class PromotionPoliciesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<PromotionPolicyResponse[]> {
    const rows = await this.prisma.promotionPolicy.findMany({ orderBy: { minDays: 'asc' } });
    return rows.map(toResponse);
  }

  /** Thay toàn bộ bảng chính sách trong một transaction, ghi nhật ký trước/sau. */
  async replace(dto: ReplacePromotionPoliciesDto, actorUserId: string): Promise<PromotionPolicyResponse[]> {
    const errors = validatePromotionRanges(dto.items);
    if (errors.length) {
      throw new BadRequestException({ message: 'Chính sách khuyến mãi không hợp lệ', errors });
    }
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.promotionPolicy.findMany({ orderBy: { minDays: 'asc' } });
      await tx.promotionPolicy.deleteMany();
      await tx.promotionPolicy.createMany({
        data: dto.items.map((item) => ({
          minDays: item.minDays,
          maxDays: item.maxDays,
          maxDiscountPct: new Prisma.Decimal(item.maxDiscountPct),
        })),
      });
      await writeAuditLog(tx, {
        actorUserId,
        eventType: 'PROMOTION_POLICY_UPDATED',
        entityType: 'promotion_policy',
        oldData: { items: before.map(toResponse).map(({ id: _id, ...rest }) => rest) },
        newData: { items: dto.items.map((item) => ({ ...item })) },
      });
    });
    return this.list();
  }
}
