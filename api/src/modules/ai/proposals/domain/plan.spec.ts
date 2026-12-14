import { Prisma } from '@prisma/client';
import { buildPlanFacts, buildRulePlan, BuildPlanFactsInput } from './plan';

const POLICIES = [
  { minDays: 1, maxDays: 7, maxDiscountPct: '20.00' },
  { minDays: 8, maxDays: 14, maxDiscountPct: '10.00' },
  { minDays: 15, maxDays: 30, maxDiscountPct: '5.00' },
];

function baseInput(overrides: Partial<BuildPlanFactsInput> = {}): BuildPlanFactsInput {
  return {
    evaluationDate: '2026-12-14',
    expiryDate: '2026-12-22',
    daysRemaining: 8,
    isExpired: false,
    minDeliveryDays: 7,
    surplusQty: '163.540',
    unit: 'thùng',
    agencies: [
      { agencyCode: 'DL003', agencyName: 'Đại lý Sơn Trà', qtyInLookback: '180' },
      { agencyCode: 'DL001', agencyName: 'Đại lý Hòa Khánh', qtyInLookback: '360' },
      { agencyCode: 'DL002', agencyName: 'Đại lý Liên Chiểu', qtyInLookback: '90' },
      { agencyCode: 'DL004', agencyName: 'Đại lý Ngũ Hành Sơn', qtyInLookback: '45' },
      { agencyCode: 'DL005', agencyName: 'Đại lý Cẩm Lệ', qtyInLookback: '0' },
    ],
    supplier: { code: 'NCC01', name: 'Công ty Sữa Miền Trung' },
    promotionPolicies: POLICIES,
    ...overrides,
  };
}

function sumQty(steps: { qty: string }[]): Prisma.Decimal {
  return steps.reduce((sum, s) => sum.plus(new Prisma.Decimal(s.qty)), new Prisma.Decimal(0));
}

describe('buildPlanFacts', () => {
  it('hạn xuất chót = HSD − số ngày giao tối thiểu, số ngày còn xuất được tính cả hôm nay', () => {
    const facts = buildPlanFacts(baseInput());
    expect(facts.shipByDate).toBe('2026-12-15');
    expect(facts.daysToShip).toBe(2);
  });

  it('chọn tối đa 3 đại lý mua nhiều nhất, bỏ đại lý không mua; sức nhận thêm = sức mua/ngày × số ngày, làm tròn xuống', () => {
    const facts = buildPlanFacts(baseInput());
    expect(facts.agencyCandidates.map((a) => a.agencyCode)).toEqual(['DL001', 'DL003', 'DL002']);
    // 360/90 = 4/ngày × 2 ngày = 8
    expect(facts.agencyCandidates[0]).toMatchObject({ avgDailyQty: '4.000', absorbableQty: '8.000' });
    // 90/90 = 1/ngày × 2 ngày = 2
    expect(facts.agencyCandidates[2].absorbableQty).toBe('2.000');
  });

  it('chọn đúng khoảng chính sách khuyến mãi theo số ngày còn lại; lô hết hạn không có khuyến mãi', () => {
    expect(buildPlanFacts(baseInput()).promotion).toEqual({ minDays: 8, maxDays: 14, maxDiscountPct: 10 });
    expect(buildPlanFacts(baseInput({ daysRemaining: 5 })).promotion?.maxDiscountPct).toBe(20);
    expect(buildPlanFacts(baseInput({ daysRemaining: 45 })).promotion).toBeNull();
    expect(buildPlanFacts(baseInput({ daysRemaining: -3, isExpired: true })).promotion).toBeNull();
  });

  it('đã quá hạn xuất chót hoặc lô hết hạn: không còn ngày xuất, đại lý không nhận thêm được', () => {
    const facts = buildPlanFacts(baseInput({ expiryDate: '2026-12-18', daysRemaining: 4 }));
    expect(facts.shipByDate).toBe('2026-12-11');
    expect(facts.daysToShip).toBe(0);
    expect(facts.agencyCandidates.every((a) => a.absorbableQty === '0.000')).toBe(true);
  });
});

