import { zodResolver } from '@hookform/resolvers/zod';
import {
  CalendarClock,
  ClipboardCheck,
  Eye,
  EyeOff,
  Layers,
  LockKeyhole,
  UserRound,
  Warehouse,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api';
import { clearSessionExpiredFlag, isSessionExpiredFlagged } from '@/lib/auth';
import { CENTRAL_WAREHOUSE_NAME, COMPANY_INFO, SHOW_DEMO_ACCOUNTS } from '@/lib/company';
import { useAuth } from '../hooks';

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Vui lòng nhập tên đăng nhập'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const FEATURES = [
  { icon: Layers, text: 'Tồn kho theo lô và hạn sử dụng' },
  { icon: CalendarClock, text: 'Xuất kho theo FEFO, cảnh báo hàng cận hạn' },
  { icon: ClipboardCheck, text: 'Đề xuất xử lý hàng cận hạn, quản lý kho phê duyệt' },
] as const;

const CURRENT_YEAR = new Date().getFullYear();

function BrandMark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const box = size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const icon = size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';
  return (
    <span className={`grid ${box} shrink-0 place-items-center rounded-lg bg-white/10 ring-1 ring-white/15`}>
      <Warehouse className={icon} aria-hidden="true" />
    </span>
  );
}

export function LoginPage() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [apiError, setApiError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  // Đọc cờ một lần khi vào trang, xóa cờ ở effect để tải lại trang không hiện lại thông báo
  const [sessionExpired, setSessionExpired] = useState(isSessionExpiredFlagged);

  useEffect(() => {
    clearSessionExpiredFlag();
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  });

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setApiError(null);
    setSessionExpired(false);
    try {
      await login(values);
      const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      navigate(fromPath && fromPath !== '/login' ? fromPath : '/', {
        replace: true,
      });
    } catch (error) {
      if (error instanceof ApiError) {
        setApiError(error.message);
      } else {
        setApiError('Không thể kết nối tới máy chủ. Vui lòng thử lại sau.');
      }
    }
  };

  return (
    <div className="grid min-h-screen bg-[var(--bg)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Cột nhận diện (màn rộng): tên đơn vị, tên hệ thống, kho, các chức năng chính */}
      <aside className="relative hidden overflow-hidden bg-[var(--brand)] text-[var(--brand-fg)] lg:flex lg:flex-col">
        {/* Lưới mảnh làm nền, không dùng gradient theo DESIGN.md */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div className="relative flex items-center gap-3 px-12 pt-10">
          <BrandMark />
          <span className="text-sm font-medium text-white/80">{COMPANY_INFO.name}</span>
        </div>

        <div className="relative flex flex-1 flex-col justify-center px-12">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-white/60">
            {CENTRAL_WAREHOUSE_NAME}
          </p>
          <h2 className="mt-3 text-[34px] font-semibold leading-tight">Hệ thống quản lý kho</h2>
          <div className="mt-5 h-[3px] w-14 rounded-full bg-[var(--primary)]" />
          <ul className="mt-8 space-y-4">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-[15px] text-white/85">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-white/10">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative px-12 pb-8 text-xs text-white/50">
          © {CURRENT_YEAR} {COMPANY_INFO.name}
        </p>
      </aside>

      <div className="flex min-h-screen flex-col">
        {/* Thanh nhận diện (màn hẹp) thay cho cột trái */}
        <header className="bg-[var(--brand)] text-[var(--brand-fg)] lg:hidden">
          <div className="flex items-center gap-3 px-5 py-4">
            <BrandMark />
            <div className="min-w-0 leading-tight">
              <div className="text-sm font-semibold">Hệ thống quản lý kho</div>
              <div className="truncate text-xs text-white/60">
                {COMPANY_INFO.name} · {CENTRAL_WAREHOUSE_NAME}
              </div>
            </div>
          </div>
        </header>

        <main className="flex flex-1 items-start justify-center px-5 py-10 sm:items-center sm:px-8">
          <div className="w-full max-w-[400px]">
            <h1 className="text-2xl font-semibold text-[var(--text)]">Đăng nhập</h1>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              Dùng tài khoản do quản trị viên cấp để vào hệ thống.
            </p>

            {sessionExpired && (
              <div
                role="status"
                className="mt-5 rounded-md border border-[var(--note-border)] bg-[var(--note-bg)] px-3.5 py-2.5 text-sm text-[var(--text)]"
              >
                Phiên đăng nhập đã hết hạn hoặc đã bị thu hồi. Vui lòng đăng nhập lại.
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="username">Tên đăng nhập</Label>
                <div className="relative">
                  <UserRound
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <Input
                    id="username"
                    autoComplete="username"
                    autoFocus
                    placeholder="Nhập tên đăng nhập"
                    aria-invalid={Boolean(errors.username)}
                    className="h-11 pl-9"
                    {...register('username')}
                  />
                </div>
                {errors.username && (
                  <p role="alert" className="text-xs text-[var(--risk-critical-fg)]">
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Mật khẩu</Label>
                <div className="relative">
                  <LockKeyhole
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Nhập mật khẩu"
                    aria-invalid={Boolean(errors.password)}
                    className="h-11 pl-9 pr-10"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-[var(--text-muted)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--info)]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p role="alert" className="text-xs text-[var(--risk-critical-fg)]">
                    {errors.password.message}
                  </p>
                )}
              </div>

              {apiError && (
                <div
                  role="alert"
                  className="rounded-md border border-[var(--risk-critical-fg)] bg-[var(--risk-critical-bg)] px-3.5 py-2.5 text-sm text-[var(--risk-critical-fg)]"
                >
                  {apiError}
                </div>
              )}

              <Button
                type="submit"
                disabled={isSubmitting}
                className="h-11 w-full bg-[var(--brand)] text-[15px] text-[var(--brand-fg)] hover:bg-[var(--brand-active)]"
              >
                {isSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
              </Button>
            </form>

            <p className="mt-6 text-center text-[13px] text-[var(--text-muted)]">
              Quên mật khẩu? Liên hệ quản trị viên để được cấp lại.
            </p>

            {SHOW_DEMO_ACCOUNTS && (
              <div className="mt-6 rounded-md border border-dashed border-[var(--border)] px-4 py-3 text-xs leading-relaxed text-[var(--text-muted)]">
                Tài khoản dùng thử: <span className="font-medium text-[var(--text)]">admin</span>,{' '}
                <span className="font-medium text-[var(--text)]">quanly</span>,{' '}
                <span className="font-medium text-[var(--text)]">nhanvien</span>. Mật khẩu{' '}
                <span className="font-medium text-[var(--text)]">123456</span>.
              </div>
            )}
          </div>
        </main>

        <footer className="px-5 py-5 text-center text-xs text-[var(--text-muted)] lg:hidden">
          © {CURRENT_YEAR} {COMPANY_INFO.name}
        </footer>
      </div>
    </div>
  );
}
