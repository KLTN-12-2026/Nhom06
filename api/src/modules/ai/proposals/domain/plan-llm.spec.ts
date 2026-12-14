import { buildLlmInput, LlmExplanationInput, validateLlmOutput } from './llm-guard';
import { buildLlmPlanInput, buildPlanFacts, buildRulePlan, validateLlmPlan } from './plan';

/** Đề xuất CONTACT_AGENCY còn 8 ngày, 3 đại lý, chính sách 8–14 ngày giảm tối đa 10%. */
function makeInput(): LlmExplanationInput {
  const facts = buildPlanFacts({
    evaluationDate: '2026-12-14',
    expiryDate: '2026-12-22',
    daysRemaining: 8,
    isExpired: false,
    minDeliveryDays: 7,
    surplusQty: '163.540',
    unit: 'thùng',
    agencies: [
      { agencyCode: 'DL001', agencyName: 'Đại lý Hòa Khánh', qtyInLookback: '360' },
      { agencyCode: 'DL003', agencyName: 'Đại lý Sơn Trà', qtyInLookback: '180' },
    ],
    supplier: { code: 'NCC01', name: 'Công ty Sữa Miền Trung' },
    promotionPolicies: [{ minDays: 8, maxDays: 14, maxDiscountPct: '10' }],
  });
  const allowed = ['CONTACT_AGENCY', 'CONSIDER_PROMOTION', 'RETURN_TO_SUPPLIER'] as const;
  const rulePlan = buildRulePlan('CONTACT_AGENCY', allowed, facts);
  const base = buildLlmInput({
    lotCode: 'SP002-B0197',
    productCode: 'SP002',
    productName: 'Sữa tươi ít đường 180ml lốc 4',
    productUnit: 'thùng',
    expiryDate: '2026-12-22',
    daysRemaining: 8,
    onHandSnapshot: '220',
    allocatedDemand: '56.46',
    estimatedConsumption: '56.46',
    estimatedSurplus: '163.54',
    riskLevel: 'high',
    actionType: 'CONTACT_AGENCY',
    proposedQty: '163.54',
    allowedActions: [...allowed],
  });
  return { ...base, ke_hoach: buildLlmPlanInput(facts, rulePlan) };
}

const NUMBERS = {
  ton_luc_phan_tich: 220,
  nhu_cau_phan_bo_duoc: 56.46,
  tieu_thu_uoc_tinh: 56.46,
  ton_du_uoc_tinh: 163.54,
  luong_de_xuat: 163.54,
  so_ngay_con_lai: 8,
};

const GOOD_PLAN = [
  { hanh_dong: 'CONTACT_AGENCY', ma_dai_ly: 'DL001', so_luong: 8, han: '2026-12-15', giam_phan_tram: null, ghi_chu: 'Gọi DL001 nhận thêm 8 thùng trước 15/12/2026.' },
  { hanh_dong: 'CONTACT_AGENCY', ma_dai_ly: 'DL003', so_luong: 4, han: '2026-12-15', giam_phan_tram: null, ghi_chu: 'Gọi DL003 nhận thêm 4 thùng.' },
  { hanh_dong: 'CONSIDER_PROMOTION', ma_dai_ly: null, so_luong: 151.54, han: '2026-12-15', giam_phan_tram: 10, ghi_chu: 'Giảm 10% cho phần còn lại.' },
];

function respond(plan: unknown, explanation = 'Lô SP002-B0197 còn 8 ngày, tồn dư 163,54 thùng. Đề xuất giao DL001 8 thùng, DL003 4 thùng, phần còn lại giảm 10% trước 15/12/2026.') {
  return JSON.stringify({ explanation, action: 'CONTACT_AGENCY', numbers: NUMBERS, ke_hoach: plan });
}

describe('Kế hoạch do AI lập: dữ liệu gửi AI', () => {
  it('chỉ gửi mã đại lý / mã NCC, không gửi tên; ghi chú quy tắc (có tên) bị xóa', () => {
    const input = makeInput();
    const text = JSON.stringify(input.ke_hoach);
    expect(text).toContain('DL001');
    expect(text).toContain('NCC01');
    expect(text).not.toContain('Hòa Khánh');
    expect(text).not.toContain('Sữa Miền Trung');
    expect(input.ke_hoach!.ke_hoach_quy_tac.every((s) => s.ghi_chu === '')).toBe(true);
    expect(input.ke_hoach!.han_xuat_chot).toBe('2026-12-15');
    expect(input.ke_hoach!.giam_toi_da_phan_tram).toBe(10);
  });
});

