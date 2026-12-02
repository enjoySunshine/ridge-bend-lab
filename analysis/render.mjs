// Reproduces the measured bent curve (d3 curveMonotoneX / Steffen monotone cubic)
// and renders the annotated diagram as SVG. All numbers stay at 4 decimals.
import { monotoneX as curveMonotoneX } from "../src/curve/monotone.js";
import { writeFileSync } from "node:fs";

const piles = [[0, 10], [20, 40], [40, 18], [70, 36]];
const samples = [
  { x: 10, line: 25.0,    bend: 30.625, label: "5.6250", up: true  },
  { x: 30, line: 29.0,    bend: 29.0,   label: "29.0000", coincide: true },
  { x: 55, line: 27.0,    bend: 23.625, label: "3.3750", down: true }
];
const f4 = v => v.toFixed(4);

/* ---------- 1. run d3's curveMonotoneX through a recording path context ---------- */
function recorder() {
  const ctx = { segs: [], x0: 0, y0: 0,
    moveTo(x, y) { this.x0 = x; this.y0 = y; },
    lineTo(x, y) { this.segs.push({ cubic: false, p0: [this.x0, this.y0], p3: [x, y] }); this.x0 = x; this.y0 = y; },
    bezierCurveTo(x1, y1, x2, y2, x3, y3) {
      this.segs.push({ cubic: true, p0: [this.x0, this.y0], p1: [x1, y1], p2: [x2, y2], p3: [x3, y3] });
      this.x0 = x3; this.y0 = y3;
    },
    closePath() {}, arc() {}, rect() {}
  };
  return ctx;
}
const ctx = recorder();
const gen = curveMonotoneX(ctx);
gen.lineStart();
for (const [x, y] of piles) gen.point(x, y);
gen.lineEnd();

const cubic = (s, t) => {
  const m = 1 - t;
  return [
    m ** 3 * s.p0[0] + 3 * m * m * t * s.p1[0] + 3 * m * t * t * s.p2[0] + t ** 3 * s.p3[0],
    m ** 3 * s.p0[1] + 3 * m * m * t * s.p1[1] + 3 * m * t * t * s.p2[1] + t ** 3 * s.p3[1]
  ];
};
function yAt(xTarget) {
  for (const s of ctx.segs) {
    if (xTarget < s.p0[0] - 1e-9 || xTarget > s.p3[0] + 1e-9) continue;
    if (!s.cubic) {
      const t = (xTarget - s.p0[0]) / (s.p3[0] - s.p0[0]);
      return s.p0[1] + t * (s.p3[1] - s.p0[1]);
    }
    let lo = 0, hi = 1;
    for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (cubic(s, mid)[0] < xTarget) lo = mid; else hi = mid; }
    return cubic(s, (lo + hi) / 2)[1];
  }
}

/* ---------- 2. verify every measured value before drawing ---------- */
let ok = true;
for (const s of samples) {
  const got = yAt(s.x);
  const pass = Math.abs(got - s.bend) < 1e-9;
  ok &&= pass;
  console.log(`x=${String(s.x).padStart(2)}  bend=${f4(got)}  expected=${f4(s.bend)}  line=${f4(s.line)}  ${pass ? "OK" : "FAIL"}`);
}
for (const [x, y] of piles) {
  const got = yAt(x);
  const pass = Math.abs(got - y) < 1e-9;
  ok &&= pass;
  console.log(`pile x=${String(x).padStart(2)}  curve=${f4(got)}  pile height=${f4(y)}  ${pass ? "OK" : "FAIL"}`);
}
if (!ok) { console.error("verification failed"); process.exit(1); }

/* ---------- 3. coordinate mapping ---------- */
const W = 960, H = 600, M = { l: 78, r: 150, t: 46, b: 66 };
const xs = piles.map(p => p[0]), ys = piles.map(p => p[1]);
const xMin = -4, xMax = 76, yMin = 0, yMax = 46;
const X = x => M.l + (x - xMin) / (xMax - xMin) * (W - M.l - M.r);
const Y = y => H - M.b - (y - yMin) / (yMax - yMin) * (H - M.t - M.b);

/* ---------- 4. build SVG ---------- */
const el = [];
const line = (x1, y1, x2, y2, attrs) =>
  `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" ${attrs}/>`;
const txt = (x, y, str, attrs) => `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" ${attrs}>${str}</text>`;

// grid + axes
for (let gx = 0; gx <= 70; gx += 10)
  el.push(line(X(gx), Y(yMin), X(gx), Y(yMax), `stroke="#eceff3" stroke-width="1"`));
for (let gy = 0; gy <= 40; gy += 10)
  el.push(line(X(xMin), Y(gy), X(xMax), Y(gy), `stroke="#eceff3" stroke-width="1"`));
el.push(line(X(xMin), Y(yMin), X(xMax), Y(yMin), `stroke="#333" stroke-width="1.4"`));
el.push(line(X(xMin), Y(yMin), X(xMin), Y(yMax), `stroke="#333" stroke-width="1.4"`));
for (let gx = 0; gx <= 70; gx += 10)
  el.push(txt(X(gx), Y(yMin) + 22, String(gx), `font-family="monospace" font-size="12" fill="#444" text-anchor="middle"`));
