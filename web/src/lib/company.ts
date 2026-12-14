// Tên đơn vị và tên kho đọc từ biến môi trường VITE_COMPANY_NAME, VITE_WAREHOUSE_NAME (khai báo trong .env),
// dùng chung cho sidebar, trang đăng nhập và bản in phiếu. Để trống thì dùng tên mẫu của bản demo.
const DEFAULT_COMPANY_NAME = 'Công ty TNHH Phân phối Thực phẩm KHO-AI';
const DEFAULT_WAREHOUSE_NAME = 'Kho trung tâm Đà Nẵng';

export function readDisplaySetting(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

export const COMPANY_INFO = {
  name: readDisplaySetting(import.meta.env.VITE_COMPANY_NAME, DEFAULT_COMPANY_NAME),
} as const;

export const CENTRAL_WAREHOUSE_NAME = readDisplaySetting(
  import.meta.env.VITE_WAREHOUSE_NAME,
  DEFAULT_WAREHOUSE_NAME,
);

// Hiện gợi ý tài khoản dùng thử dưới form đăng nhập (chỉ bật khi trình diễn): VITE_SHOW_DEMO_ACCOUNTS=true
export const SHOW_DEMO_ACCOUNTS = import.meta.env.VITE_SHOW_DEMO_ACCOUNTS?.trim() === 'true';
