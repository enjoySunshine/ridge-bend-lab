import curveLinear from "../src/curve/linear.js";
import curveBasis from "../src/curve/basis.js";
import curveBasisOpen from "../src/curve/basisOpen.js";
import curveBundle from "../src/curve/bundle.js";
import curveCardinal from "../src/curve/cardinal.js";
import curveCardinalOpen from "../src/curve/cardinalOpen.js";
import curveCatmullRom from "../src/curve/catmullRom.js";
import curveCatmullRomOpen from "../src/curve/catmullRomOpen.js";
import {monotoneX as curveMonotoneX} from "../src/curve/monotone.js";
import curveNatural from "../src/curve/natural.js";
import {bumpX as curveBumpX} from "../src/curve/bump.js";

const points = [[0, 10], [20, 40], [40, 18], [70, 36]];
const targets = [10, 30, 55];
const expected = [30.625, 29, 23.625];

function makeContext() {
  const ctx = {
    segs: [],
    x0: 0, y0: 0,
    moveTo(x, y) { this.x0 = x; this.y0 = y; },
    lineTo(x, y) {
      this.segs.push({ type: "line", p0: [this.x0, this.y0], p3: [x, y] });
      this.x0 = x; this.y0 = y;
    },
    bezierCurveTo(x1, y1, x2, y2, x3, y3) {
      this.segs.push({ type: "cubic", p0: [this.x0, this.y0], p1: [x1, y1], p2: [x2, y2], p3: [x3, y3] });
      this.x0 = x3; this.y0 = y3;
    },
    closePath() {},
    arc() {}, rect() {}
  };
  return ctx;
}

function cubicAt(seg, t) {
  const mt = 1 - t;
  const x = mt ** 3 * seg.p0[0] + 3 * mt * mt * t * seg.p1[0] + 3 * mt * t * t * seg.p2[0] + t ** 3 * seg.p3[0];
  const y = mt ** 3 * seg.p0[1] + 3 * mt * mt * t * seg.p1[1] + 3 * mt * t * t * seg.p2[1] + t ** 3 * seg.p3[1];
  return [x, y];
}

function yAt(ctx, xTarget) {
  for (const seg of ctx.segs) {
    const xMin = Math.min(seg.p0[0], seg.p3[0]);
    const xMax = Math.max(seg.p0[0], seg.p3[0]);
    if (xTarget < xMin - 1e-9 || xTarget > xMax + 1e-9) continue;
    if (seg.type === "line") {
      const t = (xTarget - seg.p0[0]) / (seg.p3[0] - seg.p0[0]);
      return seg.p0[1] + t * (seg.p3[1] - seg.p0[1]);
    }
    let lo = 0, hi = 1;
    for (let i = 0; i < 80; i++) {
      const mid = (lo + hi) / 2;
      const [xm] = cubicAt(seg, mid);
      if (xm < xTarget) lo = mid; else hi = mid;
    }
    const t = (lo + hi) / 2;
    return cubicAt(seg, t)[1];
  }
  return NaN;
}

const curves = {
  curveLinear,
  curveBasis,
  curveBasisOpen,
  curveBundle: curveBundle.beta(0.85),
  curveCardinal,
  curveCardinal_t05: curveCardinal.tension(0.5),
  curveCatmullRom,
  curveCatmullRom_centripetal: curveCatmullRom.alpha(0.5),
  curveCatmullRomOpen,
  curveMonotoneX,
  curveNatural,
  curveBumpX
};

const header = "curve".padEnd(34) + "y(10)      y(30)      y(55)      passes all 4 piles?";
console.log(header);
console.log("-".repeat(header.length));
for (const [name, curve] of Object.entries(curves)) {
  const ctx = makeContext();
  const gen = curve(ctx);
  gen.lineStart();
  for (const [x, y] of points) gen.point(x, y);
  gen.lineEnd();
  const vals = targets.map(x => yAt(ctx, x));
  // check interpolation through the 4 knots
  const knotYs = points.map(([x]) => yAt(ctx, x));
  const interpolates = knotYs.every((y, i) => Math.abs(y - points[i][1]) < 1e-6);
  console.log(
    name.padEnd(34) +
    vals.map(v => (v === undefined ? NaN : v).toFixed(4).padStart(10)).join("") +
    "   " + (interpolates ? "yes" : "NO (" + knotYs.map(v => v.toFixed(3)).join(",") + ")")
  );
}
console.log("-".repeat(header.length));
console.log("expected".padEnd(34) + expected.map(v => v.toFixed(4).padStart(10)).join(""));
