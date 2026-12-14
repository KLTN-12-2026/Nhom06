import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Eye, EyeOff, Loader2, Warehouse } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { ApiError } from '@/lib/api';
import { clearSessionExpiredFlag, isSessionExpiredFlagged } from '@/lib/auth';
import { COMPANY_INFO, SHOW_DEMO_ACCOUNTS } from '@/lib/company';
import { FlowField } from '../components/FlowField';
import '../components/login-motion.css';
import { useAuth } from '../hooks';

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Vui lòng nhập tên đăng nhập'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const CURRENT_YEAR = new Date().getFullYear();

function BrandMark() {
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-[var(--brand)] text-[var(--brand-fg)]">
      <Warehouse className="h-[17px] w-[17px]" aria-hidden="true" />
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
    <div className="lg-page relative flex min-h-screen flex-col overflow-hidden">
      <FlowField className="pointer-events-none absolute inset-0 h-full w-full" />

      <header className="lg-rise relative z-10 mx-auto flex w-full max-w-[1200px] items-center gap-2.5 px-6 pt-7 sm:px-10">
        <BrandMark />
        <span className="text-[15px] font-semibold text-[var(--text)]">{COMPANY_INFO.name}</span>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-5 py-12">
        <div className="lg-rise w-full max-w-[420px]" style={{ animationDelay: '120ms' }}>
          <div className="lg-panel p-7 sm:p-9">
            <h1 className="lg-display text-[26px] leading-tight text-[var(--text)]">Đăng nhập</h1>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">Dùng tài khoản do quản trị viên cấp.</p>

            {sessionExpired && (
              <div
                role="status"
                className="mt-5 rounded-lg border border-[var(--note-border)] bg-[var(--note-bg)] px-3.5 py-2.5 text-sm text-[var(--text)]"
              >
                Phiên đăng nhập đã hết hạn hoặc đã bị thu hồi. Vui lòng đăng nhập lại.
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-5">
              <div className="space-y-2">
                <label htmlFor="username" className="block text-[13px] font-medium text-[var(--text)]">
                  Tên đăng nhập
                </label>
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  placeholder="Nhập tên đăng nhập"
                  aria-invalid={Boolean(errors.username)}
                  className="lg-input w-full px-3.5"
                  {...register('username')}
                />
                {errors.username && (
                  <p role="alert" className="text-xs text-[var(--risk-critical-fg)]">
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="password" className="block text-[13px] font-medium text-[var(--text)]">
                  Mật khẩu
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Nhập mật khẩu"
                    aria-invalid={Boolean(errors.password)}
                    className="lg-input w-full pl-3.5 pr-11"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-[var(--text-muted)] transition-colors hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--info)]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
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
                  className="lg-shake rounded-lg border border-[var(--risk-critical-fg)]/30 bg-[var(--risk-critical-bg)] px-3.5 py-2.5 text-sm text-[var(--risk-critical-fg)]"
                >
                  {apiError}
                </div>
              )}

              <button type="submit" disabled={isSubmitting} className="lg-btn w-full">
                <span className="inline-flex items-center justify-center gap-2">
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {isSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
                  {!isSubmitting && <ArrowRight className="lg-arrow h-4 w-4" aria-hidden="true" />}
                </span>
              </button>
            </form>

            <p className="mt-6 border-t border-[var(--border)] pt-5 text-[13px] text-[var(--text-muted)]">
              Quên mật khẩu? Liên hệ quản trị viên để được cấp lại.
            </p>

            {SHOW_DEMO_ACCOUNTS && (
              <div className="mt-5 rounded-lg border border-dashed border-[var(--border)] px-4 py-3 text-xs leading-relaxed text-[var(--text-muted)]">
                Tài khoản dùng thử: <span className="font-medium text-[var(--text)]">admin</span>,{' '}
                <span className="font-medium text-[var(--text)]">quanly</span>,{' '}
                <span className="font-medium text-[var(--text)]">nhanvien</span>. Mật khẩu{' '}
                <span className="font-medium text-[var(--text)]">123456</span>.
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="relative z-10 mx-auto w-full max-w-[1200px] px-6 pb-6 text-xs text-[var(--text-muted)] sm:px-10">
        © {CURRENT_YEAR} {COMPANY_INFO.name}
      </footer>
    </div>
  );
}
