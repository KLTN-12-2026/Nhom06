import './login-motion.css';

/** Nền tối cho toàn trang đăng nhập: vùng sáng màu trôi chậm, lưới mờ, quầng sáng theo chuột, hạt nhiễu. */
export function LoginBackdrop() {
  return (
    <div aria-hidden="true" data-testid="login-backdrop" className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="lg-blob lg-blob--a" />
      <div className="lg-blob lg-blob--b" />
      <div className="lg-blob lg-blob--c" />
      <div className="lg-grid" />
      <div className="lg-spot" />
      <div className="lg-noise" />
    </div>
  );
}
