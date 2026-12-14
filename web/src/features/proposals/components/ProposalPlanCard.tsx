import { ChevronRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateVi, formatEstimatedQuantity } from '@/lib/format';
import { type ProposalPlan, type ProposalPlanStep } from '../types';

interface ProposalPlanCardProps {
  plan: ProposalPlan | null;
  /** Đang xem trước kế hoạch cho phương án khác (chưa duyệt) */
  isPreview?: boolean;
  isLoading?: boolean;
}

const SOURCE_TEXT: Record<ProposalPlan['source'], string> = {
  llm: 'Do AI soạn từ số liệu hệ thống, đã qua kiểm tra.',
  rule: 'Do hệ thống lập từ số liệu theo quy tắc.',
};

function formatPct(value: number): string {
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
}

function StepMeta({ step, unit }: { step: ProposalPlanStep; unit: string }) {
  const parts: string[] = [`${formatEstimatedQuantity(step.qty)} ${unit}`];
  if (step.deadline) parts.push(`trước ${formatDateVi(step.deadline)}`);
  if (step.discountPct !== null) parts.push(`giảm tối đa ${formatPct(step.discountPct)}`);
  return <span className="tabular-nums">{parts.join(' · ')}</span>;
}

/**
 * Thẻ "Kế hoạch thực hiện gợi ý" (D-030): phương án trả lời "làm gì", kế hoạch trả lời "làm thế nào"
 * (cho ai, bao nhiêu, trước ngày nào). Kèm số liệu đã dùng để quản lý đối chiếu.
 */
export function ProposalPlanCard({ plan, isPreview = false, isLoading = false }: ProposalPlanCardProps) {
  if (isLoading) {
    return (
      <Card data-testid="proposal-plan-card">
        <CardContent className="p-6 text-sm text-[var(--text-muted)]">Đang lập kế hoạch cho phương án đã chọn...</CardContent>
      </Card>
    );
  }
  if (!plan) return null;
  const { facts } = plan;
  const unit = facts.unit;

  return (
    <Card data-testid="proposal-plan-card">
      <CardHeader className="flex flex-col gap-1 border-b border-border px-4 py-4 sm:px-6">
        <CardTitle className="text-lg font-semibold">
          {isPreview ? 'Kế hoạch cho phương án đã chọn (xem trước)' : 'Kế hoạch thực hiện gợi ý'}
        </CardTitle>
        <p className="text-sm text-[var(--text-muted)]">{plan.summary}</p>
      </CardHeader>

      <CardContent className="space-y-5 p-4 sm:p-6">
        {plan.steps.length === 0 && (
          <p className="text-sm text-[var(--text-muted)]">Không còn bước nào cần thực hiện.</p>
        )}
        <ol className="space-y-3">
          {plan.steps.map((step) => (
            <li key={step.order} className="flex gap-3">
              <span
                aria-hidden="true"
                className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--brand)] text-xs font-semibold text-[var(--brand-fg)]"
              >
                {step.order}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-medium text-[var(--text)]">
                    {step.actionLabel}
                    {step.agencyName ? `: ${step.agencyName}` : ''}
                  </span>
                  {step.agencyCode && (
                    <span className="text-xs text-[var(--text-muted)]">{step.agencyCode}</span>
                  )}
                </div>
                <div className="mt-0.5 text-sm text-[var(--text)]">
                  <StepMeta step={step} unit={unit} />
                </div>
                <p className="mt-1 text-sm text-[var(--text-muted)]">{step.note}</p>
              </div>
            </li>
          ))}
        </ol>

        <p className="border-t border-border pt-3 text-xs text-[var(--text-muted)]">
          {SOURCE_TEXT[plan.source]} Kế hoạch chỉ là gợi ý: phê duyệt không tự tạo phiếu xuất hay đổi
          tồn kho.
        </p>

        <details className="group border-t border-border pt-4">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm text-[var(--text-muted)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--info)] [&::-webkit-details-marker]:hidden">
            <ChevronRight
              className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90"
              aria-hidden="true"
            />
            <span>Số liệu dùng để lập kế hoạch</span>
          </summary>

          <div className="mt-3 space-y-4 text-sm">
            <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-6 gap-y-2">
              <dt className="text-[var(--text-muted)]">Tồn dư cần xử lý</dt>
              <dd className="tabular-nums">
                {formatEstimatedQuantity(facts.surplusQty)} {unit}
              </dd>
              <dt className="text-[var(--text-muted)]">Hạn xuất chót cho đại lý</dt>
              <dd className="tabular-nums">
                {formatDateVi(facts.shipByDate)} (HSD {formatDateVi(facts.expiryDate)} trừ{' '}
                {facts.minDeliveryDays} ngày giao tối thiểu)
              </dd>
              <dt className="text-[var(--text-muted)]">Số ngày còn xuất được</dt>
              <dd className="tabular-nums">{facts.daysToShip} ngày</dd>
              <dt className="text-[var(--text-muted)]">Nhà cung cấp của lô</dt>
              <dd>{facts.supplier ? `${facts.supplier.code} · ${facts.supplier.name}` : '—'}</dd>
              <dt className="text-[var(--text-muted)]">Chính sách khuyến mãi</dt>
              <dd>
                {facts.promotion
                  ? `Lô còn ${facts.promotion.minDays}–${facts.promotion.maxDays} ngày: giảm tối đa ${formatPct(facts.promotion.maxDiscountPct)}`
                  : 'Không áp dụng cho số ngày còn lại này'}
              </dd>
            </dl>

            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="bg-[var(--surface-muted)] text-left">
                  <tr>
                    <th className="px-3 py-2 font-medium">Đại lý mua nhiều nhất</th>
                    <th className="px-3 py-2 text-right font-medium">
                      Đã nhận {facts.lookbackDays} ngày
                    </th>
                    <th className="px-3 py-2 text-right font-medium">Trung bình/ngày</th>
                    <th className="px-3 py-2 text-right font-medium">Nhận thêm ước tính</th>
                  </tr>
                </thead>
                <tbody>
                  {facts.agencyCandidates.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-3 text-[var(--text-muted)]">
                        Chưa có đại lý nào nhận sản phẩm này trong {facts.lookbackDays} ngày qua.
                      </td>
                    </tr>
                  ) : (
                    facts.agencyCandidates.map((agency) => (
                      <tr key={agency.agencyCode} className="border-t border-border">
                        <td className="px-3 py-2">
                          {agency.agencyName}{' '}
                          <span className="text-xs text-[var(--text-muted)]">{agency.agencyCode}</span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatEstimatedQuantity(agency.qtyInLookback)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatEstimatedQuantity(agency.avgDailyQty)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatEstimatedQuantity(agency.absorbableQty)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Nhận thêm ước tính = trung bình/ngày × số ngày còn xuất được, làm tròn xuống. Lấy từ phiếu
              xuất cho đại lý đã xác nhận.
            </p>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}
