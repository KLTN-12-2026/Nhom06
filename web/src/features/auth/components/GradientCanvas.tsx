import { useEffect, useRef } from 'react';

/**
 * Dải màu chuyển động như lụa (WebGL, một fragment shader), màu theo thương hiệu KHO-AI.
 * Không có WebGL hoặc người dùng bật giảm chuyển động: vẽ một khung tĩnh / dùng nền CSS dự phòng.
 */

const VERTEX = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;

// Nhiễu giá trị 2D mượt
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { v += a * noise(p); p *= 2.0; a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 q = vec2(uv.x * (uRes.x / uRes.y), uv.y);
  float t = uTime * 0.05;

  // Hai lớp nhiễu lệch nhau tạo dải màu uốn lượn
  vec2 w = vec2(fbm(q * 0.7 + vec2(t, -t * 0.7)), fbm(q * 0.7 + vec2(-t * 0.8, t) + 3.1));
  float n = fbm(q * 0.6 + w * 2.2 + vec2(t * 0.6, 0.0));

  vec3 navy  = vec3(0.078, 0.212, 0.361);  // #14365c
  vec3 blue  = vec3(0.239, 0.545, 0.863);  // #3d8bdc
  vec3 teal  = vec3(0.122, 0.702, 0.604);  // #1fb39a
  vec3 sky   = vec3(0.561, 0.827, 0.910);  // #8fd3e8

  vec3 col = mix(navy, blue, smoothstep(0.2, 0.6, n));
  col = mix(col, teal, smoothstep(0.38, 0.72, w.x) * 0.9);
  col = mix(col, sky, smoothstep(0.55, 0.9, n + w.y * 0.3) * 0.6);

  // Hạt mịn chống vằn màu; mod giữ số nhỏ để không tràn số trên máy chỉ có mediump
  col += (hash(mod(gl_FragCoord.xy, 128.0) + fract(uTime) * 7.0) - 0.5) * 0.025;
  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

export function GradientCanvas({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    // jsdom (test) không có WebGL: giữ nền CSS dự phòng
    if (!canvas || typeof window === 'undefined' || /jsdom/i.test(navigator.userAgent)) return;

    let gl: WebGLRenderingContext | null = null;
    try {
      // preserveDrawingBuffer: giữ khung đã vẽ để chụp màn hình / quay video demo không bị đen
      gl = canvas.getContext('webgl', {
        antialias: false,
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
      });
    } catch {
      gl = null;
    }
    if (!gl) return;

    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(program, 'uRes');
    const uTime = gl.getUniformLocation(program, 'uTime');

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now() - 20000;
    let time = 0;
    let frame = 0;

    const render = () => {
      gl!.uniform2f(uRes, canvas.width, canvas.height);
      gl!.uniform1f(uTime, time);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    };

    // Vẽ ở độ phân giải thấp hơn màn hình một chút: dải màu mềm nên không thấy khác, máy nhẹ hơn.
    // Đổi kích thước canvas sẽ xóa hình, nên vẽ lại ngay (kể cả khi đang dừng chuyển động).
    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.6;
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
      gl!.viewport(0, 0, canvas.width, canvas.height);
      render();
    };

    const loop = (now: number) => {
      time = (now - start) / 1000;
      render();
      if (!reduced && !document.hidden) frame = requestAnimationFrame(loop);
    };
    const onVisibility = () => {
      if (!document.hidden && !reduced) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(loop);
      }
    };

    time = 20;
    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    frame = requestAnimationFrame(loop);
    canvas.dataset.ready = 'true';

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