describe('Rào chắn kế hoạch AI', () => {
  it('kế hoạch hợp lệ: diễn giải và kế hoạch đều đạt, số trong lời văn có nguồn', () => {
    const result = validateLlmOutput(respond(GOOD_PLAN), makeInput());
    expect(result.errors).toEqual([]);
    expect(result.status).toBe('valid');
    expect(result.plan?.status).toBe('valid');
    expect(result.plan?.steps).toHaveLength(3);
  });

  it('AI không trả kế hoạch: diễn giải vẫn đạt, kế hoạch "missing" (dùng kế hoạch quy tắc)', () => {
    const raw = JSON.stringify({
      explanation: 'Lô SP002-B0197 còn 8 ngày, tồn dư 163,54 thùng.',
      action: 'CONTACT_AGENCY',
      numbers: NUMBERS,
    });
    const result = validateLlmOutput(raw, makeInput());
    expect(result.status).toBe('valid');
    expect(result.plan?.status).toBe('missing');
  });

  const input = makeInput();
  const ctx = { phuongAn: input.phuong_an, allowedActions: input.allowed_actions };

  it.each([
    ['đại lý bịa', [{ ...GOOD_PLAN[0], ma_dai_ly: 'DL999' }], 'đại lý không có trong danh sách'],
    ['hành động ngoài danh sách', [{ ...GOOD_PLAN[0], hanh_dong: 'DISPOSE' }], 'ngoài danh sách cho phép'],
    ['bước đầu không phải phương án đã chọn', [GOOD_PLAN[2]], 'bước đầu tiên phải là phương án'],
    ['tổng vượt tồn dư', [{ ...GOOD_PLAN[0], so_luong: 200 }], 'tổng số lượng vượt tồn dư'],
    ['hạn sau hạn xuất chót', [{ ...GOOD_PLAN[0], han: '2026-12-20' }], 'hạn phải từ hôm nay đến hạn xuất chót'],
    ['giảm vượt chính sách', [GOOD_PLAN[0], { ...GOOD_PLAN[2], giam_phan_tram: 15 }], 'mức giảm vượt chính sách'],
    ['số lượng âm', [{ ...GOOD_PLAN[0], so_luong: -5 }], 'số lượng phải lớn hơn 0'],
    ['chỉ toàn bước số lượng 0', [{ ...GOOD_PLAN[0], so_luong: 0 }], 'không rỗng'],
  ])('từ chối kế hoạch: %s', (_name, plan, message) => {
    const result = validateLlmPlan(plan, input.ke_hoach!, ctx);
    expect(result.status).toBe('invalid');
    expect(result.errors.join(' ')).toContain(message);
  });

  it('bước có số lượng 0 bị bỏ qua, các bước còn lại vẫn dùng được', () => {
    const plan = [GOOD_PLAN[0], { ...GOOD_PLAN[1], so_luong: 0 }, GOOD_PLAN[2]];
    const result = validateLlmPlan(plan, input.ke_hoach!, ctx);
    expect(result.status).toBe('valid');
    expect(result.steps.map((s) => s.ma_dai_ly)).toEqual(['DL001', null]);
  });

  it('ghi chú bước kế hoạch có số bịa: kế hoạch không đạt nhưng diễn giải vẫn đạt', () => {
    const plan = [{ ...GOOD_PLAN[0], ghi_chu: 'Gọi DL001 nhận thêm 75 thùng.' }];
    const result = validateLlmOutput(respond(plan, 'Lô SP002-B0197 còn 8 ngày, tồn dư 163,54 thùng.'), makeInput());
    expect(result.status).toBe('valid');
    expect(result.plan?.status).toBe('invalid');
    expect(result.plan?.errors.join(' ')).toContain('75');
  });

  it('kế hoạch không đạt thì số lượng trong kế hoạch đó không được dùng làm nguồn cho lời văn', () => {
    const plan = [{ ...GOOD_PLAN[0], ma_dai_ly: 'DL999', so_luong: 77 }];
    const result = validateLlmOutput(respond(plan, 'Giao 77 thùng cho đại lý.'), makeInput());
    expect(result.plan?.status).toBe('invalid');
    expect(result.status).toBe('invalid');
  });
});

describe('Provider giả lập (dùng khi demo / E2E) với kế hoạch', () => {
  it('kế hoạch giả lập luôn qua rào chắn', async () => {
    const { MockProvider } = await import('../llm/mock.provider');
    const input = makeInput();
    const result = await new MockProvider().explain(input, { timeoutMs: 1000 });
    const validation = validateLlmOutput(result.rawText, input);
    expect(validation.errors).toEqual([]);
    expect(validation.plan?.status).toBe('valid');
    expect(validation.plan?.steps[0].hanh_dong).toBe('CONTACT_AGENCY');
  });
});

describe('Hiển thị kế hoạch AI', () => {
  it('thay mã đại lý trong ghi chú bằng "tên (mã)"', async () => {
    const { toProposalPlanFromLlm } = await import('./plan');
    const input = makeInput();
    const facts = buildPlanFacts({
      evaluationDate: '2026-12-14', expiryDate: '2026-12-22', daysRemaining: 8, isExpired: false,
      minDeliveryDays: 7, surplusQty: '163.540', unit: 'thùng',
      agencies: [{ agencyCode: 'DL001', agencyName: 'Đại lý Hòa Khánh', qtyInLookback: '360' }],
      supplier: null, promotionPolicies: [],
    });
    const plan = toProposalPlanFromLlm([GOOD_PLAN[0] as never], input.phuong_an, facts, 'tóm tắt');
    expect(plan.steps[0].note).toBe('Gọi Đại lý Hòa Khánh (DL001) nhận thêm 8 thùng trước 15/12/2026.');
    expect(plan.steps[0].agencyName).toBe('Đại lý Hòa Khánh');
    expect(plan.source).toBe('llm');
  });
});
