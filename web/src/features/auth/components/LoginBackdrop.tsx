import { type PointerEvent } from 'react';
import './login-motion.css';

// Các đường "luồng hàng" chạy qua nền; mỗi đường có một xung sáng chạy dọc với độ trễ khác nhau
const ROUTES = [
  { d: 'M -40 520 C 140 470, 220 330, 400 300 S 640 180, 760 120', delay: '0s', duration: '7s' },
  { d: 'M -40 700 C 180 640, 300 560, 460 520 S 700 420, 780 380', delay: '-2.5s', duration: '8.5s' },
  { d: 'M 60 -40 C 120 160, 260 240, 380 260 S 560 380, 600 620', delay: '-4s', duration: '9s' },
  { d: 'M -40 300 C 120 280, 200 180, 340 140 S 560 60, 780 40', delay: '-1.2s', duration: '10s' },
];

/** Nền chuyển động cho trang đăng nhập: vùng sáng trôi, lưới có vệt sáng theo chuột, luồng hàng. */
export function LoginBackdrop() {
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`);
  };

  return (
    <div
      aria-hidden="true"
      data-testid="login-backdrop"
      className="lg-backdrop absolute inset-0 overflow-hidden"
      onPointerMove={handlePointerMove}
    >
      <div className="lg-blob lg-blob--a" />
      <div className="lg-blob lg-blob--b" />
      <div className="lg-blob lg-blob--c" />
      <div className="lg-grid" />
      <div className="lg-spot" />
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 720 900"
        preserveAspectRatio="xMidYMid slice"
      >
        {ROUTES.map((route) => (
          <g key={route.d}>
            <path className="lg-route" d={route.d} />
            <path
              className="lg-pulse"
              d={route.d}
              pathLength={1000}
              style={{ animationDelay: route.delay, animationDuration: route.duration }}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}
