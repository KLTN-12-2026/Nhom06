import { computeSimulatedHistoryShiftDays } from '../prisma/seed/demand-history';

describe('computeSimulatedHistoryShiftDays (seed demo dời lịch sử mô phỏng)', () => {
  it('dời bội số 7 ngày để ngày cuối sát D - 1 mà không vượt', () => {
    // Ngày cuối CSV 22/11/2026, D = 14/12/2026 → mục tiêu 13/12 (cách 21 ngày)
    expect(computeSimulatedHistoryShiftDays('2026-11-22', '2026-12-14')).toBe(21);
    // D = 16/12 → mục tiêu 15/12 (cách 23 ngày) → chỉ dời 21 để giữ thứ trong tuần
    expect(computeSimulatedHistoryShiftDays('2026-11-22', '2026-12-16')).toBe(21);
  });

  it('không dời khi ngày cuối đã nằm trong 7 ngày trước D', () => {
    expect(computeSimulatedHistoryShiftDays('2026-11-22', '2026-11-23')).toBe(0);
    expect(computeSimulatedHistoryShiftDays('2026-11-22', '2026-11-29')).toBe(0);
  });

  it('dời lùi khi D sớm hơn ngày cuối của dữ liệu', () => {
    expect(computeSimulatedHistoryShiftDays('2026-11-22', '2026-11-20')).toBe(-7);
  });
});
