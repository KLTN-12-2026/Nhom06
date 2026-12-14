import { CalendarClock, ClipboardCheck } from 'lucide-react';
import { type CSSProperties } from 'react';

/**
 * Các thẻ giao diện thu nhỏ của chính phần mềm, bay lơ lửng ở trang đăng nhập (minh họa, số liệu tĩnh).
 * Góc nghiêng của cả cụm đặt qua biến --rx, --ry từ trang cha theo vị trí chuột.
 */

const EXPIRY_ROWS = [
  { name: 'Sữa tươi ít đường 180ml', days: 'còn 8 ngày', width: 14, color: '#e0566e' },
  { name: 'Sữa hạt nguyên chất 1L', days: 'còn 20 ngày', width: 38, color: '#d9a23a' },
  { name: 'Nước lọc đóng chai thùng 24', days: 'còn 210 ngày', width: 86, color: '#4cc2a9' },
];

// Đường nhu cầu minh họa (viewBox 280 x 90)
const LINE =
  'M0 62 C 18 58, 28 40, 46 44 S 74 66, 92 52 S 120 22, 140 30 S 168 58, 188 46 S 216 18, 236 24 S 264 40, 280 20';

function floatStyle(delay: string, z: number): CSSProperties {
  return { animationDelay: delay, transform: `translateZ(${z}px)` };
}

export function ProductPreview() {
  return (
    <div aria-hidden="true" className="lg-stage relative h-[360px] w-full max-w-[560px]">
      <div className="lg-stage-inner">
        {/* Thẻ hạn dùng (lớn, giữa) */}
        <div className="lg-float left-[150px] top-[46px] w-[360px]" style={floatStyle('0s', 40)}>
          <div className="lg-mini p-5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-white/90">Hạn dùng còn lại</span>
              <CalendarClock className="h-4 w-4 text-white/45" />
            </div>
            <div className="mt-4 space-y-3.5">
              {EXPIRY_ROWS.map((row, idx) => (
                <div key={row.name}>
                  <div className="flex items-baseline justify-between gap-3 text-[12px]">
                    <span className="truncate text-white/75">{row.name}</span>
                    <span className="shrink-0 font-medium" style={{ color: row.color }}>
                      {row.days}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="lg-bar-fill h-full rounded-full"
                      style={{
                        width: `${row.width}%`,
                        background: row.color,
                        animationDelay: `${500 + idx * 160}ms`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Thẻ KPI (trên trái) */}
        <div className="lg-float left-0 top-0 w-[176px]" style={floatStyle('-2s', 90)}>
          <div className="lg-mini px-4 py-3.5">
            <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-white/50">Lô cận hạn</div>
            <div className="mt-1 flex items-end gap-2">
              <span className="text-[34px] font-semibold leading-none text-[#f0b54e] tabular-nums">3</span>
              <span className="mb-1 text-[12px] text-white/55">trên 40 lô</span>
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[11.5px] text-[#ff9aac]">
              <span className="relative inline-flex h-2 w-2">
                <svg className="absolute inset-0 overflow-visible" viewBox="0 0 8 8">
                  <circle className="lg-pulse-dot" cx="4" cy="4" r="4" fill="#e0566e" />
                </svg>
                <span className="relative h-2 w-2 rounded-full bg-[#e0566e]" />
              </span>
              4 lô đã hết hạn
            </div>
          </div>
        </div>

        {/* Thẻ biểu đồ nhu cầu (dưới trái) */}
        <div className="lg-float left-[12px] top-[236px] w-[300px]" style={floatStyle('-4s', 70)}>
          <div className="lg-mini p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-[13px] font-semibold text-white/90">Dự báo nhu cầu</span>
              <span className="text-[11px] text-white/45">60 ngày tới</span>
            </div>
            <svg className="mt-3 h-[70px] w-full" viewBox="0 0 280 90" preserveAspectRatio="none">
              <defs>
                <linearGradient id="lg-area-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#5fc4ae" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#5fc4ae" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path className="lg-area" d={`${LINE} L280 90 L0 90 Z`} fill="url(#lg-area-fill)" />
              <path className="lg-line" d={LINE} fill="none" stroke="#5fc4ae" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </div>
        </div>

        {/* Thẻ đề xuất chờ duyệt (dưới phải) */}
        <div className="lg-float left-[322px] top-[268px] w-[230px]" style={floatStyle('-1s', 120)}>
          <div className="lg-mini flex items-center gap-3 px-4 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#5fc4ae]/15 text-[#7fd9c4]">
              <ClipboardCheck className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0 leading-tight">
              <div className="text-[13px] font-semibold text-white/90">Đề xuất chờ duyệt</div>
              <div className="mt-0.5 truncate text-[11.5px] text-white/55">Liên hệ đại lý đẩy hàng</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