for (let gy = 0; gy <= 40; gy += 10)
  el.push(txt(X(xMin) - 10, Y(gy) + 4, String(gy), `font-family="monospace" font-size="12" fill="#444" text-anchor="end"`));
el.push(txt(W / 2, H - 16, "x", `font-family="monospace" font-size="14" fill="#333" text-anchor="middle" font-weight="bold"`));

// thin 3-segment polyline through the piles
el.push(`<polyline fill="none" stroke="#8a94a6" stroke-width="1.6" stroke-dasharray="7 5" points="${piles.map(([x, y]) => `${X(x).toFixed(2)},${Y(y).toFixed(2)}`).join(" ")}"/>`);

// dense smooth curve sampled from the monotoneX bezier segments
const dense = [];
for (const s of ctx.segs) {
  const steps = 120;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [x, y] = s.cubic ? cubic(s, t) : [s.p0[0] + t * (s.p3[0] - s.p0[0]), s.p0[1] + t * (s.p3[1] - s.p0[1])];
    if (dense.length && Math.abs(x - dense[dense.length - 1][0]) < 1e-12) continue;
    dense.push([x, y]);
  }
}
el.push(`<polyline fill="none" stroke="#1f5fbf" stroke-width="2.6" points="${dense.map(([x, y]) => `${X(x).toFixed(2)},${Y(y).toFixed(2)}`).join(" ")}"/>`);

// deviation bars and annotations
for (const s of samples) {
  if (s.coincide) {
    el.push(`<circle cx="${X(s.x).toFixed(2)}" cy="${Y(s.bend).toFixed(2)}" r="3.4" fill="#1f5fbf"/>`);
    el.push(txt(X(s.x) + 10, Y(s.bend) - 8, s.label,
      `font-family="monospace" font-size="13" fill="#1f5fbf" font-weight="bold"`));
    continue;
  }
  el.push(line(X(s.x), Y(s.bend), X(s.x), Y(s.line), `stroke="#d1495b" stroke-width="2"`));
  // end caps
  el.push(line(X(s.x) - 5, Y(s.bend), X(s.x) + 5, Y(s.bend), `stroke="#d1495b" stroke-width="2"`));
  el.push(line(X(s.x) - 5, Y(s.line), X(s.x) + 5, Y(s.line), `stroke="#d1495b" stroke-width="2"`));
  const midY = (Y(s.bend) + Y(s.line)) / 2;
  el.push(txt(X(s.x) + 9, midY + 4, s.label,
    `font-family="monospace" font-size="13" fill="#d1495b" font-weight="bold"`));
  // bend / line values beside the caps
  el.push(txt(X(s.x) - 9, Y(s.bend) + 4, f4(s.bend),
    `font-family="monospace" font-size="11" fill="#1f5fbf" text-anchor="end"`));
  el.push(txt(X(s.x) - 9, Y(s.line) + 4, f4(s.line),
    `font-family="monospace" font-size="11" fill="#8a94a6" text-anchor="end"`));
}

// hollow pile markers (curve passes through centers)
for (const [x, y] of piles)
  el.push(`<circle cx="${X(x).toFixed(2)}" cy="${Y(y).toFixed(2)}" r="6.5" fill="white" stroke="#222" stroke-width="2"/>`);
for (const [x, y] of piles)
  el.push(txt(X(x), Y(y) - 12, `(${x}, ${y})`,
    `font-family="monospace" font-size="12" fill="#222" text-anchor="middle" font-weight="bold"`));

// legend
const lx = X(44), ly = Y(44.5);
el.push(line(lx, ly, lx + 34, ly, `stroke="#1f5fbf" stroke-width="2.6"`));
el.push(txt(lx + 42, ly + 4, "bent curve (curveMonotoneX)", `font-family="monospace" font-size="12" fill="#333"`));
el.push(line(lx, ly + 22, lx + 34, ly + 22, `stroke="#8a94a6" stroke-width="1.6" stroke-dasharray="7 5"`));
el.push(txt(lx + 42, ly + 26, "3-segment polyline", `font-family="monospace" font-size="12" fill="#333"`));
el.push(`<circle cx="${lx + 17}" cy="${ly + 46}" r="6.5" fill="white" stroke="#222" stroke-width="2"/>`);
el.push(txt(lx + 32, ly + 50, "pile (hollow, curve through center)", `font-family="monospace" font-size="12" fill="#333"`));
el.push(line(lx, ly + 70, lx + 34, ly + 70, `stroke="#d1495b" stroke-width="2"`));
el.push(txt(lx + 42, ly + 74, "deviation bar", `font-family="monospace" font-size="12" fill="#333"`));

const svg =
`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="monospace">
<rect width="${W}" height="${H}" fill="white"/>
${el.join("\n")}
</svg>`;
writeFileSync(new URL("./diagram.svg", import.meta.url), svg);
console.log("wrote analysis/diagram.svg");
