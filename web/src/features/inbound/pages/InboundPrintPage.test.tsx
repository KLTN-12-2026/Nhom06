import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/features/auth/AuthContext';
import { type AuthUser } from '@/features/auth/types';
import { type InboundReceiptDetail } from '../types';
import { InboundPrintPage } from './InboundPrintPage';

const MANAGER_USER: AuthUser = {
  id: 'u-manager',
  username: 'quanly',
  fullName: 'Nguyễn Văn Dương',
  role: { code: 'WAREHOUSE_MANAGER', name: 'Quản lý kho' },
  permissions: ['inbound.read', 'reports.read'],
};

const RECEIPT: InboundReceiptDetail = {
  id: 'rec-1',
  receiptNo: 'PN2611290001',
  receiptDate: '2026-11-29',
  status: 'confirmed',
  notes: null,
  supplierInvoiceNo: 'HD-261129-08',
  delivererName: 'Nguyễn Văn Giao',
  supplier: { id: 'sup-1', code: 'NCC001', name: 'Công ty CP Sữa Việt Nam' },
  creator: { id: 'u-staff', fullName: 'Trương Thành Lê' },
  confirmer: { id: 'u-manager', fullName: 'Nguyễn Văn Dương' },
  confirmedAt: '2026-11-29T03:00:00.000Z',
  createdAt: '2026-11-29T02:00:00.000Z',
  updatedAt: '2026-11-29T03:00:00.000Z',
  lineCount: 1,
  totalQuantity: '10',
  totalAmount: '1250000',
  items: [
    {
      id: 'item-1',
      productId: 'prod-1',
      product: { id: 'prod-1', code: 'SP001', name: 'Sữa tươi tiệt trùng 1L', unit: 'Thùng' },
      lotId: 'lot-1',
      lotCode: 'L26112901',
      expiryDate: '2027-05-28',
      manufacturedDate: null,
      quantity: '10',
      unitCost: '125000',
      lineTotal: '1250000',
    },
  ],
};

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/inbound/rec-1/print']}>
          <Routes>
            <Route path="/inbound/:id/print" element={<InboundPrintPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('InboundPrintPage', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('kho_ai_access_token', 'test-token');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('hiện số phiếu, nhà cung cấp và dòng hàng theo mẫu 01-VT', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/me')) {
        return { ok: true, status: 200, json: async () => MANAGER_USER } as Response;
      }
      if (url.endsWith('/inbound-receipts/rec-1')) {
        return { ok: true, status: 200, json: async () => RECEIPT } as Response;
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('PHIẾU NHẬP KHO')).toBeInTheDocument();
    });
    expect(screen.getByText('Số: PN2611290001')).toBeInTheDocument();
    expect(
      screen.getByText('Theo hóa đơn số HD-261129-08 của Công ty CP Sữa Việt Nam'),
    ).toBeInTheDocument();
    expect(screen.getByText('Sữa tươi tiệt trùng 1L')).toBeInTheDocument();
    expect(screen.getByText('Lô L26112901, HSD 28/05/2027')).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByText('Một triệu hai trăm năm mươi nghìn đồng'),
      ).toBeInTheDocument();
    });
  });

  it('để trống các ô tiền khi nhân viên kho không có reports.read', async () => {
    const staffUser: AuthUser = {
      ...MANAGER_USER,
      id: 'u-staff',
      username: 'nhanvien',
      role: { code: 'WAREHOUSE_STAFF', name: 'Nhân viên kho' },
      permissions: ['inbound.read'],
    };
    const receiptWithoutMoney: InboundReceiptDetail = {
      ...RECEIPT,
      totalAmount: undefined,
      items: RECEIPT.items.map((item) => {
        const { unitCost, lineTotal, ...itemWithoutMoney } = item;
        void unitCost;
        void lineTotal;
        return itemWithoutMoney;
      }),
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/me')) {
        return { ok: true, status: 200, json: async () => staffUser } as Response;
      }
      if (url.endsWith('/inbound-receipts/rec-1')) {
        return { ok: true, status: 200, json: async () => receiptWithoutMoney } as Response;
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('PHIẾU NHẬP KHO')).toBeInTheDocument();
    });
    expect(screen.queryByText('125.000')).not.toBeInTheDocument();
    expect(screen.queryByText('1.250.000')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Một triệu hai trăm năm mươi nghìn đồng'),
    ).not.toBeInTheDocument();
  });

  it('để trống tổng tiền và chữ khi có dòng chưa nhập đơn giá, không in "Không đồng"', async () => {
    const receiptMissingCost: InboundReceiptDetail = {
      ...RECEIPT,
      totalAmount: '0',
      items: RECEIPT.items.map((item) => ({ ...item, unitCost: null, lineTotal: null })),
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/me')) {
        return { ok: true, status: 200, json: async () => MANAGER_USER } as Response;
      }
      if (url.endsWith('/inbound-receipts/rec-1')) {
        return { ok: true, status: 200, json: async () => receiptMissingCost } as Response;
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('PHIẾU NHẬP KHO')).toBeInTheDocument();
    });
    expect(screen.queryByText('Không đồng')).not.toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });
});
