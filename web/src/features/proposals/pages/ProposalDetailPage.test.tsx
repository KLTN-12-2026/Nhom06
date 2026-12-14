import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/common/ToastProvider';
import { AuthContext, type AuthContextValue } from '@/features/auth/auth-context';
import { type AuthUser } from '@/features/auth/types';
import { type ProposalDetailResponse } from '../types';
import { ProposalDetailPage } from './ProposalDetailPage';

function makeDetail(overrides: Partial<ProposalDetailResponse> = {}): ProposalDetailResponse {
  return {
    id: 'prop-1',
    status: 'pending',
    actionType: 'CONTACT_AGENCY',
    actionLabel: 'Liên hệ đại lý đẩy hàng',
    allowedActions: ['CONTACT_AGENCY', 'CONSIDER_PROMOTION', 'RETURN_TO_SUPPLIER'],
    proposedQty: '251.000',
    ruleCode: 'RULE_HIGH_RISK_CONTACT_AGENCY',
    ruleSummaryText:
      'Tồn 392, nhu cầu dự báo phân bổ được 141 trước hạn 30/11/2026 (còn 8 ngày). Tồn dư ước tính 251, mức rủi ro nguy cấp.',
    sourceRunId: 'run-1',
    createdAt: '2026-11-22T00:00:00.000Z',
    analyzedAt: '2026-11-22T00:00:00.000Z',
    product: {
      id: 'prod-2',
      code: 'SP002',
      name: 'Sữa chua uống TH true YOGURT 180ml',
      unit: 'Lốc',
    },
    lot: {
      id: 'lot-1',
      lotCode: 'L26101802',
      status: 'active',
      expiryDate: '2026-11-30',
      daysRemaining: 8,
      currentOnHandQty: '392.000',
    },
    risk: {
      assessmentId: 'risk-1',
      evaluationDate: '2026-11-22',
      expiryDate: '2026-11-30',
      daysRemaining: 8,
      isExpired: false,
      onHandSnapshot: '392.000',
      allocatedDemand: '141.000',
      estimatedConsumption: '141.000',
      estimatedSurplus: '251.000',
      riskLevel: 'high',
    },
    llmInput: {
      ma_lo: 'L26101802',
      san_pham: 'SP002',
      han_su_dung: '2026-11-30',
      so_ngay_con_lai: 8,
      ton_luc_phan_tich: 392,
      nhu_cau_phan_bo_duoc: 141,
      tieu_thu_uoc_tinh: 141,
      ton_du_uoc_tinh: 251,
      muc_rui_ro: 'high',
      phuong_an: 'CONTACT_AGENCY',
      luong_de_xuat: 251,
      allowed_actions: ['CONTACT_AGENCY', 'CONSIDER_PROMOTION', 'RETURN_TO_SUPPLIER'],
    },
    explanation: {
      id: 'exp-1',
      status: 'valid',
      text: 'Lô L26101802 của sản phẩm SP002 còn 8 ngày trước hạn 30/11/2026 và đang tồn 392 đơn vị. Tồn dư ước tính 251 đơn vị ở mức nguy cấp.',
      modelName: 'kho-ai-mock-v1 [Mô phỏng]',
      provider: 'mock',
      promptVersion: 'v1',
      errorMessage: null,
      createdAt: '2026-11-22T00:01:00.000Z',
    },
    displayMode: 'llm',
    fallbackReason: null,
    llmDemoToggleEnabled: true,
    decision: null,
    execution: null,
    plan: null,
    ...overrides,
  };
}

