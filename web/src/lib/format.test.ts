import { describe, expect, it } from 'vitest';
import { formatVndInWords } from './format';

describe('formatVndInWords', () => {
  it.each([
    [0, 'Không đồng'],
    [1_000_000, 'Một triệu đồng'],
    [1_250_000, 'Một triệu hai trăm năm mươi nghìn đồng'],
    [105, 'Một trăm linh năm đồng'],
    [21, 'Hai mươi mốt đồng'],
    [15, 'Mười lăm đồng'],
    [24, 'Hai mươi tư đồng'],
    [1_000_005, 'Một triệu không trăm linh năm đồng'],
    [1_249_999.6, 'Một triệu hai trăm năm mươi nghìn đồng'],
  ])('đọc %s thành "%s"', (amount, expected) => {
    expect(formatVndInWords(amount)).toBe(expected);
  });
});
