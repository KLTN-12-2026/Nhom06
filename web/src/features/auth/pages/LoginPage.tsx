import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2, LockKeyhole, UserRound, Warehouse } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { ApiError } from '@/lib/api';
import { clearSessionExpiredFlag, isSessionExpiredFlagged } from '@/lib/auth';
import { CENTRAL_WAREHOUSE_NAME, COMPANY_INFO, SHOW_DEMO_ACCOUNTS } from '@/lib/company';
import { GradientCanvas } from '../components/GradientCanvas';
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
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
      <Warehouse className="h-[18px] w-[18px] text-white" aria-hidden="true" />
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
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#f6f9fc]">
      {/* Dải màu xiên chuyển động phía trên */}
      <div className="lg-band" aria-hidden="true">
        <GradientCanvas />
      </div>

      <header className="lg-rise relative z-10 mx-auto flex w-full max-w-[1080px] items-center gap-3 px-6 pt-8 sm:px-10">
        <BrandMark />
        <div className="min-w-0 leading-tight text-white">
          <div className="text-[15px] font-semibold">Quản lý kho</div>
          <div className="truncate text-xs text-white/75">{COMPANY_INFO.name}</div>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-start justify-center px-5 pb-10 pt-[12vh] sm:pt-[16vh]">
        <div className="lg-rise w-full max-w-[440px]" style={{ animationDelay: '120ms' }}>
          <div className="lg-card px-7 py-9 sm:px-10 sm:py-11">
            <h1 className="text-[24px] font-semibold tracking-[-0.01em] text-[#0e2033]">
              Đăng nhập vào hệ thống
            </h1>
            <p className="mt-1.5 text-sm text-[#56677a]">{CENTRAL_WAREHOUSE_NAME}</p>

            {sessionExpired && (
              <div
                role="status"
                className="mt-5 rounded-xl border border-[#cce5e0] bg-[#eaf5f3] px-3.5 py-2.5 text-sm text-[#0e2033]"
              >
                Phiên đăng nhập đã hết hạn hoặc đã bị thu hồi. Vui lòng đăng nhập lại.
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-5">
              <div className="space-y-2">
                <label htmlFor="username" className="block text-[13px] font-medium text-[#0e2033]">
                  Tên đăng nhập
                </label>
                <div className="relative">
                  <UserRound
                    className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#8a99a8]"
                    aria-hidden="true"
                  />
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    autoFocus
                    placeholder="Nhập tên đăng nhập"
                    aria-invalid={Boolean(errors.username)}
                    className="lg-input w-full pl-10 pr-3"
                    {...register('username')}
                  />
                </div>
                {errors.username && (
                  <p role="alert" className="text-xs text-[#9e1b32]">
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="password" className="block text-[13px] font-medium text-[#0e2033]">
                  Mật khẩu
                </label>
                <div className="relative">
                  <LockKeyhole
                    className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#8a99a8]"
                    aria-hidden="true"
                  />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Nhập mật khẩu"
                    aria-invalid={Boolean(errors.password)}
                    className="lg-input w-full pl-10 pr-11"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-[#8a99a8] transition-colors hover:text-[#0e2033] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f6fb5]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p role="alert" className="text-xs text-[#9e1b32]">
                    {errors.password.message}
                  </p>
                )}
              </div>

              {apiError && (
                <div
                  key={apiError}
                  role="alert"
                  className="lg-shake rounded-lg border border-[#f2c4cd] bg-[#f9e6ea] px-3.5 py-2.5 text-sm text-[#9e1b32]"
                >
                  {apiError}
                </div>
              )}

              <button type="submit" disabled={isSubmitting} className="lg-btn w-full">
                <span className="relative z-[1] inline-flex items-center justify-center gap-2">
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {isSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
                </span>
              </button>
            </form>

            <p className="mt-7 border-t border-[#e6ebf0] pt-5 text-center text-[13px] text-[#56677a]">
              Quên mật khẩu? Liên hệ quản trị viên để được cấp lại.
            </p>

            {SHOW_DEMO_ACCOUNTS && (
              <div className="mt-4 rounded-lg border border-dashed border-[#d5dde6] px-4 py-3 text-xs leading-relaxed text-[#56677a]">
                Tài khoản dùng thử: <span className="font-medium text-[#0e2033]">admin</span>,{' '}
                <span className="font-medium text-[#0e2033]">quanly</span>,{' '}
                <span className="font-medium text-[#0e2033]">nhanvien</span>. Mật khẩu{' '}
                <span className="font-medium text-[#0e2033]">123456</span>.
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="relative z-10 px-6 pb-6 text-center text-xs text-[#56677a]">
        © {CURRENT_YEAR} {COMPANY_INFO.name}
      </footer>
    </div>
  );
}