describe('buildRulePlan', () => {
  it('liên hệ đại lý: chia cho đại lý theo sức nhận, phần còn lại khuyến mãi trong mức chính sách; tổng = tồn dư', () => {
    const facts = buildPlanFacts(baseInput());
    const plan = buildRulePlan(
      'CONTACT_AGENCY',
      ['CONTACT_AGENCY', 'CONSIDER_PROMOTION', 'RETURN_TO_SUPPLIER'],
      facts,
    );
    expect(plan.source).toBe('rule');
    expect(plan.steps.map((s) => [s.action, s.agencyCode, s.qty])).toEqual([
      ['CONTACT_AGENCY', 'DL001', '8.000'],
      ['CONTACT_AGENCY', 'DL003', '4.000'],
      ['CONTACT_AGENCY', 'DL002', '2.000'],
      ['CONSIDER_PROMOTION', null, '149.540'],
    ]);
    expect(plan.steps[3].discountPct).toBe(10);
    expect(plan.steps.every((s) => s.deadline === '2026-12-15')).toBe(true);
    expect(sumQty(plan.steps).toFixed(3)).toBe('163.540');
  });

  it('không có chính sách khuyến mãi phù hợp: phần còn lại chuyển sang trả nhà cung cấp', () => {
    const facts = buildPlanFacts(baseInput({ promotionPolicies: [] }));
    const plan = buildRulePlan(
      'CONTACT_AGENCY',
      ['CONTACT_AGENCY', 'CONSIDER_PROMOTION', 'RETURN_TO_SUPPLIER'],
      facts,
    );
    const last = plan.steps[plan.steps.length - 1];
    expect(last.action).toBe('RETURN_TO_SUPPLIER');
    expect(last.note).toContain('NCC01');
  });

  it('hủy: một bước hủy toàn bộ tồn dư, hạn là hôm nay', () => {
    const facts = buildPlanFacts(baseInput({ expiryDate: '2026-10-22', daysRemaining: -53, isExpired: true, surplusQty: '80' }));
    const plan = buildRulePlan('DISPOSE', ['DISPOSE', 'RETURN_TO_SUPPLIER'], facts);
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0]).toMatchObject({ action: 'DISPOSE', qty: '80.000', deadline: '2026-12-14' });
  });

  it('trả nhà cung cấp: ghi tên nhà cung cấp của lô', () => {
    const facts = buildPlanFacts(baseInput());
    const plan = buildRulePlan('RETURN_TO_SUPPLIER', ['DISPOSE', 'RETURN_TO_SUPPLIER'], facts);
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0].note).toContain('NCC01 Công ty Sữa Miền Trung');
  });

  it('ưu tiên FEFO: lượng xuất theo sức nhận của đại lý, không vượt tồn dư', () => {
    const facts = buildPlanFacts(
      baseInput({ expiryDate: '2027-01-03', daysRemaining: 20, surplusQty: '376.020' }),
    );
    const plan = buildRulePlan(
      'PRIORITIZE_FEFO',
      ['PRIORITIZE_FEFO', 'CONTACT_AGENCY', 'CONSIDER_PROMOTION'],
      facts,
    );
    expect(plan.steps[0].action).toBe('PRIORITIZE_FEFO');
    expect(plan.steps[0].note).toContain('Đại lý Hòa Khánh');
    expect(sumQty(plan.steps).lte(new Prisma.Decimal('376.020'))).toBe(true);
    // Còn 20 ngày → khoảng 15–30 ngày, giảm tối đa 5%
    const promo = plan.steps.find((s) => s.action === 'CONSIDER_PROMOTION');
    expect(promo?.discountPct).toBe(5);
  });

  it('không đại lý nào mua trong 90 ngày: một bước chào hàng chung cho toàn bộ tồn dư', () => {
    const facts = buildPlanFacts(baseInput({ agencies: [] }));
    const plan = buildRulePlan('CONTACT_AGENCY', ['CONTACT_AGENCY', 'CONSIDER_PROMOTION'], facts);
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0]).toMatchObject({ action: 'CONTACT_AGENCY', agencyCode: null, qty: '163.540' });
  });

  it('đại lý có mua nhưng không nhận thêm được trước hạn xuất: một bước chào hàng cho các đại lý đó kèm mức giảm chính sách', () => {
    const facts = buildPlanFacts(
      baseInput({ evaluationDate: '2026-12-15', daysRemaining: 7, agencies: [{ agencyCode: 'DL002', agencyName: 'Cửa hàng Thanh Khê', qtyInLookback: '61' }] }),
    );
    expect(facts.daysToShip).toBe(1);
    expect(facts.agencyCandidates[0].absorbableQty).toBe('0.000');
    const plan = buildRulePlan('CONTACT_AGENCY', ['CONTACT_AGENCY', 'CONSIDER_PROMOTION', 'RETURN_TO_SUPPLIER'], facts);
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0]).toMatchObject({ action: 'CONTACT_AGENCY', qty: '163.540', discountPct: 20 });
    expect(plan.steps[0].note).toContain('Cửa hàng Thanh Khê');
  });

  it('lô đã hết tồn (đã xuất hoặc hủy xong): không còn bước nào, ghi rõ trong tóm tắt', () => {
    const facts = buildPlanFacts(baseInput({ surplusQty: '0' }));
    const plan = buildRulePlan('DISPOSE', ['DISPOSE', 'RETURN_TO_SUPPLIER'], facts);
    expect(plan.steps).toEqual([]);
    expect(plan.summary).toBe('Lô đã hết tồn, không còn lượng nào cần xử lý thêm.');
  });
});
