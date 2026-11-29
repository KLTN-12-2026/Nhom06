import { Link, useParams } from 'react-router-dom';
import {
  PrintPageState,
  PrintReceiptHeader,
  PrintReceiptShell,
  PrintSignatures,
} from '@/components/common/PrintReceipt';
import { useOrderDetailQuery } from '@/features/orders/hooks';
import { CENTRAL_WAREHOUSE_NAME } from '@/lib/company';
import { formatDate, formatQuantity } from '@/lib/format';
import { useOutboundReceiptDetailQuery } from '../hooks';
import { getOutboundTypeLabel } from '../types';

const HANDWRITING_DOTS = '................................';

function getOutboundReason(
  outboundType: string,
  order: { orderNo: string } | null,
): string {
  if (outboundType === 'ORDER' && order) {
    return `Xuất bán theo đơn ${order.orderNo}`;
  }
  return getOutboundTypeLabel(outboundType);
}

export function OutboundPrintPage() {
  const { id } = useParams<{ id: string }>();
  const receiptQuery = useOutboundReceiptDetailQuery(id);
  const receipt = receiptQuery.data;
  const orderQuery = useOrderDetailQuery(receipt?.order?.id);

  if (receiptQuery.isLoading || (receipt?.order && orderQuery.isLoading)) {
    return <PrintPageState>Đang tải phiếu xuất để in...</PrintPageState>;
  }

  if (receiptQuery.isError || !receipt) {
    return (
      <PrintPageState>
        <div>
          <p>Không thể tải phiếu xuất để in.</p>
          <button type="button" onClick={() => void receiptQuery.refetch()}>
            Thử lại
          </button>{' '}
          <Link to={id ? `/outbound/${id}` : '/outbound'}>Quay lại</Link>
        </div>
      </PrintPageState>
    );
  }

  if (receipt.status !== 'confirmed') {
    return (
      <PrintPageState>
        <div>
          <p>Chỉ in được phiếu xuất đã xác nhận.</p>
          <Link to={`/outbound/${receipt.id}`}>Quay lại chi tiết phiếu</Link>
        </div>
      </PrintPageState>
    );
  }

  const requestedQuantityByOrderItem = new Map(
    (orderQuery.data?.items ?? []).map((item) => [item.id, item.requestedQty]),
  );

  return (
    <PrintReceiptShell backTo={`/outbound/${receipt.id}`}>
      <PrintReceiptHeader
        formNo="02-VT"
        title="PHIẾU XUẤT KHO"
        documentNo={receipt.outboundNo}
        documentDate={receipt.confirmedAt ?? ''}
      />

      <section className="print-receipt-meta">
        <p>
          Họ và tên người nhận hàng: {receipt.order?.agency.name ?? HANDWRITING_DOTS}
        </p>
        <p>Lý do xuất kho: {getOutboundReason(receipt.outboundType, receipt.order)}</p>
        <p>Xuất tại kho: {CENTRAL_WAREHOUSE_NAME}</p>
      </section>

      <table className="print-table" aria-label="Dòng hàng phiếu xuất kho">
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
            <th>Yêu cầu</th>
            <th>Thực xuất</th>
          </tr>
        </thead>
        <tbody>
          {receipt.items.map((item, index) => {
            const requestedQuantity = item.orderItemId
              ? requestedQuantityByOrderItem.get(item.orderItemId)
              : undefined;
            return (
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
                <td className="print-number">
                  {formatQuantity(requestedQuantity ?? item.quantity)}
                </td>
                <td className="print-number">{formatQuantity(item.quantity)}</td>
                <td />
                <td />
              </tr>
            );
          })}
          <tr className="print-table-total">
            <td colSpan={4} className="print-center">
              Cộng
            </td>
            <td />
            <td className="print-number">{formatQuantity(receipt.totalQuantity)}</td>
            <td />
            <td />
          </tr>
        </tbody>
      </table>

      <PrintSignatures
        columns={5}
        signatures={[
          { role: 'Người lập phiếu', name: receipt.creator.fullName },
          { role: 'Người nhận hàng' },
          { role: 'Thủ kho', name: receipt.confirmer?.fullName },
          { role: 'Kế toán trưởng' },
          { role: 'Giám đốc' },
        ]}
      />
    </PrintReceiptShell>
  );
}
