import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { usePromotionPoliciesQuery, useReplacePromotionPoliciesMutation } from '../hooks';
import { type PromotionPolicy } from '../types';

interface PromotionPolicyCardProps {
  canManage: boolean;
  onSuccess: (message: string) => void;
}

interface DraftRow {
  key: string;
  minDays: string;
  maxDays: string;
  maxDiscountPct: string;
}

function toDraft(rows: PromotionPolicy[]): DraftRow[] {
  return rows.map((row) => ({
    key: row.id,
    minDays: String(row.minDays),
    maxDays: String(row.maxDays),
    maxDiscountPct: String(row.maxDiscountPct),
  }));
}

function formatPct(value: number): string {
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
}

/** Kiểm tra nhanh phía web; backend kiểm tra lại (số nguyên, min <= max, không chồng khoảng, 0–100%). */
function validateDraft(rows: DraftRow[]): string | null {
  for (const row of rows) {
    if (!/^\d+$/.test(row.minDays.trim()) || !/^\d+$/.test(row.maxDays.trim())) {
      return 'Số ngày phải là số nguyên không âm';
    }
    if (Number(row.maxDays) < Number(row.minDays)) {
      return 'Số ngày tối đa phải lớn hơn hoặc bằng số ngày tối thiểu';
    }
    const pct = Number(row.maxDiscountPct.replace(',', '.'));
    if (row.maxDiscountPct.trim() === '' || Number.isNaN(pct) || pct < 0 || pct > 100) {
      return 'Mức giảm phải từ 0 đến 100%';
    }
  }
  return null;
}

/**
 * Chính sách khuyến mãi (D-030): mức giảm tối đa theo số ngày còn lại của lô. Kế hoạch xử lý
 * (do hệ thống hay AI lập) không được đề xuất mức giảm vượt chính sách này.
 */
export function PromotionPolicyCard({ canManage, onSuccess }: PromotionPolicyCardProps) {
  const query = usePromotionPoliciesQuery();
  const mutation = useReplacePromotionPoliciesMutation();
  const [draft, setDraft] = useState<DraftRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rows = query.data ?? [];
  const editing = draft !== null;

  const updateRow = (key: string, field: keyof Omit<DraftRow, 'key'>, value: string) => {
    setDraft((current) => current?.map((row) => (row.key === key ? { ...row, [field]: value } : row)) ?? null);
  };

  const handleSave = async () => {
    if (!draft) return;
    const message = validateDraft(draft);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    try {
      await mutation.mutateAsync(
        draft.map((row) => ({
          minDays: Number(row.minDays),
          maxDays: Number(row.maxDays),
          maxDiscountPct: Number(row.maxDiscountPct.replace(',', '.')),
        })),
      );
      setDraft(null);
      onSuccess('Đã cập nhật chính sách khuyến mãi');
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setError(apiErr?.errors?.[0]?.message ?? apiErr?.message ?? 'Không lưu được chính sách khuyến mãi');
    }
  };

  return (
    <Card data-testid="promotion-policy-card">
      <CardHeader className="flex flex-col gap-3 border-b border-border sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="text-lg font-semibold">Chính sách khuyến mãi</CardTitle>
          <CardDescription>
            Mức giảm tối đa được đề xuất trong kế hoạch xử lý, theo số ngày còn lại của lô.
          </CardDescription>
        </div>
        {canManage && !editing && (
          <Button type="button" variant="secondary" onClick={() => setDraft(toDraft(rows))}>
            Sửa chính sách
          </Button>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {query.isLoading ? (
          <p className="px-6 py-4 text-sm text-[var(--text-muted)]">Đang tải chính sách...</p>
        ) : query.isError ? (
          <p className="px-6 py-4 text-sm text-[var(--risk-critical-fg)]">
            Không tải được chính sách khuyến mãi.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead className="bg-[var(--surface-muted)] text-left">
                <tr>
                  <th className="px-6 py-2.5 font-medium">Số ngày còn lại</th>
                  <th className="px-6 py-2.5 text-right font-medium">Giảm tối đa</th>
                  {editing && <th className="w-12 px-3 py-2.5" />}
                </tr>
              </thead>
              <tbody>
                {editing
                  ? draft.map((row, index) => (
                      <tr key={row.key} className="border-t border-border">
                        <td className="px-6 py-2">
                          <div className="flex items-center gap-2">
                            <Input
                              aria-label={`Từ ngày, dòng ${index + 1}`}
                              inputMode="numeric"
                              className="h-9 w-20"
                              value={row.minDays}
                              onChange={(e) => updateRow(row.key, 'minDays', e.target.value)}
                            />
                            <span className="text-[var(--text-muted)]">đến</span>
                            <Input
                              aria-label={`Đến ngày, dòng ${index + 1}`}
                              inputMode="numeric"
                              className="h-9 w-20"
                              value={row.maxDays}
                              onChange={(e) => updateRow(row.key, 'maxDays', e.target.value)}
                            />
                            <span className="text-[var(--text-muted)]">ngày</span>
                          </div>
                        </td>
                        <td className="px-6 py-2">
                          <div className="flex items-center justify-end gap-2">
                            <Input
                              aria-label={`Mức giảm, dòng ${index + 1}`}
                              inputMode="decimal"
                              className="h-9 w-20 text-right"
                              value={row.maxDiscountPct}
                              onChange={(e) => updateRow(row.key, 'maxDiscountPct', e.target.value)}
                            />
                            <span className="text-[var(--text-muted)]">%</span>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Xóa dòng ${index + 1}`}
                            onClick={() => setDraft((current) => current?.filter((r) => r.key !== row.key) ?? null)}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </td>
                      </tr>
                    ))
                  : rows.map((row) => (
                      <tr key={row.id} className="border-t border-border">
                        <td className="px-6 py-2.5 tabular-nums">
                          {row.minDays}–{row.maxDays} ngày
                        </td>
                        <td className="px-6 py-2.5 text-right font-medium tabular-nums">
                          {formatPct(row.maxDiscountPct)}
                        </td>
                      </tr>
                    ))}
                {!editing && rows.length === 0 && (
                  <tr>
                    <td colSpan={2} className="px-6 py-3 text-[var(--text-muted)]">
                      Chưa có chính sách: kế hoạch xử lý sẽ không đề xuất mức giảm.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {editing && (
          <div className="space-y-3 border-t border-border px-6 py-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setDraft((current) => [
                  ...(current ?? []),
                  { key: `new-${Date.now()}`, minDays: '', maxDays: '', maxDiscountPct: '' },
                ])
              }
            >
              <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
              Thêm khoảng
            </Button>
            {error && (
              <p role="alert" className="text-sm text-[var(--risk-critical-fg)]">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setDraft(null);
                  setError(null);
                }}
                disabled={mutation.isPending}
              >
                Hủy
              </Button>
              <Button type="button" onClick={() => void handleSave()} disabled={mutation.isPending}>
                {mutation.isPending ? 'Đang lưu...' : 'Lưu chính sách'}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
