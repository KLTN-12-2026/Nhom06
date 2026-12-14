/**
 * Dải sợi trang trí cho trang đăng nhập: các đường cong mảnh nội suy giữa hai đường biên tạo thành
 * một dải lụa quét chéo màn hình, vài vệt sáng chạy dọc theo sợi (gợi luồng hàng đi qua kho).
 * SVG tĩnh + CSS animation + Web Animations API, không dùng thư viện.
 */

import { useEffect, useRef } from 'react';

type Pt = [number, number];
// Một đường cong: điểm đầu, hai điểm điều khiển, điểm giữa, điểm điều khiển nối tiếp (S), điểm cuối
type Curve = [Pt, Pt, Pt, Pt, Pt, Pt];

const EDGE_A: Curve = [[-200, 900], [260, 820], [700, 600], [1020, 440], [1340, 170], [1650, 90]];
const EDGE_B: Curve = [[-200, 560], [230, 520], [540, 920], [880, 560], [1240, 250], [1650, -210]];

const STRANDS = 56;
const PULSE_STRANDS = [7, 18, 28, 39, 49];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function strandPath(t: number): string {
  const p = EDGE_A.map((a, i) => {
    const b = EDGE_B[i];
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)].map((v) => v.toFixed(1)).join(' ');
  });
  return `M ${p[0]} C ${p[1]}, ${p[2]}, ${p[3]} S ${p[4]}, ${p[5]}`;
}

// Sợi dồn dày ở hai mép, thưa ở giữa để dải có chiều sâu
const PATHS = Array.from({ length: STRANDS }, (_, i) => {
  const x = i / (STRANDS - 1);
  const t = 0.5 - 0.5 * Math.cos(Math.PI * x);
  return strandPath(t);
});

const VIEW_W = 1440;
const VIEW_H = 900;
const PULSE_SAMPLES = 48;

/**
 * Hiệu năng (đo bằng Chrome DevTools tracing): sợi vẽ một lần; chuyển động lắc đặt trên thẻ div
 * bao ngoài và vệt sáng là thẻ div nhỏ chạy bằng transform, nên cả hai do GPU ghép lớp,
 * trình duyệt không phải vẽ lại 56 đường cong ở mỗi khung hình.
 */
export function FlowField({ className }: { className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const svg = svgRef.current;
    if (!root || !svg || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let animations: Animation[] = [];
    let dots: HTMLElement[] = [];

    const build = () => {
      animations.forEach((a) => a.cancel());
      dots.forEach((d) => d.remove());
      animations = [];
      dots = [];

      const w = root.clientWidth;
      const h = root.clientHeight;
      if (!w || !h) return;
      // Ánh xạ toạ độ viewBox sang pixel theo preserveAspectRatio="xMidYMid slice"
      const scale = Math.max(w / VIEW_W, h / VIEW_H);
      const offX = (w - VIEW_W * scale) / 2;
      const offY = (h - VIEW_H * scale) / 2;

      PULSE_STRANDS.forEach((idx, k) => {
        if (typeof root.animate !== 'function') return;
        const path = svg.querySelector<SVGPathElement>(`path[data-strand="${idx}"]`);
        if (!path || typeof path.getTotalLength !== 'function') return;
        const len = path.getTotalLength();
        const frames: Keyframe[] = [];
        for (let i = 0; i <= PULSE_SAMPLES; i++) {
          const p = path.getPointAtLength((len * i) / PULSE_SAMPLES);
          const q = path.getPointAtLength(Math.min(len, (len * i) / PULSE_SAMPLES + 2));
          const angle = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
          const x = offX + p.x * scale;
          const y = offY + p.y * scale;
          const opacity = i === 0 || i === PULSE_SAMPLES ? 0 : i < 4 || i > PULSE_SAMPLES - 6 ? 0.4 : 1;
          frames.push({ transform: `translate(${x}px, ${y}px) rotate(${angle}deg)`, opacity });
        }
        const dot = document.createElement('span');
        dot.className = 'lg-pulse-dot';
        root.appendChild(dot);
        dots.push(dot);
        const duration = (7 + (k % 3) * 1.5) * 1000;
        animations.push(
          dot.animate(frames, { duration, iterations: Infinity, delay: -k * 1700, easing: 'linear' }),
        );
      });
    };

    build();
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(build, 200);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.clearTimeout(timer);
      animations.forEach((a) => a.cancel());
      dots.forEach((d) => d.remove());
    };
  }, []);

  return (
    <div ref={rootRef} aria-hidden="true" className={`lg-flow-sway ${className ?? ''}`}>
      <svg
        ref={svgRef}
        className="absolute inset-0 h-full w-full"
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id="kho-flow-stroke" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#14365c" stopOpacity="0" />
            <stop offset="0.3" stopColor="#14365c" stopOpacity="0.45" />
            <stop offset="0.6" stopColor="#2f6fb5" stopOpacity="0.45" />
            <stop offset="1" stopColor="#17917e" stopOpacity="0.1" />
          </linearGradient>
        </defs>
        {PATHS.map((d, i) => (
          <path
            key={d}
            d={d}
            data-strand={i}
            pathLength={1}
            className="lg-strand"
            stroke="url(#kho-flow-stroke)"
            strokeWidth={i % 5 === 0 ? 1.4 : 1}
            strokeOpacity={0.22 + 0.3 * Math.sin((Math.PI * i) / (STRANDS - 1))}
            style={{ animationDelay: `${i * 14}ms` }}
          />
        ))}
      </svg>
    </div>
  );
}
