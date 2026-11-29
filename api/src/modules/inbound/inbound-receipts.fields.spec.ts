import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateInboundReceiptDto } from './dto/inbound-receipt.dto';
import { InboundReceiptsService } from './inbound-receipts.service';

interface ReceiptCreateArgs {
  data: {
    supplierInvoiceNo?: string | null;
    delivererName?: string | null;
  };
}

const BASE_DTO: CreateInboundReceiptDto = {
  supplierId: '11111111-1111-4111-8111-111111111111',
  receiptDate: '2026-11-29',
  items: [
    {
      productId: '22222222-2222-4222-8222-222222222222',
      lotCode: 'LOT-T035',
      expiryDate: '2027-11-29',
      quantity: '10',
    },
  ],
};

function makeReceiptRecord(supplierInvoiceNo: string | null, delivererName: string | null) {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    receiptNo: 'PN2611290001',
    receiptDate: new Date('2026-11-29T00:00:00.000Z'),
    status: 'draft',
    notes: null,
    supplierInvoiceNo,
    delivererName,
    confirmedAt: null,
    createdAt: new Date('2026-11-29T01:00:00.000Z'),
    updatedAt: new Date('2026-11-29T01:00:00.000Z'),
    supplier: {
      id: BASE_DTO.supplierId,
      code: 'NCC001',
      name: 'Nhà cung cấp mẫu',
    },
    creator: { id: '44444444-4444-4444-8444-444444444444', fullName: 'Người lập phiếu' },
    confirmer: null,
    items: [
      {
        id: '55555555-5555-4555-8555-555555555555',
        productId: BASE_DTO.items[0].productId,
        lotId: null,
        lotCode: 'LOT-T035',
        expiryDate: new Date('2027-11-29T00:00:00.000Z'),
        manufacturedDate: null,
        quantity: new Prisma.Decimal(10),
        unitCost: null,
        product: {
          id: BASE_DTO.items[0].productId,
          code: 'SP001',
          name: 'Sản phẩm mẫu',
          unit: 'Thùng',
        },
      },
    ],
  };
}

describe('InboundReceiptsService — thông tin giao nhận T-035', () => {
  const createMock = jest.fn();
  const findUniqueMock = jest.fn();
  const tx = {
    inboundReceipt: { create: createMock },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    supplier: {
      findUnique: jest.fn().mockResolvedValue({ id: BASE_DTO.supplierId, status: 'active' }),
    },
    product: {
      findMany: jest.fn().mockResolvedValue([
        { id: BASE_DTO.items[0].productId, status: 'active' },
      ]),
    },
    lot: { findMany: jest.fn().mockResolvedValue([]) },
    inboundReceipt: { findUnique: findUniqueMock },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
  } as unknown as PrismaService;

  const service = new InboundReceiptsService(prisma);

  beforeEach(() => {
    createMock.mockReset();
    findUniqueMock.mockReset();
  });

  it('lưu đúng số hóa đơn nhà cung cấp và người giao hàng khi tạo phiếu', async () => {
    createMock.mockImplementation(async (args: ReceiptCreateArgs) =>
      makeReceiptRecord(args.data.supplierInvoiceNo ?? null, args.data.delivererName ?? null),
    );

    const result = await service.create(
      {
        ...BASE_DTO,
        supplierInvoiceNo: '  HD-2026-035  ',
        delivererName: '  Nguyễn Văn Giao  ',
      },
      '44444444-4444-4444-8444-444444444444',
    );

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          supplierInvoiceNo: 'HD-2026-035',
          delivererName: 'Nguyễn Văn Giao',
        }),
      }),
    );
    expect(result.supplierInvoiceNo).toBe('HD-2026-035');
    expect(result.delivererName).toBe('Nguyễn Văn Giao');
  });

  it('lưu null khi số hóa đơn và người giao hàng chỉ có khoảng trắng', async () => {
    createMock.mockImplementation(async (args: ReceiptCreateArgs) =>
      makeReceiptRecord(args.data.supplierInvoiceNo ?? null, args.data.delivererName ?? null),
    );

    const result = await service.create(
      { ...BASE_DTO, supplierInvoiceNo: '   ', delivererName: '' },
      '44444444-4444-4444-8444-444444444444',
    );

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ supplierInvoiceNo: null, delivererName: null }),
      }),
    );
    expect(result.supplierInvoiceNo).toBeNull();
    expect(result.delivererName).toBeNull();
  });

  it('trả số hóa đơn và người giao hàng trong chi tiết phiếu', async () => {
    findUniqueMock.mockResolvedValue(makeReceiptRecord('HD-DETAIL-01', 'Trần Thị Giao'));

    const result = await service.findOne('33333333-3333-4333-8333-333333333333');

    expect(result.supplierInvoiceNo).toBe('HD-DETAIL-01');
    expect(result.delivererName).toBe('Trần Thị Giao');
  });
});
