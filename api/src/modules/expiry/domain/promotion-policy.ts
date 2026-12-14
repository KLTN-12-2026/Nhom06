export interface PromotionPolicyRange {
  minDays: number;
  maxDays: number;
}

/**
 * Kiểm tra danh sách khoảng chính sách khuyến mãi (hàm thuần): mỗi khoảng min <= max,
 * các khoảng không chồng lên nhau. Trả danh sách lỗi theo dòng (rỗng nếu hợp lệ).
 */
export function validatePromotionRanges(
  items: PromotionPolicyRange[],
): Array<{ field: string; message: string }> {
  const errors: Array<{ field: string; message: string }> = [];
  items.forEach((item, index) => {
    if (item.maxDays < item.minDays) {
      errors.push({ field: `items.${index}.maxDays`, message: 'Số ngày tối đa phải lớn hơn hoặc bằng số ngày tối thiểu' });
    }
  });
  const sorted = items
    .map((item, index) => ({ ...item, index }))
    .sort((a, b) => a.minDays - b.minDays);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].minDays <= sorted[i - 1].maxDays) {
      errors.push({
        field: `items.${sorted[i].index}.minDays`,
        message: `Khoảng ${sorted[i].minDays}–${sorted[i].maxDays} ngày chồng lên khoảng ${sorted[i - 1].minDays}–${sorted[i - 1].maxDays} ngày`,
      });
    }
  }
  return errors;
}