function renderDetailPage(
  permissions = ['proposals.read', 'proposals.approve', 'analysis.run', 'executions.read'],
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const user: AuthUser = {
    id: 'u-1',
    username: 'quanly',
    fullName: 'Nguyễn Văn Dương',
    role: { code: 'WAREHOUSE_MANAGER', name: 'Quản lý kho' },
    permissions,
  };
  const authValue: AuthContextValue = {
    user,
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
    hasPermission: (code?: string) => !code || permissions.includes(code),
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthContext.Provider value={authValue}>
          <MemoryRouter initialEntries={['/proposals/prop-1']}>
            <Routes>
              <Route path="/proposals/:id" element={<ProposalDetailPage />} />
              <Route path="/inventory" element={<div>Tồn kho</div>} />
              <Route path="/executions" element={<div>Trang theo dõi thực hiện</div>} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('ProposalDetailPage — Diễn giải LLM & Khối Quyết định (T-014 + T-015 AC9, mockup 22–26)', () => {
  beforeEach(() => {
    localStorage.setItem('kho_ai_access_token', 'test-token');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('trạng thái valid (mockup 22 & 23): hiện diễn giải LLM, mở JSON số liệu thô, bấm mô phỏng lỗi chuyển sang fallback', async () => {
    let currentDetail = makeDetail();
    const postPayloads: unknown[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/proposals/prop-1/explain') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body ?? '{}')) as { simulateFailure?: boolean };
        postPayloads.push(body);
        if (body.simulateFailure) {
          currentDetail = makeDetail({
            displayMode: 'fallback',
            fallbackReason: 'failed',
            explanation: {
              id: 'exp-2',
              status: 'failed',
              text: null,
              modelName: 'simulated-failure',
              provider: 'mock',
              promptVersion: 'v1',
              errorMessage: 'Mô phỏng dịch vụ diễn giải không phản hồi',
              createdAt: '2026-11-22T00:05:00.000Z',
            },
          });
        } else {
          currentDetail = makeDetail();
        }
        return {
          ok: true,
          status: 201,
          json: async () => ({
            explanation: currentDetail.explanation,
            displayMode: currentDetail.displayMode,
            fallbackReason: currentDetail.fallbackReason,
            ruleSummaryText: currentDetail.ruleSummaryText,
          }),
        } as Response;
      }

      return {
        ok: true,
        status: 200,
        json: async () => currentDetail,
      } as Response;
    });

    const user = userEvent.setup();
    renderDetailPage();

    await waitFor(() => {
      expect(screen.getByText('Lô L26101802')).toBeInTheDocument();
    });

    expect(screen.getByText('SP002 - Sữa chua uống TH true YOGURT 180ml')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Diễn giải do mô hình ngôn ngữ viết từ số liệu bên dưới\./,
      ),
    ).toBeInTheDocument();

    // Nút duyệt / từ chối đã bật cho quản lý kho
    expect(screen.getByRole('button', { name: 'Phê duyệt' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Từ chối' })).toBeEnabled();

    await user.click(screen.getByText('Số liệu dùng để diễn giải'));
    expect(screen.getByText('Phương án được phép')).toBeInTheDocument();
    expect(screen.getByText('Cân nhắc khuyến mãi', { selector: 'li' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xem dạng JSON' }));
    expect(screen.getByText(/"ton_du_uoc_tinh": 251/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ẩn dạng JSON' }));
    expect(screen.queryByText(/"ton_du_uoc_tinh": 251/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mô phỏng lỗi dịch vụ' }));
    await waitFor(() => {
      expect(
        screen.getByText(
          /Không thể tải phần diễn giải\. Đang hiển thị tóm tắt nghiệp vụ dự phòng\./,
        ),
      ).toBeInTheDocument();
    });
    expect(postPayloads).toEqual([{ simulateFailure: true }]);

    await user.click(screen.getByRole('button', { name: 'Khôi phục' }));
    await waitFor(() => {
      expect(
        screen.getByText(/Diễn giải do mô hình ngôn ngữ viết từ số liệu bên dưới/),
      ).toBeInTheDocument();
    });
  });

  it('trạng thái invalid: hiển thị hộp cam kiểm tra số liệu không đạt + ruleSummaryText', async () => {
    const invalidDetail = makeDetail({
      displayMode: 'fallback',
      fallbackReason: 'invalid',
      explanation: {
        id: 'exp-invalid',
        status: 'invalid',
        text: null,
        modelName: 'gpt-4o-mini',
        provider: 'openai_compatible',
        promptVersion: 'v1',
        errorMessage: 'Có số liệu không có trong dữ liệu nguồn: 999',
        createdAt: '2026-11-22T00:02:00.000Z',
      },
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => invalidDetail,
    } as Response);

    renderDetailPage();

    await waitFor(() => {
      expect(
        screen.getByText(
          /Diễn giải không khớp số liệu\. Đang hiển thị tóm tắt nghiệp vụ dự phòng\./,
        ),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(invalidDetail.ruleSummaryText)).toBeInTheDocument();
  });

  it('ẩn nút Phê duyệt / Từ chối khi người dùng thiếu quyền proposals.approve (nhân viên kho / admin)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => makeDetail(),
    } as Response);

    renderDetailPage(['proposals.read']);

    await waitFor(() => {
      expect(screen.getByText('Lô L26101802')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: 'Phê duyệt' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Từ chối' })).not.toBeInTheDocument();
    expect(
      screen.getByText(/Đề xuất đang chờ quản lý kho xem xét và phê duyệt/i),
    ).toBeInTheDocument();
    expect(screen.queryByText('Số liệu dùng để diễn giải')).not.toBeInTheDocument();
  });

  it('D-030: hiện thẻ kế hoạch thực hiện gợi ý với từng bước (đại lý, số lượng, hạn, mức giảm) và số liệu dùng để lập', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () =>
        makeDetail({
          plan: {
            source: 'rule',
            actionType: 'CONTACT_AGENCY',
            summary: 'Liên hệ đại lý đẩy hàng cho 163,54 thùng tồn dư, trước 15/12/2026.',
            steps: [
              {
                order: 1,
                action: 'CONTACT_AGENCY',
                actionLabel: 'Liên hệ đại lý đẩy hàng',
                agencyCode: 'DL001',
                agencyName: 'Đại lý Hòa Khánh',
                qty: '8.000',
                deadline: '2026-12-15',
                discountPct: null,
                note: 'Đại lý đã nhận 360 thùng sản phẩm này trong 90 ngày qua.',
              },
              {
                order: 2,
                action: 'CONSIDER_PROMOTION',
                actionLabel: 'Cân nhắc khuyến mãi',
                agencyCode: null,
                agencyName: null,
                qty: '155.540',
                deadline: '2026-12-15',
                discountPct: 10,
                note: 'Giảm tối đa 10% theo chính sách cho lô còn 8–14 ngày.',
              },
            ],
            facts: {
              evaluationDate: '2026-12-14',
              expiryDate: '2026-12-22',
              daysRemaining: 8,
              minDeliveryDays: 7,
              shipByDate: '2026-12-15',
              daysToShip: 2,
              surplusQty: '163.540',
              unit: 'thùng',
              lookbackDays: 90,
              agencyCandidates: [
                {
                  agencyCode: 'DL001',
                  agencyName: 'Đại lý Hòa Khánh',
                  qtyInLookback: '360.000',
                  avgDailyQty: '4.000',
                  absorbableQty: '8.000',
                },
              ],
              supplier: { code: 'NCC01', name: 'Công ty Sữa Miền Trung' },
              promotion: { minDays: 8, maxDays: 14, maxDiscountPct: 10 },
            },
          },
        }),
    } as Response);

    renderDetailPage();

    const card = await screen.findByTestId('proposal-plan-card');
    expect(card).toHaveTextContent('Kế hoạch thực hiện gợi ý');
    expect(card).toHaveTextContent('Liên hệ đại lý đẩy hàng: Đại lý Hòa Khánh');
    expect(card).toHaveTextContent('8 thùng · trước 15/12/2026');
    expect(card).toHaveTextContent('giảm tối đa 10%');
    expect(card).toHaveTextContent('Do hệ thống lập từ số liệu theo quy tắc.');
    expect(card).toHaveTextContent('Hạn xuất chót cho đại lý');
    expect(card).toHaveTextContent('NCC01 · Công ty Sữa Miền Trung');
  });

  it('T-023 AC4: chỉ Quản lý kho (proposals.approve) và Admin (users.manage) thấy khối số liệu dùng để diễn giải', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => makeDetail(),
    } as Response);

    // Admin: có users.manage, không có proposals.approve → vẫn thấy khối dữ liệu AI
    const { unmount } = renderDetailPage(['proposals.read', 'users.manage']);
    await waitFor(() => {
      expect(screen.getByText('Lô L26101802')).toBeInTheDocument();
    });
    expect(screen.getByText('Số liệu dùng để diễn giải')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Phê duyệt' })).not.toBeInTheDocument();
    unmount();

    // Quản lý kho: có proposals.approve, không có users.manage → thấy khối dữ liệu AI
    const managerRender = renderDetailPage(['proposals.read', 'proposals.approve']);
    await waitFor(() => {
      expect(screen.getByText('Lô L26101802')).toBeInTheDocument();
    });
    expect(screen.getByText('Số liệu dùng để diễn giải')).toBeInTheDocument();
    managerRender.unmount();

    // Nhân viên kho: không có proposals.approve và không có users.manage → ẩn hoàn toàn
    renderDetailPage(['proposals.read', 'executions.read', 'executions.update']);
    await waitFor(() => {
      expect(screen.getByText('Lô L26101802')).toBeInTheDocument();
    });
    expect(screen.queryByText('Số liệu dùng để diễn giải')).not.toBeInTheDocument();
  });

  it('bắt buộc nhập lý do khi từ chối; phê duyệt mở hộp thoại mockup 25 → chuyển trạng thái đã phê duyệt (mockup 26) + toast', async () => {
    let currentDetail = makeDetail();
    const approveCalls: unknown[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/proposals/prop-1/approve') && init?.method === 'POST') {
        approveCalls.push(JSON.parse(String(init.body ?? '{}')));
        currentDetail = makeDetail({
          status: 'approved',
          decision: {
            id: 'dec-1',
            decision: 'approved',
            reason: 'Ưu tiên gọi đại lý trong tuần',
            decidedAt: '2026-11-22T03:00:00.000Z',
            decider: { id: 'u-1', fullName: 'Nguyễn Văn Dương' },
          },
          execution: {
            id: 'exec-1',
            status: 'planned',
            plannedQty: '251.000',
            actualQty: null,
            linkedOutboundId: null,
          },
        });
        return {
          ok: true,
          status: 201,
          json: async () => currentDetail,
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => currentDetail,
      } as Response;
    });

    const user = userEvent.setup();
    renderDetailPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Từ chối' })).toBeInTheDocument();
    });

    // Bấm Từ chối khi ô ý kiến trống → báo lỗi, không mở dialog xác nhận
    await user.click(screen.getByRole('button', { name: 'Từ chối' }));
    expect(screen.getByText(/Vui lòng nhập lý do từ chối/i)).toBeInTheDocument();
    expect(screen.queryByText('Từ chối đề xuất này?')).not.toBeInTheDocument();

    // Nhập ghi chú và bấm Phê duyệt → mở hộp thoại mockup 25
    await user.type(
      screen.getByLabelText(/Ý kiến \(bắt buộc khi từ chối\)/i),
      'Ưu tiên gọi đại lý trong tuần',
    );
    await user.click(screen.getByRole('button', { name: 'Phê duyệt' }));

    expect(screen.getByText('Phê duyệt đề xuất này?')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Phương án: Liên hệ đại lý đẩy hàng\. Quyết định và kế hoạch được ghi lại nhưng không tạo phiếu xuất hoặc trừ tồn kho\./,
      ),
    ).toBeInTheDocument();

    // Xác nhận trong hộp thoại
    const confirmButtons = screen.getAllByRole('button', { name: 'Phê duyệt' });
    await user.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText('Đã ghi nhận quyết định: phê duyệt.')).toBeInTheDocument();
    });

    expect(approveCalls).toEqual([{ note: 'Ưu tiên gọi đại lý trong tuần' }]);
    expect(screen.getByText('Nguyễn Văn Dương')).toBeInTheDocument();
    const executionsLink = screen.getByRole('link', { name: 'Theo dõi thực hiện' });
    expect(executionsLink).toHaveAttribute('href', '/executions');
    // Mockup 26: nút phụ viền & chữ màu --info (variant="secondary")
    expect(executionsLink.className).toContain('text-info');
    expect(screen.queryByRole('button', { name: 'Từ chối' })).not.toBeInTheDocument();
  });

  it('D-030: chọn phương án khác → thẻ kế hoạch xem trước đổi theo, phê duyệt gửi kèm phương án đã chọn', async () => {
    let currentDetail = makeDetail();
    const approveCalls: unknown[] = [];
    const previewUrls: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/proposals/prop-1/plan-preview')) {
        previewUrls.push(url);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            source: 'rule',
            actionType: 'RETURN_TO_SUPPLIER',
            summary: 'Trả nhà cung cấp cho 251 thùng tồn dư, trước 25/11/2026.',
            steps: [
              {
                order: 1,
                action: 'RETURN_TO_SUPPLIER',
                actionLabel: 'Trả nhà cung cấp',
                agencyCode: null,
                agencyName: null,
                qty: '251.000',
                deadline: '2026-11-25',
                discountPct: null,
                note: 'Liên hệ NCC01 Công ty Sữa Miền Trung thỏa thuận trả hàng.',
              },
            ],
            facts: {
              evaluationDate: '2026-11-22', expiryDate: '2026-12-02', daysRemaining: 10, minDeliveryDays: 7,
              shipByDate: '2026-11-25', daysToShip: 4, surplusQty: '251.000', unit: 'thùng', lookbackDays: 90,
              agencyCandidates: [], supplier: { code: 'NCC01', name: 'Công ty Sữa Miền Trung' }, promotion: null,
            },
          }),
        } as Response;
      }
      if (url.endsWith('/proposals/prop-1/approve') && init?.method === 'POST') {
        approveCalls.push(JSON.parse(String(init.body ?? '{}')));
        currentDetail = makeDetail({ status: 'approved', actionType: 'RETURN_TO_SUPPLIER', actionLabel: 'Trả nhà cung cấp' });
        return { ok: true, status: 201, json: async () => currentDetail } as Response;
      }
      return { ok: true, status: 200, json: async () => currentDetail } as Response;
    });

    const user = userEvent.setup();
    renderDetailPage();

    const select = await screen.findByLabelText('Phương án sẽ thực hiện');
    await user.selectOptions(select, 'RETURN_TO_SUPPLIER');

    const card = await screen.findByTestId('proposal-plan-card');
    await waitFor(() => {
      expect(card).toHaveTextContent('Kế hoạch cho phương án đã chọn (xem trước)');
    });
    expect(screen.getByTestId('proposal-plan-card')).toHaveTextContent('Liên hệ NCC01');
    expect(previewUrls[0]).toContain('actionType=RETURN_TO_SUPPLIER');

    await user.click(screen.getByRole('button', { name: 'Phê duyệt' }));
    expect(screen.getByText(/Phương án: Trả nhà cung cấp\./)).toBeInTheDocument();
    const confirmButtons = screen.getAllByRole('button', { name: 'Phê duyệt' });
    await user.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(approveCalls).toEqual([{ note: null, actionType: 'RETURN_TO_SUPPLIER' }]);
    });
  });

  it('T-019 AC2 + AC3: nút "Xem trong tồn kho" trỏ /inventory?lotId= (thêm includeEmpty=true khi tồn = 0) và lưới xếp dọc ở 390px', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => makeDetail(),
    } as Response);

    const { container, unmount } = renderDetailPage();

    await waitFor(() => {
      expect(screen.getByText('Lô L26101802')).toBeInTheDocument();
    });

    expect(screen.getByRole('link', { name: 'Xem trong tồn kho' })).toHaveAttribute(
      'href',
      '/inventory?lotId=lot-1',
    );
    // Kiểm cấu trúc responsive 1 cột (<1024px) → 12 cột (lg) + min-w-0 chống tràn ở 390px
    const layoutGrid = container.querySelector('.grid.grid-cols-1.lg\\:grid-cols-12');
    expect(layoutGrid).not.toBeNull();
    expect(container.querySelector('.min-w-0.lg\\:col-span-8')).not.toBeNull();
    expect(container.querySelector('.min-w-0.lg\\:col-span-4')).not.toBeNull();

    unmount();

    // Khi lô đã xuất hủy về tồn 0 → thêm includeEmpty=true để trang tồn kho vẫn hiển thị lô đó
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () =>
        makeDetail({
          lot: {
            id: 'lot-empty',
            lotCode: 'L26091802',
            status: 'active',
            expiryDate: '2026-11-01',
            daysRemaining: -22,
            currentOnHandQty: '0.000',
          },
        }),
    } as Response);

    renderDetailPage();
    await waitFor(() => {
      expect(screen.getByText('Lô L26091802')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Xem trong tồn kho' })).toHaveAttribute(
      'href',
      '/inventory?lotId=lot-empty&includeEmpty=true',
    );
  });

  it('khi API trả 409 (đề xuất đã có quyết định trước đó) → hiển thị thông báo lỗi và tải lại dữ liệu', async () => {
    let getCount = 0;
    const latestApproved = makeDetail({
      status: 'approved',
      decision: {
        id: 'dec-2',
        decision: 'approved',
        reason: null,
        decidedAt: '2026-11-22T04:00:00.000Z',
        decider: { id: 'u-1', fullName: 'Nguyễn Văn Dương' },
      },
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/proposals/prop-1/approve') && init?.method === 'POST') {
        return {
          ok: false,
          status: 409,
          json: async () => ({ statusCode: 409, message: 'Đề xuất đã có quyết định' }),
        } as Response;
      }
      getCount += 1;
      return {
        ok: true,
        status: 200,
        json: async () => (getCount === 1 ? makeDetail() : latestApproved),
      } as Response;
    });

    const user = userEvent.setup();
    renderDetailPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Phê duyệt' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Phê duyệt' }));
    const confirmButtons = screen.getAllByRole('button', { name: 'Phê duyệt' });
    await user.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText('Đề xuất đã có quyết định')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Theo dõi thực hiện' })).toBeInTheDocument();
    });
    expect(getCount).toBeGreaterThanOrEqual(2);
  });
});
