import { Link, useParams } from 'react-router-dom';
import {
  PrintPageState,
  PrintReceiptHeader,
  PrintReceiptShell,
  PrintSignatures,
} from '@/components/common/PrintReceipt';
import { useAuth } from '@/features/auth/hooks';
import { CENTRAL_WAREHOUSE_NAME } from '@/lib/company';
import { formatCurrency, formatDate, formatQuantity, formatVndInWords } from '@/lib/format';
import { useInboundReceiptQuery } from '../hooks';

const HANDWRITING_DOTS = '................................';

export function InboundPrintPage() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = useAuth();
  const receiptQuery = useInboundReceiptQuery(id);
  const receipt = receiptQuery.data;

  if (receiptQuery.isLoading) {
    return <PrintPageState>Đang tải phiếu nhập để in...</PrintPageState>;
  }

  if (receiptQuery.isError || !receipt) {
    return (
      <PrintPageState>
        <div>
          <p>Không thể tải phiếu nhập để in.</p>
          <button type="button" onClick={() => void receiptQuery.refetch()}>
            Thử lại
          </button>{' '}
          <Link to={id ? `/inbound/${id}` : '/inbound'}>Quay lại</Link>
        </div>
      </PrintPageState>
    );
  }

  if (receipt.status !== 'confirmed') {
    return (
      <PrintPageState>
        <div>
          <p>Chỉ in được phiếu nhập đã xác nhận.</p>
          <Link to={`/inbound/${receipt.id}`}>Quay lại chi tiết phiếu</Link>
        </div>
      </PrintPageState>
    );
  }

  const canPrintMoney =
    hasPermission('reports.read') &&
    (receipt.totalAmount !== undefined ||
      receipt.items.some((item) => item.unitCost !== undefined || item.lineTotal !== undefined));
  // Chỉ in tổng tiền khi mọi dòng đều có đơn giá; thiếu một dòng thì tổng không đúng, để trống cho ghi tay
  const hasFullPricing =
    receipt.items.length > 0 && receipt.items.every((item) => item.unitCost != null);
  const canPrintTotal = canPrintMoney && hasFullPricing && receipt.totalAmount !== undefined;
  const totalAmountInWords = canPrintTotal
    ? formatVndInWords(receipt.totalAmount ?? 0)
    : HANDWRITING_DOTS;

  return (
    <PrintReceiptShell backTo={`/inbound/${receipt.id}`}>
      <PrintReceiptHeader
        formNo="01-VT"
        title="PHIẾU NHẬP KHO"
        documentNo={receipt.receiptNo}
        documentDate={receipt.receiptDate}
      />

      <section className="print-receipt-meta">
        <p>
          Họ và tên người giao: {receipt.delivererName || HANDWRITING_DOTS}
        </p>
        <p>
          Theo hóa đơn số {receipt.supplierInvoiceNo || HANDWRITING_DOTS} của{' '}
          {receipt.supplier.name}
        </p>
        <p>Nhập tại kho: {CENTRAL_WAREHOUSE_NAME}</p>
      </section>

      <table className="print-table" aria-label="Dòng hàng phiếu nhập kho">
        <colgroup>
          <col style={{ width: '12mm' }} />
          <col style={{ width: '48mm' }} />
          <col style={{ width: '18mm' }} />
          <col style={{ width: '16mm' }} />
          <col style={{ width: '20mm' }} />
          <col style={{ width: '20mm' }} />
          <col style={{ width: '22mm' }} />
          <col style={{ width: '24mm' }} />
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2}>STT</th>
            <th rowSpan={2}>Tên, quy cách hàng hóa</th>
            <th rowSpan={2}>Mã số</th>
            <th rowSpan={2}>ĐVT</th>
            <th colSpan={2}>Số lượng</th>
            <th rowSpan={2}>Đơn giá</th>
            <th rowSpan={2}>Thành tiền</th>
          </tr>
          <tr>
            <th>Theo chứng từ</th>
            <th>Thực nhập</th>
          </tr>
        </thead>
        <tbody>
          {receipt.items.map((item, index) => (
            <tr key={item.id}>
              <td className="print-center">{index + 1}</td>
              <td>
                {item.product.name}
                <span className="print-item-detail">
                  Lô {item.lotCode}, HSD {formatDate(item.expiryDate)}
                </span>
              </td>
              <td className="print-center">{item.product.code}</td>
              <td className="print-center">{item.product.unit}</td>
              <td className="print-number">{formatQuantity(item.quantity)}</td>
              <td className="print-number">{formatQuantity(item.quantity)}</td>
              <td className="print-number">
                {canPrintMoney && item.unitCost != null ? formatCurrency(item.unitCost) : ''}
              </td>
              <td className="print-number">
                {canPrintMoney && item.lineTotal != null ? formatCurrency(item.lineTotal) : ''}
              </td>
            </tr>
          ))}
          <tr className="print-table-total">
            <td colSpan={4} className="print-center">
              Cộng
            </td>
            <td className="print-number">{formatQuantity(receipt.totalQuantity)}</td>
            <td className="print-number">{formatQuantity(receipt.totalQuantity)}</td>
            <td />
            <td className="print-number">
              {canPrintTotal ? formatCurrency(receipt.totalAmount ?? 0) : ''}
            </td>
          </tr>
        </tbody>
      </table>

      <section className="print-after-table">
        <p>
          Tổng số tiền (viết bằng chữ): <strong>{totalAmountInWords}</strong>
        </p>
        <p>Số chứng từ gốc kèm theo: {HANDWRITING_DOTS}</p>
      </section>

      <PrintSignatures
        columns={4}
        signatures={[
          { role: 'Người lập phiếu', name: receipt.creator.fullName },
          { role: 'Người giao hàng' },
          { role: 'Thủ kho', name: receipt.confirmer?.fullName },
          { role: 'Kế toán trưởng' },
        ]}
      />
    </PrintReceiptShell>
  );
}
