import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2, LockKeyhole, UserRound, Warehouse } from 'lucide-react';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { ApiError } from '@/lib/api';
import { clearSessionExpiredFlag, isSessionExpiredFlagged } from '@/lib/auth';
import { CENTRAL_WAREHOUSE_NAME, COMPANY_INFO, SHOW_DEMO_ACCOUNTS } from '@/lib/company';
import { LoginBackdrop } from '../components/LoginBackdrop';
import { ProductPreview } from '../components/ProductPreview';
import { useAuth } from '../hooks';

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Vui lòng nhập tên đăng nhập'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const CURRENT_YEAR = new Date().getFullYear();

function BrandMark() {
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#2f6fb5] to-[#1d8f8a] shadow-[0_8px_24px_-8px_rgba(47,111,181,0.9)] ring-1 ring-white/20">
      <Warehouse className="h-5 w-5 text-white" aria-hidden="true" />
    </span>
  );
}

export function LoginPage() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const pageRef = useRef<HTMLDivElement>(null);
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

  // Quầng sáng nền đi theo chuột; cụm thẻ xem trước nghiêng nhẹ theo chuột
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const el = pageRef.current;
    if (!el) return;
    const dx = event.clientX / window.innerWidth - 0.5;
    const dy = event.clientY / window.innerHeight - 0.5;
    el.style.setProperty('--mx', `${event.clientX}px`);
    el.style.setProperty('--my', `${event.clientY}px`);
    el.style.setProperty('--ry', `${(-10 + dx * 14).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${(6 - dy * 10).toFixed(2)}deg`);
  };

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
    <div
      ref={pageRef}
      onPointerMove={handlePointerMove}
      className="lg-page relative flex min-h-screen flex-col overflow-hidden"
    >
      <LoginBackdrop />

      <header className="lg-rise relative z-10 mx-auto flex w-full max-w-[1200px] items-center gap-3 px-6 pt-7 sm:px-10">
        <BrandMark />
        <div className="min-w-0 leading-tight">
          <div className="text-[15px] font-semibold text-white">Quản lý kho</div>
          <div className="truncate text-xs text-white/55">{COMPANY_INFO.name}</div>
        </div>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-[1200px] flex-1 items-center gap-12 px-6 py-8 sm:px-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-16">
        {/* Cột trái (màn rộng): tiêu đề lớn và cụm thẻ giao diện bay lơ lửng */}
        <section className="hidden lg:block">
          <p
            className="lg-rise text-xs font-medium uppercase tracking-[0.18em] text-[#7fd9c4]"
            style={{ animationDelay: '80ms' }}
          >
            {CENTRAL_WAREHOUSE_NAME}
          </p>
          <h2
            className="lg-rise lg-headline mt-4 text-[52px] font-semibold leading-[1.04] tracking-[-0.02em]"
            style={{ animationDelay: '160ms' }}
          >
            Hệ thống{' '}
            <br />
            quản lý kho
          </h2>
          <div className="lg-rise mt-10" style={{ animationDelay: '320ms' }}>
            <ProductPreview />
          </div>
        </section>

        {/* Thẻ đăng nhập kính mờ */}
        <div className="lg-rise mx-auto w-full max-w-[440px]" style={{ animationDelay: '200ms' }}>
          <div className="lg-card p-7 sm:p-9">
            <h1 className="text-[26px] font-semibold tracking-[-0.01em] text-white">Đăng nhập</h1>
            <p className="mt-1.5 text-sm text-white/55">Dùng tài khoản do quản trị viên cấp.</p>

            {sessionExpired && (
              <div
                role="status"
                className="mt-5 rounded-xl border border-[#5fc4ae]/35 bg-[#5fc4ae]/10 px-3.5 py-2.5 text-sm text-[#bfeee3]"
              >
                Phiên đăng nhập đã hết hạn hoặc đã bị thu hồi. Vui lòng đăng nhập lại.
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-5">
              <div className="space-y-2">
                <label htmlFor="username" className="block text-[13px] font-medium text-white/75">
                  Tên đăng nhập
                </label>
                <div className="relative">
                  <UserRound
                    className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/40"
                    aria-hidden="true"
                  />
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    autoFocus
                    placeholder="Nhập tên đăng nhập"
                    aria-invalid={Boolean(errors.username)}
                    className="lg-input w-full pl-11 pr-3"
                    {...register('username')}
                  />
                </div>
                {errors.username && (
                  <p role="alert" className="text-xs text-[#ff9aac]">
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="password" className="block text-[13px] font-medium text-white/75">
                  Mật khẩu
                </label>
                <div className="relative">
                  <LockKeyhole
                    className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/40"
                    aria-hidden="true"
                  />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Nhập mật khẩu"
                    aria-invalid={Boolean(errors.password)}
                    className="lg-input w-full pl-11 pr-11"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-white/45 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7fb2ff]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p role="alert" className="text-xs text-[#ff9aac]">
                    {errors.password.message}
                  </p>
                )}
              </div>

              {apiError && (
                <div
                  key={apiError}
                  role="alert"
                  className="lg-shake rounded-xl border border-[#f08a9c]/40 bg-[#9e1b32]/20 px-3.5 py-2.5 text-sm text-[#ffc2cd]"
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

            <p className="mt-6 text-center text-[13px] text-white/45">
              Quên mật khẩu? Liên hệ quản trị viên để được cấp lại.
            </p>

            {SHOW_DEMO_ACCOUNTS && (
              <div className="mt-5 rounded-xl border border-dashed border-white/15 px-4 py-3 text-xs leading-relaxed text-white/55">
                Tài khoản dùng thử: <span className="font-medium text-white/90">admin</span>,{' '}
                <span className="font-medium text-white/90">quanly</span>,{' '}
                <span className="font-medium text-white/90">nhanvien</span>. Mật khẩu{' '}
                <span className="font-medium text-white/90">123456</span>.
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="relative z-10 mx-auto w-full max-w-[1200px] px-6 pb-6 text-xs text-white/40 sm:px-10">
        © {CURRENT_YEAR} {COMPANY_INFO.name} · {CENTRAL_WAREHOUSE_NAME}
      </footer>
    </div>
  );
}
