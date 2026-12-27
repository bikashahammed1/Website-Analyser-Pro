import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function blendPixel(png, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= png.width || y >= png.height || a <= 0) return;
  const idx = (png.width * y + x) << 2;
  const srcA = clamp(a);
  const dstA = png.data[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  png.data[idx] = Math.round((r * srcA + png.data[idx] * dstA * (1 - srcA)) / outA);
  png.data[idx + 1] = Math.round((g * srcA + png.data[idx + 1] * dstA * (1 - srcA)) / outA);
  png.data[idx + 2] = Math.round((b * srcA + png.data[idx + 2] * dstA * (1 - srcA)) / outA);
  png.data[idx + 3] = Math.round(outA * 255);
}

function sdRoundedRect(px, py, cx, cy, hw, hh, radius) {
  const qx = Math.abs(px - cx) - hw + radius;
  const qy = Math.abs(py - cy) - hh + radius;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - radius;
}

function renderIcon(size) {
  const png = new PNG({ width: size, height: size });
  const scale = size / 128;
  const ss = size <= 32 ? 4 : 3;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const ux = (x + (sx + 0.5) / ss) / scale;
          const uy = (y + (sy + 0.5) / ss) / scale;

          // Rounded square background
          const bgDist = sdRoundedRect(ux, uy, 64, 64, 64, 64, 28);
          if (bgDist > 0.5) continue;

          const gradT = clamp((ux + uy) / 256);
          let r = lerp(12, 7, gradT);
          let g = lerp(19, 10, gradT);
          let b = lerp(41, 22, gradT);
          let a = 1;

          // Subtle border ring
          const borderDist = Math.abs(sdRoundedRect(ux, uy, 64, 64, 62, 62, 26)) - 1;
          if (borderDist < 0) {
            const bt = 0.35;
            r = lerp(r, 34, bt);
            g = lerp(g, 52, bt);
            b = lerp(b, 89, bt);
          }

          // Outer split ring (center 64, 64; inner r=31.5, outer r=42.5)
          const dx = ux - 64;
          const dy = uy - 64;
          const dist = Math.hypot(dx, dy);
          if (dist >= 31.5 && dist <= 42.5) {
            if (uy <= 60) {
              // Upper Cyan arc
              const ct = clamp((ux - 24) / 80);
              r = lerp(34, 56, ct);
              g = lerp(211, 189, ct);
              b = lerp(238, 248, ct);
            } else if (uy >= 68) {
              // Lower Violet arc
              const vt = clamp((ux - 24) / 80);
              r = lerp(99, 139, vt);
              g = lerp(102, 92, vt);
              b = lerp(241, 246, vt);
            }
          }

          // Telemetry Bars
          // Bar 1 (cyan)
          if (sdRoundedRect(ux, uy, 49.5, 80, 5.5, 11, 1.5) <= 0) {
            r = 34; g = 211; b = 238;
          }
          // Bar 2 (violet)
          if (sdRoundedRect(ux, uy, 64.5, 74, 5.5, 17, 1.5) <= 0) {
            r = 139; g = 92; b = 246;
          }
          // Bar 3 (cyan)
          if (sdRoundedRect(ux, uy, 79.5, 68, 5.5, 23, 1.5) <= 0) {
            r = 34; g = 211; b = 238;
          }

          // Orbit arc (center 65, 63, radius 24, angle from ~180 to ~285 deg)
          const odx = ux - 65;
          const ody = uy - 63;
          const od = Math.hypot(odx, ody);
          const ang = Math.atan2(ody, odx); // radians: -pi to pi
          if (Math.abs(od - 24) <= 2.1 && ang >= -Math.PI * 0.96 && ang <= -Math.PI * 0.42) {
            r = 34; g = 211; b = 238;
          }

          // Orbit dot
          if (Math.hypot(ux - 71, uy - 39) <= 5.1) {
            r = 34; g = 211; b = 238;
          }

          accR += r * a;
          accG += g * a;
          accB += b * a;
          accA += a;
        }
      }

      const samples = ss * ss;
      const outA = accA / samples;
      if (outA > 0) {
        blendPixel(png, x, y, accR / accA, accG / accA, accB / accA, outA);
      }
    }
  }

  return PNG.sync.write(png);
}

const outDirs = [
  path.resolve('extension-static', 'icons'),
  path.resolve('public', 'icons'),
];

for (const dir of outDirs) {
  fs.mkdirSync(dir, { recursive: true });
}

for (const size of [16, 32, 48, 128]) {
  const buf = renderIcon(size);
  for (const dir of outDirs) {
    fs.writeFileSync(path.join(dir, `icon${size}.png`), buf);
  }
  console.log(`Generated icon${size}.png (${buf.length} bytes)`);
}
