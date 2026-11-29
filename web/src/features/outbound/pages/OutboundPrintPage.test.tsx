import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AgencyOrderDetail } from '@/features/orders/types';
import { type OutboundReceiptDetail } from '../types';
import { OutboundPrintPage } from './OutboundPrintPage';

const RECEIPT: OutboundReceiptDetail = {
  id: 'out-1',
  outboundNo: 'PX2611290001',
  outboundType: 'ORDER',
  status: 'confirmed',
  order: {
    id: 'order-1',
    orderNo: 'DH2611290001',
    agency: { id: 'agency-1', code: 'DL001', name: 'Đại lý Minh An' },
  },
  creator: { id: 'u-staff', fullName: 'Trương Thành Lê' },
  confirmer: { id: 'u-manager', fullName: 'Nguyễn Văn Dương' },
  confirmedAt: '2026-11-29T03:00:00.000Z',
  notes: null,
  lotCount: 1,
  totalQuantity: '25',
  createdAt: '2026-11-29T03:00:00.000Z',
  items: [
    {
      id: 'out-item-1',
      orderItemId: 'order-item-1',
      lotId: 'lot-1',
      lotCode: 'L26112901',
      expiryDate: '2027-05-28',
      product: { id: 'prod-1', code: 'SP001', name: 'Sữa tươi tiệt trùng 1L', unit: 'Thùng' },
      quantity: '25',
    },
  ],
};

const ORDER: AgencyOrderDetail = {
  id: 'order-1',
  orderNo: 'DH2611290001',
  orderDate: '2026-11-29',
  status: 'partial',
  notes: null,
  agency: { id: 'agency-1', code: 'DL001', name: 'Đại lý Minh An' },
  creator: { id: 'u-staff', fullName: 'Trương Thành Lê' },
  canceller: null,
  cancelledAt: null,
  createdAt: '2026-11-29T01:00:00.000Z',
  updatedAt: '2026-11-29T03:00:00.000Z',
  lineCount: 1,
  totalRequestedQty: '30',
  totalFulfilledQty: '25',
  totalRemainingQty: '5',
  evaluationDate: '2026-11-29',
  minDeliveryDays: 30,
  items: [
    {
      id: 'order-item-1',
      productId: 'prod-1',
      product: { id: 'prod-1', code: 'SP001', name: 'Sữa tươi tiệt trùng 1L', unit: 'Thùng' },
      requestedQty: '30',
      fulfilledQty: '25',
      remainingQty: '5',
      availableQty: '100',
      status: 'partial',
    },
  ],
  outboundReceipts: [],
};

describe('OutboundPrintPage', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('kho_ai_access_token', 'test-token');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('hiện mẫu 02-VT và lấy số lượng yêu cầu từ dòng đơn đại lý', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/outbound-receipts/out-1')) {
        return { ok: true, status: 200, json: async () => RECEIPT } as Response;
      }
      if (url.endsWith('/orders/order-1')) {
        return { ok: true, status: 200, json: async () => ORDER } as Response;
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/outbound/out-1/print']}>
          <Routes>
            <Route path="/outbound/:id/print" element={<OutboundPrintPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('PHIẾU XUẤT KHO')).toBeInTheDocument();
    });
    expect(screen.getByText('Số: PX2611290001')).toBeInTheDocument();
    expect(screen.getByText('Họ và tên người nhận hàng: Đại lý Minh An')).toBeInTheDocument();
    expect(screen.getByText('Lý do xuất kho: Xuất bán theo đơn DH2611290001')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Sữa tươi tiệt trùng 1L.*30.*25/ })).toBeInTheDocument();
  });
});
