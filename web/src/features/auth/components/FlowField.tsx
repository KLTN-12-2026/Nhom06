/**
 * Dải sợi trang trí cho trang đăng nhập: các đường cong mảnh nội suy giữa hai đường biên tạo thành
 * một dải lụa quét chéo màn hình, vài vệt sáng chạy dọc theo sợi (gợi luồng hàng đi qua kho).
 * SVG tĩnh + CSS animation, không dùng thư viện.
 */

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

export function FlowField({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
    >
      <defs>
        <linearGradient id="kho-flow-stroke" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#5b8fd6" stopOpacity="0" />
          <stop offset="0.3" stopColor="#5b8fd6" stopOpacity="0.55" />
          <stop offset="0.65" stopColor="#4cc2a9" stopOpacity="0.6" />
          <stop offset="1" stopColor="#4cc2a9" stopOpacity="0.05" />
        </linearGradient>
      </defs>

      <g className="lg-flow-sway">
        {PATHS.map((d, i) => (
          <path
            key={d}
            d={d}
            pathLength={1}
            className="lg-strand"
            stroke="url(#kho-flow-stroke)"
            strokeWidth={i % 5 === 0 ? 1.4 : 1}
            strokeOpacity={0.22 + 0.3 * Math.sin((Math.PI * i) / (STRANDS - 1))}
            style={{ animationDelay: `${i * 14}ms` }}
          />
        ))}

        <g className="lg-pulses">
          {PULSE_STRANDS.map((idx, k) => (
            <path
              key={idx}
              d={PATHS[idx]}
              pathLength={100}
              className="lg-pulse"
              stroke="#dcecff"
              strokeWidth={1.8}
              strokeLinecap="round"
              style={{ animationDelay: `${-k * 1.7}s`, animationDuration: `${7 + (k % 3) * 1.5}s` }}
            />
          ))}
        </g>
      </g>
    </svg>
  );
}
