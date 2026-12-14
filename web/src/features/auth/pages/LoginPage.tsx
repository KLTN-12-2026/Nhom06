import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2, LockKeyhole, UserRound, Warehouse } from 'lucide-react';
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
import { LoginBackdrop } from '../components/LoginBackdrop';
import { useAuth } from '../hooks';

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Vui lòng nhập tên đăng nhập'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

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
      {/* Cột nhận diện (màn rộng): nền chuyển động, tên đơn vị, tên hệ thống, kho */}
      <aside className="relative hidden overflow-hidden bg-[var(--brand)] text-[var(--brand-fg)] lg:flex lg:flex-col">
        <LoginBackdrop />

        <div className="lg-rise pointer-events-none relative flex items-center gap-3 px-12 pt-10">
          <BrandMark />
          <span className="text-sm font-medium text-white/85">{COMPANY_INFO.name}</span>
        </div>

        <div className="pointer-events-none relative flex flex-1 flex-col justify-end px-12 pb-12">
          <p
            className="lg-rise text-xs font-medium uppercase tracking-[0.16em] text-white/60"
            style={{ animationDelay: '120ms' }}
          >
            {CENTRAL_WAREHOUSE_NAME}
          </p>
          <h2
            className="lg-rise mt-3 text-[44px] font-semibold leading-[1.08] tracking-tight"
            style={{ animationDelay: '220ms' }}
          >
            Hệ thống{' '}
            <br />
            quản lý kho
          </h2>
          <div className="lg-underline mt-6 h-[3px] w-16 rounded-full bg-[#5fc4ae]" />
          <p
            className="lg-rise mt-10 text-xs text-white/50"
            style={{ animationDelay: '420ms' }}
          >
            © {CURRENT_YEAR} {COMPANY_INFO.name}
          </p>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        {/* Thanh nhận diện (màn hẹp) thay cho cột trái */}
        <header className="relative overflow-hidden bg-[var(--brand)] text-[var(--brand-fg)] lg:hidden">
          <LoginBackdrop />
          <div className="relative flex items-center gap-3 px-5 py-5">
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
          <div className="lg-rise w-full max-w-[420px] sm:rounded-xl sm:border sm:border-[var(--border)] sm:bg-[var(--surface)] sm:p-9 sm:shadow-[0_12px_40px_-12px_rgba(14,32,51,0.18)]"
            style={{ animationDelay: '150ms' }}
          >
            <h1 className="text-2xl font-semibold text-[var(--text)]">Đăng nhập</h1>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              Dùng tài khoản do quản trị viên cấp.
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
              <div className="lg-rise space-y-1.5" style={{ animationDelay: '300ms' }}>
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

              <div className="lg-rise space-y-1.5" style={{ animationDelay: '380ms' }}>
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
                  key={apiError}
                  role="alert"
                  className="lg-shake rounded-md border border-[var(--risk-critical-fg)] bg-[var(--risk-critical-bg)] px-3.5 py-2.5 text-sm text-[var(--risk-critical-fg)]"
                >
                  {apiError}
                </div>
              )}

              <Button
                type="submit"
                disabled={isSubmitting}
                className="lg-btn lg-rise h-11 w-full bg-[var(--brand)] text-[15px] text-[var(--brand-fg)] hover:bg-[var(--brand-active)]"
                style={{ animationDelay: '460ms' }}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    Đang đăng nhập...
                  </>
                ) : (
                  'Đăng nhập'
                )}
              </Button>
            </form>

            <p
              className="lg-rise mt-6 text-center text-[13px] text-[var(--text-muted)]"
              style={{ animationDelay: '540ms' }}
            >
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
