import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CENTRAL_WAREHOUSE_NAME, COMPANY_INFO } from '@/lib/company';
import '@/styles/print-receipt.css';

interface PrintReceiptShellProps {
  backTo: string;
  children: ReactNode;
}

export function PrintReceiptShell({ backTo, children }: PrintReceiptShellProps) {
  return (
    <main className="print-page">
      <div className="print-toolbar" aria-label="Công cụ in phiếu">
        <button type="button" onClick={() => window.print()}>
          In phiếu
        </button>
        <Link to={backTo}>Quay lại</Link>
      </div>
      <article className="print-paper">{children}</article>
    </main>
  );
}

interface PrintReceiptHeaderProps {
  formNo: '01-VT' | '02-VT';
  title: string;
  documentNo: string;
  documentDate: string;
}

function toVietnameseLongDate(isoDate: string): string {
  let businessDate = isoDate;
  if (isoDate.includes('T')) {
    const parsed = new Date(isoDate);
    if (!Number.isNaN(parsed.getTime())) {
      businessDate = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(parsed);
    }
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(businessDate);
  if (!match) {
    return 'Ngày ..... tháng ..... năm .....';
  }
  return `Ngày ${match[3]} tháng ${match[2]} năm ${match[1]}`;
}

export function PrintReceiptHeader({
  formNo,
  title,
  documentNo,
  documentDate,
}: PrintReceiptHeaderProps) {
  return (
    <>
      <header className="print-document-header">
        <div>
          <p>
            <strong>Đơn vị:</strong> {COMPANY_INFO.name}
          </p>
          <p>
            <strong>Bộ phận:</strong> {CENTRAL_WAREHOUSE_NAME}
          </p>
        </div>
        <div className="print-form-info">
          <p>
            <strong>Mẫu số {formNo}</strong>
          </p>
          <p>Nợ: ................................</p>
          <p>Có: ................................</p>
        </div>
      </header>
      <section className="print-title-block">
        <h1>{title}</h1>
        <p>{toVietnameseLongDate(documentDate)}</p>
        <p>
          <strong>Số: {documentNo}</strong>
        </p>
      </section>
    </>
  );
}

export interface PrintSignature {
  role: string;
  name?: string | null;
}

interface PrintSignaturesProps {
  signatures: PrintSignature[];
  columns: 4 | 5;
}

export function PrintSignatures({ signatures, columns }: PrintSignaturesProps) {
  return (
    <section className="print-signature-section">
      <p className="print-sign-date">Ngày ..... tháng ..... năm .....</p>
      <div className={`print-signatures print-signatures-${columns}`}>
        {signatures.map((signature) => (
          <div key={signature.role} className="print-signature">
            <strong>{signature.role}</strong>
            <em>(Ký, họ tên)</em>
            <span>{signature.name ?? ''}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function PrintPageState({ children }: { children: ReactNode }) {
  return <main className="print-page-state">{children}</main>;
}
