/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** Tên đơn vị hiển thị trên bản in phiếu */
  readonly VITE_COMPANY_NAME?: string;
  /** Tên kho hiển thị trên sidebar, trang đăng nhập và bản in phiếu */
  readonly VITE_WAREHOUSE_NAME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
