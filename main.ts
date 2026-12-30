import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Procedural vector-style cartoon renderer. Plain JS syntax only (Node type stripping).
// Renders at 2x supersampling into a Uint8Array RGB buffer and downsamples to 1024x1024.

const OUT_W = 1024;
const OUT_H = 1024;
const SS = 2;
const W = OUT_W * SS;
const H = OUT_H * SS;
const buf = new Uint8Array(W * H * 3);

const INK = '#2B2228';
const TEAL_DARK = '#226E6B';
const TEAL_MID = '#2F9490';
const TEAL_BASE = '#3AA69F';
const TEAL_LIGHT = '#58BEB6';
const TEAL_HI = '#7AD0C8';
const WOOD = '#B8743E';
const WOOD_DARK = '#8E532B';
const WOOD_LIGHT = '#D9995C';
const FOAM = '#FFFDF4';
const FOAM_SHADE = '#E9DFC9';
const FUR = '#F59E3D';
const FUR_DARK = '#D9741E';
const FUR_SHADE = '#E58428';
const CREAM = '#FFF2D9';
const PINK = '#F5888E';

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function blendHex(hex, targetHex, t) {
  const a = hexToRgb(hex);
  const b = hexToRgb(targetHex);
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

function putPx(x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const idx = (y * W + x) * 3;
  if (a >= 1) {
    buf[idx] = r;
    buf[idx + 1] = g;
    buf[idx + 2] = b;
  } else {
    const ia = 1 - a;
    buf[idx] = (buf[idx] * ia + r * a) | 0;
    buf[idx + 1] = (buf[idx + 1] * ia + g * a) | 0;
    buf[idx + 2] = (buf[idx + 2] * ia + b * a) | 0;
  }
}

function fillRect(x0, y0, x1, y1, color) {
  const [r, g, b] = hexToRgb(color);
  const xa = Math.max(0, Math.floor(x0 * SS));
  const xb = Math.min(W, Math.ceil(x1 * SS));
  const ya = Math.max(0, Math.floor(y0 * SS));
  const yb = Math.min(H, Math.ceil(y1 * SS));
  for (let y = ya; y < yb; y++) {
    for (let x = xa; x < xb; x++) {
      const i = (y * W + x) * 3;
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
    }
  }
}

function softEllipse(cx, cy, rx, ry, color, maxAlpha) {
  const [r, g, b] = hexToRgb(color);
  const cxD = cx * SS, cyD = cy * SS, rxD = rx * SS, ryD = ry * SS;
  const xa = Math.max(0, Math.floor(cxD - rxD));
  const xb = Math.min(W - 1, Math.ceil(cxD + rxD));
  const ya = Math.max(0, Math.floor(cyD - ryD));
  const yb = Math.min(H - 1, Math.ceil(cyD + ryD));
  for (let y = ya; y <= yb; y++) {
    const dy = (y + 0.5 - cyD) / ryD;
    for (let x = xa; x <= xb; x++) {
      const dx = (x + 0.5 - cxD) / rxD;
      const d2 = dx * dx + dy * dy;
      if (d2 < 1) {
        const t = 1 - d2;
        putPx(x, y, r, g, b, maxAlpha * t * t);
      }
    }
  }
}

function fillPoly(pts, color) {
  const [r, g, b] = hexToRgb(color);
  const n = pts.length / 2;
  if (n < 3) return;
  const px = new Float64Array(n);
  const py = new Float64Array(n);
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    px[i] = pts[2 * i] * SS;
    py[i] = pts[2 * i + 1] * SS;
    if (py[i] < minY) minY = py[i];
    if (py[i] > maxY) maxY = py[i];
  }
  const ya = Math.max(0, Math.floor(minY));
  const yb = Math.min(H - 1, Math.ceil(maxY));
  const xs = new Float64Array(n);
  for (let y = ya; y <= yb; y++) {
    const sy = y + 0.5;
    let count = 0;
    let j = n - 1;
    for (let i = 0; i < n; i++) {
      const yi = py[i], yj = py[j];
      if ((yi > sy) !== (yj > sy)) {
        xs[count++] = px[i] + ((sy - yi) * (px[j] - px[i])) / (yj - yi);
      }
      j = i;
    }
    if (count < 2) continue;
    // Insertion sort (intersection lists are tiny).
    for (let a = 1; a < count; a++) {
      const v = xs[a];
      let bIdx = a - 1;
      while (bIdx >= 0 && xs[bIdx] > v) {
        xs[bIdx + 1] = xs[bIdx];
        bIdx--;
      }
      xs[bIdx + 1] = v;
    }
    for (let k = 0; k + 1 < count; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k] - 0.5));
      const xb = Math.min(W - 1, Math.floor(xs[k + 1] - 0.5));
      for (let x = xa; x <= xb; x++) {
        const idx = (y * W + x) * 3;
        buf[idx] = r;
        buf[idx + 1] = g;
        buf[idx + 2] = b;
      }
    }
  }
}

function drawCapsule(x0, y0, x1, y1, rad, r, g, b, alpha) {
  const ax = x0 * SS, ay = y0 * SS, bx = x1 * SS, by = y1 * SS;
  const rr = rad * SS;
  const minX = Math.max(0, Math.floor(Math.min(ax, bx) - rr - 1));
  const maxX = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + rr + 1));
  const minY = Math.max(0, Math.floor(Math.min(ay, by) - rr - 1));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(ay, by) + rr + 1));
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const rOut = rr + 0.55;
  const rIn = rr - 0.55;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5 - ay;
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5 - ax;
      let t = len2 > 0 ? (px * dx + py * dy) / len2 : 0;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const ex = px - t * dx, ey = py - t * dy;
      const dist = Math.sqrt(ex * ex + ey * ey);
      if (dist <= rOut) {
        let cov = 1;
        if (dist > rIn) cov = (rOut - dist) / 1.1;
        putPx(x, y, r, g, b, alpha * cov);
      }
    }
  }
}

function strokePoly(pts, width, color, closed) {
  const [r, g, b] = hexToRgb(color);
  const n = pts.length / 2;
  if (n < 2) return;
  const rad = width / 2;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const j = (i + 1) % n;
    drawCapsule(pts[2 * i], pts[2 * i + 1], pts[2 * j], pts[2 * j + 1], rad, r, g, b, 1);
  }
}

function shape(pts, fill, stroke, lw) {
  if (fill) fillPoly(pts, fill);
  if (stroke && lw > 0) strokePoly(pts, lw, stroke, true);
}

function thickCurve(pts, width, color, outlineColor, outlineExtra) {
  if (outlineColor) strokePoly(pts, width + outlineExtra * 2, outlineColor, false);
  strokePoly(pts, width, color, false);
}

function ellipsePts(cx, cy, rx, ry, rotDeg, n) {
  const steps = n || 64;
  const out = [];
  const a = (rotDeg || 0) * Math.PI / 180;
  const ca = Math.cos(a), sa = Math.sin(a);
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = Math.cos(t) * rx, y = Math.sin(t) * ry;
    out.push(cx + x * ca - y * sa, cy + x * sa + y * ca);
  }
  return out;
}

function ellipse(cx, cy, rx, ry, rot, fill, stroke, lw) {
  shape(ellipsePts(cx, cy, rx, ry, rot, 64), fill, stroke, lw);
}

function roundRectPts(x, y, w, h, r) {
  const pts = [];
  const corners = [
    [x + w - r, y + r, -Math.PI / 2, 0],
    [x + w - r, y + h - r, 0, Math.PI / 2],
    [x + r, y + h - r, Math.PI / 2, Math.PI],
    [x + r, y + r, Math.PI, Math.PI * 1.5],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    for (let i = 0; i <= 10; i++) {
      const a = a0 + ((a1 - a0) * i) / 10;
      pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
  }
  return pts;
}

function roundRect(x, y, w, h, r, fill, stroke, lw) {
  shape(roundRectPts(x, y, w, h, r), fill, stroke, lw);
}

function rotPts(pts, cx, cy, deg) {
  const a = (deg * Math.PI) / 180;
  const ca = Math.cos(a), sa = Math.sin(a);
  const out = new Array(pts.length);
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i], y = pts[i + 1];
    out[i] = cx + x * ca - y * sa;
    out[i + 1] = cy + x * sa + y * ca;
  }
  return out;
}

function localRoundRect(cx, cy, w, h, r, deg) {
  // rotPts rotates local coordinates about the origin and translates by (cx, cy).
  const pts = roundRectPts(-w / 2, -h / 2, w, h, r);
  return rotPts(pts, cx, cy, deg);
}

// Path builder using cubic/quadratic beziers flattened to polylines.
function makePath(x, y) {
  return { pts: [x, y], x, y };
}
function pLine(p, x, y) {
  p.pts.push(x, y);
  p.x = x;
  p.y = y;
  return p;
}
function pQuad(p, cx, cy, x, y, steps) {
  const s = steps || 18;
  const x0 = p.x, y0 = p.y;
  for (let i = 1; i <= s; i++) {
    const t = i / s, u = 1 - t;
    p.pts.push(u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y);
  }
  p.x = x;
  p.y = y;
  return p;
}
function pCubic(p, c1x, c1y, c2x, c2y, x, y, steps) {
  const s = steps || 22;
  const x0 = p.x, y0 = p.y;
  for (let i = 1; i <= s; i++) {
    const t = i / s, u = 1 - t;
    p.pts.push(
      u * u * u * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x,
      u * u * u * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y
    );
  }
  p.x = x;
  p.y = y;
  return p;
}

// Cloud-like scalloped puff: union outline via outer circles then inner circles.
function puff(cx, cy, s, rot) {
  const blobs = [
    [0, 0, 18],
    [-15, 4, 13],
    [15, 3, 14],
    [-6, -13, 12],
    [9, -12, 12],
    [1, 11, 13],
  ];
  const outline = [];
  const inner = [];
  for (const [bx, by, br] of blobs) {
    outline.push([bx * s, by * s, br * s]);
  }
  const a = ((rot || 0) * Math.PI) / 180;
  const ca = Math.cos(a), sa = Math.sin(a);
  for (const [bx, by, br] of outline) {
    const wx = cx + bx * ca - by * sa;
    const wy = cy + bx * sa + by * ca;
    ellipse(wx, wy, br + 3.2, br + 3.2, 0, INK, null, 0);
  }
  for (const [bx, by, br] of outline) {
    const wx = cx + bx * ca - by * sa;
    const wy = cy + bx * sa + by * ca;
    ellipse(wx, wy, br, br, 0, FOAM, null, 0);
    inner.push([wx, wy, br]);
  }
  // Warm shading along bottom inside of puff (drawn inside contours).
  ellipse(cx - 2 * s * ca, cy + 7 * s, 13 * s, 8 * s, rot || 0, FOAM_SHADE, null, 0);
  ellipse(cx - 3 * s * ca, cy + 4 * s, 12 * s, 8 * s, rot || 0, FOAM, null, 0);
  // Re-stroke inner union cleanly so shading never pokes outside: redraw inner circles top part.
}

// Soft fluffy fur clump using union-circle outline (no spiky leaf shapes).
function furTuft(x, y, scale, deg, color) {
  const s = scale;
  const blobs = [[0, 0, 8.5], [-7, 2, 6.2], [7, -1, 6.5], [-1, -6, 6]];
  const a = (deg * Math.PI) / 180;
  const ca = Math.cos(a), sa = Math.sin(a);
  const col = color || FUR;
  for (const [bx, by, br] of blobs) {
    const wx = x + (bx * ca - by * sa) * s;
    const wy = y + (bx * sa + by * ca) * s;
    ellipse(wx, wy, br * s + 2.2, br * s + 2.2, 0, INK, null, 0);
  }
  for (const [bx, by, br] of blobs) {
    const wx = x + (bx * ca - by * sa) * s;
    const wy = y + (bx * sa + by * ca) * s;
    ellipse(wx, wy, br * s, br * s, 0, col, null, 0);
  }
  ellipse(x - 1.5 * s, y - 2 * s, 4 * s, 3.2 * s, 0, '#FFC26B', null, 0);
}

// Loose curved shed hair strand (S-curve with rounded caps).
function hairStrand(x, y, scale, deg) {
  const local = [ -18, 2, -8, -5, 4, 5, 18, -2 ];
  const a = (deg * Math.PI) / 180;
  const ca = Math.cos(a), sa = Math.sin(a);
  const pts = [];
  // Smooth curve through the control points with quadratics.
  for (let i = 0; i < local.length - 2; i += 2) {
    const x0 = local[i], y0 = local[i + 1];
    const cx = local[i + 2], cy = local[i + 3];
    const ex = (cx + local[i + 4]) * 0.5, ey = (cy + local[i + 5]) * 0.5;
    for (let k = 0; k < 8; k++) {
      const t = k / 8, u = 1 - t;
      const px = i === 0 ? (u * u * x0 + 2 * u * t * cx + t * t * ex) : (u * u * ((local[i - 2] + x0) * 0.5) + 2 * u * t * cx + t * t * ex);
      const py = i === 0 ? (u * u * y0 + 2 * u * t * cy + t * t * ey) : (u * u * ((local[i - 1] + y0) * 0.5) + 2 * u * t * cy + t * t * ey);
      pts.push(x + (px * ca - py * sa) * scale, y + (px * sa + py * ca) * scale);
    }
  }
  thickCurve(pts, 3.2 * scale + 1, FUR_DARK, '#8A4414', 0.7);
}

// Clean tapered claw slit (pointed ends, slightly curved) with frayed pale fabric edge.
function clawSlit(x0, y0, x1, y1, maxWidth) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const left = [], right = [], lip = [];
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w = maxWidth * Math.pow(Math.sin(Math.PI * t), 0.75);
    const bend = Math.sin(Math.PI * t) * len * 0.04;
    const cx = x0 + dx * t + nx * bend, cy = y0 + dy * t + ny * bend;
    left.push(cx + nx * w * 0.5, cy + ny * w * 0.5);
    right.unshift(cx - nx * w * 0.5, cy - ny * w * 0.5);
    if (i >= 2 && i <= steps - 2) lip.push(cx + nx * (w * 0.5 + 2.2), cy + ny * (w * 0.5 + 2.2));
  }
  shape(left.concat(right), '#133638', null, 0);
  strokePoly(lip, 2.3, '#A9E2DA', false);
}

function clawSlitGroup(x, y, angleDeg, spacing, length, count, width) {
  const a = (angleDeg * Math.PI) / 180;
  // Perpendicular offset for parallel slits.
  const px = -Math.sin(a), py = Math.cos(a);
  for (let i = 0; i < count; i++) {
    const off = (i - (count - 1) / 2) * spacing;
    const sx = x + px * off, sy = y + py * off;
    clawSlit(sx, sy, sx + Math.cos(a) * length, sy + Math.sin(a) * length, width);
  }
}

// All geometry uses fixed coordinates: no randomness, clocks, or external inputs.

function drawBackground() {
  // Warm cream wall with subtle vertical warmth gradient bands.
  fillRect(0, 0, 1024, 692, '#F5E7D0');
  for (let y = 0; y < 692; y += 4) {
    const t = y / 692;
    fillRect(0, y, 1024, y + 4, blendHex('#F9EEDC', '#EAD5B6', t));
  }
  // Soft sunlight wash on upper right behind the cat for clean silhouette separation.
  softEllipse(835, 510, 290, 300, '#FFF8E8', 0.55);
  // Gentle sunbeam polygon on wall.
  shape([560, 0, 760, 0, 1024, 430, 1024, 640, 900, 640], blendHex('#F3E4CA', '#FFF7E4', 0.55), null, 0);

  // Picture frame on wall (no text, simple abstract shapes).
  roundRect(128, 66, 168, 204, 8, '#B77B48', INK, 5.5);
  roundRect(142, 80, 140, 176, 4, '#FFF8EA', WOOD_DARK, 2.5);
  ellipse(212, 138, 32, 32, 0, '#D97552', null, 0);
  shape([168, 236, 168, 192, 256, 192, 256, 236], '#7FA69B', null, 0);
  pQuadPathFill(168, 192, 212, 152, 256, 192, '#7FA69B');

  // Baseboard and trim.
  fillRect(0, 648, 1024, 12, '#FBF1DF');
  fillRect(0, 660, 1024, 32, '#E7CFAC');
  fillRect(0, 682, 1024, 10, '#D8BC95');
  strokePoly([0, 648, 1024, 648], 4.5, INK, false);
  strokePoly([0, 660, 1024, 660], 2.5, '#C9AC84', false);
  strokePoly([0, 692, 1024, 692], 5, INK, false);

  // Warm oak wood floor.
  fillRect(0, 694, 1024, 330, '#D8A269');
  for (let y = 694; y < 1024; y += 3) {
    const t = (y - 694) / 330;
    fillRect(0, y, 1024, y + 3, blendHex('#DEA970', '#C98F55', t));
  }
  // Floor plank seams.
  for (const y of [748, 814, 888, 968]) {
    strokePoly([-10, y, 1034, y], 2.5, '#BE864E', false);
  }
  const joints = [
    [120, 694, 748], [560, 694, 748], [880, 694, 748],
    [340, 748, 814], [760, 748, 814], [60, 814, 888], [490, 814, 888], [940, 814, 888],
    [240, 888, 968], [700, 888, 968],
  ];
  for (const [x, y0, y1] of joints) {
    strokePoly([x, y0, x, y1], 2.5, '#BE864E', false);
  }

  // Cozy rug: deep dusty terracotta-red with cream woven border for strong foam/cat contrast.
  const rugOuter = localRoundRect(505, 862, 930, 244, 100, -1.5);
  shape(rugOuter, '#B85245', INK, 6);
  const rugBorder = localRoundRect(505, 862, 884, 204, 82, -1.5);
  shape(rugBorder, '#EBD4B0', null, 0);
  const rugInner = localRoundRect(505, 862, 854, 176, 72, -1.5);
  shape(rugInner, '#C65E4E', null, 0);
  const rugLine = localRoundRect(505, 862, 834, 158, 64, -1.5);
  shape(rugLine, null, '#A8493E', 3);
}

function drawFurPawPrint(x, y, deg, scale) {
  // Recessed paw-shaped dent in teal fabric with a soft layer of shed ginger fur inside
  // (no hard ink sticker outline, so it reads as fur/dent rather than a flower sticker).
  const s = scale;
  const toes = [[-13, -11, 5.4], [-4.5, -16, 5.6], [5, -16, 5.6], [13.5, -10.5, 5.4]];
  const a = (deg * Math.PI) / 180;
  const ca = Math.cos(a), sa = Math.sin(a);
  const stamp = (col, scaleMul) => {
    ellipse(x, y + 3 * s, 13.5 * s * scaleMul, 10.5 * s * scaleMul, deg, col, null, 0);
    for (const [bx, by, r] of toes) {
      const wx = x + (bx * ca - by * sa) * s * scaleMul;
      const wy = y + (bx * sa + by * ca) * s * scaleMul;
      ellipse(wx, wy, (r + 2.2) * s * scaleMul, (r + 2.2) * s * scaleMul, 0, col, null, 0);
    }
  };
  stamp('#1F706C', 1.05);
  stamp('#E8933B', 0.86);
}

function pQuadPathFill(x0, y0, cx, cy, x1, y1, color) {
  const p = makePath(x0, y0);
  pQuad(p, cx, cy, x1, y1, 20);
  pLine(p, x0, y0);
  fillPoly(p.pts, color);
}

function drawSofa() {
  // Ground shadow beneath sofa.
  softEllipse(372, 792, 355, 52, '#4A2E28', 0.38);

  // Wooden legs (mid-century tapered).
  const legs = [
    [104, 726, 142, 726, 132, 812, 102, 812],
    [588, 726, 626, 726, 632, 812, 602, 812],
  ];
  for (const l of legs) {
    shape(l, WOOD_DARK, INK, 6);
    shape([l[0] + 8, l[1] + 8, l[0] + 18, l[1] + 8, l[6] + 8, l[7] - 8, l[6], l[7] - 8], WOOD_LIGHT, null, 0);
  }

  // Left arm wooden outer frame (partially visible at far left).
  roundRect(36, 462, 86, 290, 26, WOOD, INK, 6);
  roundRect(42, 452, 92, 44, 20, WOOD_LIGHT, INK, 5.5);

  // Backrest shell.
  roundRect(92, 246, 556, 368, 44, TEAL_MID, INK, 7);
  roundRect(104, 258, 532, 44, 22, TEAL_LIGHT, null, 0);

  // Left back cushion (intact).
  roundRect(120, 272, 248, 266, 32, TEAL_BASE, INK, 6);
  roundRect(136, 284, 216, 34, 16, TEAL_LIGHT, null, 0);
  // Subtle fabric shading on right edge.
  roundRect(336, 306, 22, 214, 11, TEAL_MID, null, 0);

  // Right back cushion: slightly askew, slashed and leaking fluff.
  const rb = localRoundRect(514, 406, 246, 264, 32, 4);
  shape(rb, TEAL_BASE, null, 0);
  // Cel highlight inset on tilted back cushion.
  shape(localRoundRect(502, 302, 196, 32, 15, 4), TEAL_LIGHT, null, 0);
  shape(localRoundRect(602, 418, 24, 200, 12, 4), TEAL_DARK, null, 0);
  shape(rb, null, INK, 6);

  // Four parallel claw slashes on right back cushion (clean tapered slits + loose threads + foam peek).
  clawSlitGroup(522, 352, 112, 32, 116, 4, 11);
  strokePoly([486, 392, 474, 398, 480, 406], 2, '#D6F0EA', false);
  strokePoly([536, 420, 548, 428, 542, 436], 2, '#D6F0EA', false);
  // Tiny cream batting peeking from one slit seam.
  ellipse(498, 398, 8, 5, -35, FOAM, INK, 2);
  ellipse(536, 446, 6, 4, -30, FOAM, INK, 2);
  // Leaking fluff from back cushion bottom seam.
  puff(488, 526, 0.85, 10);
  puff(546, 530, 0.7, -14);

  // Sofa seat deck / front body.
  roundRect(68, 578, 590, 180, 30, TEAL_MID, INK, 7);
  fillRect(88, 706, 638, 36, TEAL_DARK);
  roundRect(68, 578, 590, 180, 30, null, INK, 7);
  strokePoly([92, 700, 634, 700], 4, '#1D5D5A', false);

  // Left seat cushion: sunken dent, shed ginger fur clumps, and incriminating paw prints in fur.
  roundRect(136, 522, 250, 112, 26, TEAL_BASE, INK, 6);
  roundRect(152, 530, 218, 22, 11, TEAL_LIGHT, null, 0);
  // Depressed cat-shaped dent shading oval + fabric crease ticks.
  ellipse(244, 580, 84, 28, -2, '#26807B', null, 0);
  ellipse(244, 576, 70, 21, -2, '#2E918B', null, 0);
  strokePoly([152, 568, 170, 574, 164, 580], 2.6, '#1F6D69', false);
  strokePoly([320, 574, 338, 566, 344, 572], 2.6, '#1F6D69', false);
  strokePoly([196, 604, 214, 600], 2.4, '#1F6D69', false);
  // Paw prints pressed into ginger fur on the cushion (pad + 4 toe beans per print).
  drawFurPawPrint(204, 578, -10, 0.85);
  drawFurPawPrint(268, 586, 8, 0.88);
  drawFurPawPrint(330, 574, -6, 0.8);
  furTuft(170, 596, 0.8, 20, FUR);
  furTuft(296, 556, 0.7, -15, FUR);
  hairStrand(236, 548, 0.65, 15);
  hairStrand(352, 602, 0.6, -25);

  // Right seat cushion: catastrophically shredded, sagging, ripped open.
  const rc = makePath(388, 530);
  pCubic(rc, 420, 512, 560, 512, 622, 528);
  pQuad(rc, 634, 548, 628, 590);
  pQuad(rc, 624, 634, 592, 640);
  pLine(rc, 398, 638);
  pQuad(rc, 376, 634, 380, 596);
  pQuad(rc, 378, 552, 388, 530);
  shape(rc.pts, TEAL_BASE, null, 0);
  // Cushion top highlight (broken around damage).
  shape(localRoundRect(446, 534, 86, 16, 8, 0), TEAL_LIGHT, null, 0);
  shape(localRoundRect(604, 546, 26, 70, 12, 0), TEAL_DARK, null, 0);

  // Gaping dark rip cavity with jagged edges (wide and dramatic against pale foam).
  const hole = [
    392, 562, 414, 542, 434, 554, 456, 534, 480, 550, 506, 532, 532, 550,
    556, 536, 580, 554, 604, 546, 612, 572, 602, 590, 610, 608, 584, 626,
    556, 616, 530, 632, 502, 620, 476, 634, 448, 620, 420, 628, 400, 608, 384, 594,
  ];
  shape(hole, '#112E30', INK, 6);

  // Torn fabric flaps curling outward with jagged triangular bite marks.
  const flapL = [378, 538, 424, 548, 410, 560, 424, 570, 404, 582, 416, 594, 376, 596];
  shape(flapL, TEAL_MID, INK, 5.5);
  shape([[384, 546, 414, 552, 396, 560]], TEAL_LIGHT, null, 0);
  const flapR = [626, 534, 584, 546, 598, 558, 582, 568, 604, 580, 590, 594, 630, 600];
  shape(flapR, TEAL_MID, INK, 5.5);

  // Big billowing foam clusters puffing UP out of the rip against dark teal fabric.
  puff(446, 552, 1.02, -10);
  puff(520, 548, 1.18, 8);
  puff(578, 566, 0.96, -14);
  puff(478, 518, 0.9, 14);
  puff(548, 516, 0.86, -18);
  puff(416, 584, 0.8, 20);
  puff(512, 590, 0.95, -6);

  // Additional 4 parallel diagonal claw slashes on left of the ruined cushion.
  clawSlitGroup(410, 544, 112, 12, 38, 4, 6.5);

  // Right armrest: teal support with big wooden top rail and wooden front panel facing the cat.
  roundRect(574, 494, 104, 248, 20, TEAL_MID, INK, 6);
  // Wooden outer side panel with bold scratch gouges.
  roundRect(592, 508, 86, 222, 16, WOOD, INK, 6);
  roundRect(602, 518, 14, 200, 7, WOOD_LIGHT, null, 0);
  // One bold raking set of 4 long diagonal claw gouges + a staggered smaller cluster on wooden side panel.
  for (let i = 0; i < 4; i++) {
    const gx = 628 + i * 12;
    const lenScale = [1.0, 0.88, 1.06, 0.8][i];
    const gpts = [gx + 16, 528 + i * 4, gx + 4, 528 + 44 * lenScale + i * 4, gx - 14, 528 + 86 * lenScale + i * 4];
    thickCurve(gpts, 9, '#5A3219', null, 0);
    thickCurve(gpts, 4.8, '#FFE4B8', null, 0);
  }
  for (let i = 0; i < 3; i++) {
    const gx = 634 + i * 11;
    const gpts = [gx + 10, 644 + i * 5, gx - 4, 680 + i * 5];
    thickCurve(gpts, 7, '#5A3219', null, 0);
    thickCurve(gpts, 3.6, '#FFE4B8', null, 0);
  }
  // Flying wood splinters and curled wood shavings near gouges.
  shape([606, 558, 592, 546, 608, 564], '#FFE4B8', '#5A3219', 2);
  shape([672, 602, 688, 590, 678, 608], '#FFE4B8', '#5A3219', 2);
  shape([600, 642, 588, 636, 598, 650], '#FFE4B8', '#5A3219', 2);
  ellipse(690, 636, 6, 3.5, -30, '#F3C98E', WOOD_DARK, 1.8);

  // Wooden top arm cap (facing cat) also clawed.
  roundRect(560, 448, 136, 50, 22, WOOD, INK, 6);
  roundRect(574, 455, 108, 13, 6, WOOD_LIGHT, null, 0);
  for (let i = 0; i < 4; i++) {
    const gx = 626 + i * 15;
    thickCurve([gx, 456, gx - 12, 487], 5.5, WOOD_DARK, null, 0);
    thickCurve([gx, 457, gx - 12, 486], 2.8, '#F8D8A8', null, 0);
  }
  // Tiny flying foam crumbs around the exploded seat cushion.
  for (const [fx, fy, fr] of [[372, 502, 6], [434, 466, 7], [612, 492, 5], [398, 646, 6], [556, 650, 5]]) {
    ellipse(fx, fy, fr, fr * 0.85, 0, FOAM, INK, 2.2);
  }
}

function drawFloorChaos() {
  // Toppled seat cushion on the rug (in front of sofa, tilted, ripped open).
  softEllipse(382, 868, 178, 42, '#3E2224', 0.38);
  const deg = -13;
  const cx = 372, cy = 832;
  shape(localRoundRect(cx, cy, 284, 124, 30, deg), TEAL_BASE, null, 0);
  shape(localRoundRect(cx - 4, cy - 38, 234, 26, 13, deg), TEAL_LIGHT, null, 0);
  shape(localRoundRect(cx, cy + 42, 238, 22, 10, deg), TEAL_DARK, null, 0);
  shape(localRoundRect(cx, cy, 284, 124, 30, deg), null, INK, 6.5);
  // Piping seam on toppled cushion.
  shape(localRoundRect(cx, cy, 262, 102, 22, deg), null, '#237774', 2.5);

  // Gash on toppled cushion with jagged teal lips and foam bursting out.
  const gashLocal = [
    -74, -10, -50, -26, -28, -12, -4, -28, 20, -10, 46, -24, 76, -4,
    62, 18, 36, 14, 12, 30, -16, 16, -42, 28, -66, 12,
  ];
  const gashPts = rotPts(gashLocal, cx, cy, deg);
  shape(gashPts, '#143839', INK, 4.5);
  puff(cx - 36, cy - 12, 0.95, deg - 10);
  puff(cx + 14, cy - 16, 1.1, deg + 8);
  puff(cx + 58, cy - 2, 0.8, deg + 18);
  // Foam blobs that have tumbled out onto the rug around the cushion.
  puff(cx - 96, cy + 56, 0.72, 24);
  puff(cx + 96, cy + 58, 0.78, -18);
  puff(cx + 42, cy + 78, 0.6, 30);

  // Claw slashes on toppled cushion right end, clear of the foam burst.
  for (let i = 0; i < 4; i++) {
    const lx = 86 + i * 11, ly = -34;
    const a = (deg * Math.PI) / 180;
    const sx = cx + lx * Math.cos(a) - ly * Math.sin(a);
    const sy = cy + lx * Math.sin(a) + ly * Math.cos(a);
    const ex = lx - 14, ey = ly + 58;
    const wx = cx + ex * Math.cos(a) - ey * Math.sin(a);
    const wy = cy + ex * Math.sin(a) + ey * Math.cos(a);
    clawSlit(sx, sy, wx, wy, 7.5);
  }
  // Torn teal fabric lip peeking under toppled cushion foam.
  shape([[282, 792, 316, 780, 308, 802, 334, 796, 322, 816]], TEAL_MID, INK, 4);

  // Loose fur clumps and shed hair strands scattered on the rug and sofa.
  const tufts = [
    [256, 504, 0.9, 20], [322, 612, 0.75, -30], [446, 484, 0.8, 12],
    [232, 930, 1.05, -15], [544, 936, 0.95, 40], [604, 856, 0.85, -50],
    [472, 958, 0.85, 12], [332, 748, 0.8, 75],
  ];
  for (const [x, y, s, r] of tufts) furTuft(x, y, s, r, FUR);
  const hairs = [
    [292, 622, 0.8, -15], [356, 500, 0.7, 30], [574, 884, 0.85, 60],
    [290, 900, 0.9, -40], [508, 972, 0.75, 12], [636, 776, 0.75, 95],
    [426, 740, 0.7, -10], [188, 862, 0.8, 35],
  ];
  for (const [x, y, s, r] of hairs) hairStrand(x, y, s, r);

  // Drifting foam tufts in mid-air between wreckage and cat (with tiny motion arcs).
  puff(668, 392, 0.64, 18);
  puff(708, 318, 0.46, -22);
  puff(592, 272, 0.44, -12);
  strokePoly([648, 378, 640, 392, 644, 404], 2.6, '#BFA98A', false);
  strokePoly([730, 304, 738, 318, 734, 330], 2.4, '#BFA98A', false);
  // Floating shed hair strands drifting in air.
  hairStrand(694, 340, 0.72, -28);
  hairStrand(646, 470, 0.66, 38);
  hairStrand(624, 590, 0.62, 12);

  // Knocked-over TV remote (plain shapes only, zero text/numbers).
  softEllipse(654, 950, 62, 16, '#3E2224', 0.3);
  const rdeg = 24;
  const rcx = 652, rcy = 938;
  shape(localRoundRect(rcx, rcy, 44, 112, 12, rdeg), '#3A3B45', INK, 5);
  shape(localRoundRect(rcx - 2, rcy - 40, 32, 14, 5, rdeg), '#555866', null, 0);
  const btnOffsets = [[-8, -22, '#E05B4F'], [8, -22, '#5BAE8A'], [-8, -4, '#D9D4C8'], [8, -4, '#D9D4C8'], [-8, 14, '#D9D4C8'], [8, 14, '#D9D4C8'], [0, 32, '#E0A64B']];
  for (const [bx, by, bc] of btnOffsets) {
    const a = (rdeg * Math.PI) / 180;
    const wx = rcx + bx * Math.cos(a) - by * Math.sin(a);
    const wy = rcy + bx * Math.sin(a) + by * Math.cos(a);
    ellipse(wx, wy, 4.5, 4.5, 0, bc, INK, 1.6);
  }
}

function drawCat() {
  const cx = 830;
  // Ground contact shadow.
  softEllipse(cx, 884, 142, 30, '#3A2022', 0.45);

  // Tail curled politely around feet: draw base curve, then ring stripes, then redraw? Instead draw segments in order.
  const tailCurve = [];
  const tp = makePath(902, 822);
  pCubic(tp, 962, 830, 976, 894, 902, 898, 28);
  pCubic(tp, 856, 902, 792, 902, 768, 880, 24);
  const tpPts = tp.pts;
  thickCurve(tpPts, 34, FUR, INK, 5.5);
  // Tail rings: short perpendicular dark-orange bars well inside tail width.
  const nPts = tpPts.length / 2;
  const ringFrac = [0.08, 0.2, 0.33, 0.48, 0.63, 0.78, 0.9];
  for (const f of ringFrac) {
    const pi = Math.max(1, Math.min(nPts - 2, Math.round(f * (nPts - 1))));
    const i = pi * 2;
    const x = tpPts[i], y = tpPts[i + 1];
    const dx = tpPts[i + 2] - tpPts[i - 2], dy = tpPts[i + 3] - tpPts[i - 1];
    const l = Math.hypot(dx, dy) || 1;
    const nx = (-dy / l) * 10, ny = (dx / l) * 10;
    thickCurve([x - nx, y - ny, x + nx, y + ny], 7.5, FUR_DARK, null, 0);
  }

  // Ears (drawn behind head so bases tuck cleanly).
  const earL = makePath(730, 520);
  pQuad(earL, 724, 450, 746, 412);
  pQuad(earL, 790, 440, 814, 486);
  pLine(earL, 730, 520);
  shape(earL.pts, FUR, INK, 6.5);
  const earLIn = makePath(746, 500);
  pQuad(earLIn, 744, 456, 754, 438);
  pQuad(earLIn, 782, 456, 796, 484);
  shape(earLIn.pts, PINK, null, 0);

  const earR = makePath(846, 486);
  pQuad(earR, 872, 440, 916, 412);
  pQuad(earR, 938, 452, 930, 520);
  pLine(earR, 846, 486);
  shape(earR.pts, FUR, INK, 6.5);
  const earRIn = makePath(864, 484);
  pQuad(earRIn, 880, 456, 908, 438);
  pQuad(earRIn, 918, 458, 914, 500);
  shape(earRIn.pts, PINK, null, 0);

  // Sitting body (plump pear silhouette).
  const body = makePath(774, 646);
  pCubic(body, 746, 700, 730, 792, 744, 848);
  pQuad(body, 754, 872, 796, 872);
  pLine(body, 864, 872);
  pQuad(body, 908, 872, 916, 848);
  pCubic(body, 930, 792, 914, 700, 886, 646);
  pClose(body);
  shape(body.pts, FUR, null, 0);
  // Right-side cel shade on body (inset from outline).
  const bodyShade = makePath(874, 664);
  pCubic(bodyShade, 898, 716, 906, 800, 894, 850);
  pLine(bodyShade, 864, 856);
  pQuad(bodyShade, 884, 780, 874, 664);
  shape(bodyShade.pts, FUR_SHADE, null, 0);
  // Body tabby stripes on right flank.
  thickCurve([896, 736, 878, 744, 868, 742], 10, FUR_DARK, null, 0);
  thickCurve([904, 772, 882, 780, 872, 776], 10, FUR_DARK, null, 0);
  shape(body.pts, null, INK, 6.5);

  // Fluffy cream chest bib.
  const bib = makePath(784, 658);
  pCubic(bib, 772, 712, 784, 772, 830, 788);
  pCubic(bib, 876, 772, 888, 712, 876, 658);
  pQuad(bib, 830, 678, 784, 658);
  shape(bib.pts, CREAM, null, 0);

  // Front legs and neat white-tipped paws side by side.
  roundRect(786, 756, 40, 104, 18, FUR, INK, 5);
  roundRect(834, 756, 40, 104, 18, FUR, INK, 5);
  ellipse(805, 862, 25, 19, 0, CREAM, INK, 5);
  ellipse(855, 862, 25, 19, 0, CREAM, INK, 5);
  strokePoly([801, 858, 800, 869], 2.6, INK, false);
  strokePoly([851, 858, 850, 869], 2.6, INK, false);
  // Cute hind foot tips peeking beside body.
  ellipse(748, 858, 21, 15, -12, FUR, INK, 5);
  ellipse(912, 858, 21, 15, 12, FUR, INK, 5);

  // Head: big chubby rounded cat face with wide cheeks.
  const head = makePath(cx, 466);
  pCubic(head, 886, 466, 944, 502, 946, 574, 30);
  pCubic(head, 948, 636, 898, 674, cx, 676, 26);
  pCubic(head, 762, 674, 712, 636, 714, 574, 26);
  pCubic(head, 716, 502, 774, 466, cx, 466, 30);
  shape(head.pts, FUR, null, 0);
  // Subtle lower-cheek warm shading inside head contour.
  const cheekShade = makePath(726, 602);
  pCubic(cheekShade, 756, 660, 906, 666, 934, 604);
  pCubic(cheekShade, 918, 646, 744, 648, 726, 602);
  shape(cheekShade.pts, FUR_SHADE, null, 0);
  shape(head.pts, null, INK, 7);

  // Cream muzzle patch around nose/mouth.
  ellipse(812, 624, 29, 22, -6, CREAM, null, 0);
  ellipse(848, 624, 29, 22, 6, CREAM, null, 0);

  // Tabby forehead stripes and cheek stripes.
  thickCurve([808, 484, 811, 512], 9, FUR_DARK, null, 0);
  thickCurve([830, 480, 830, 516], 9, FUR_DARK, null, 0);
  thickCurve([852, 484, 849, 512], 9, FUR_DARK, null, 0);
  thickCurve([724, 568, 750, 574], 8, FUR_DARK, null, 0);
  thickCurve([728, 588, 752, 588], 8, FUR_DARK, null, 0);
  thickCurve([936, 568, 910, 574], 8, FUR_DARK, null, 0);
  thickCurve([932, 588, 908, 588], 8, FUR_DARK, null, 0);

  // Soft innocent pink blush.
  ellipse(756, 616, 20, 11, 0, '#F9A38E', null, 0);
  ellipse(904, 616, 20, 11, 0, '#F9A38E', null, 0);

  // HUGE wide innocent eyes staring straight at the viewer.
  for (const ex of [784, 876]) {
    ellipse(ex, 566, 32, 34, 0, INK, null, 0);
    ellipse(ex, 566, 27.5, 29.5, 0, '#FFFFFF', null, 0);
    ellipse(ex, 568, 22.5, 25, 0, '#241B22', null, 0);
    // Warm amber lower iris glow inside dark pupil.
    ellipse(ex, 578, 15, 9, 0, '#5B3B24', null, 0);
    ellipse(ex, 572, 17, 17, 0, '#241B22', null, 0);
    // Crisp white catchlights.
    ellipse(ex - 8, 556, 9, 9.5, 0, '#FFFFFF', null, 0);
    ellipse(ex + 8, 579, 4.5, 4.5, 0, '#FFFFFF', null, 0);
  }
  // Tiny raised "who, me?" eyebrows high above eyes.
  thickCurve([760, 524, 778, 517, 796, 519], 5.5, INK, null, 0);
  thickCurve([864, 519, 882, 517, 900, 524], 5.5, INK, null, 0);

  // Tiny pink nose and polite closed-mouth smile.
  const nose = [819, 599, 841, 599, 830, 613];
  shape(nose, PINK, INK, 3.8);
  thickCurve([830, 612, 830, 621], 4, INK, null, 0);
  const mL = makePath(830, 620);
  pQuad(mL, 820, 634, 807, 622, 14);
  strokePoly(mL.pts, 4.2, INK, false);
  const mR = makePath(830, 620);
  pQuad(mR, 840, 634, 853, 622, 14);
  strokePoly(mR.pts, 4.2, INK, false);

  // Crisp whiskers (3 per side, kept clear of sofa armrest on left).
  thickCurve([738, 604, 702, 600], 3.4, INK, null, 0);
  thickCurve([736, 617, 698, 620], 3.4, INK, null, 0);
  thickCurve([740, 630, 704, 638], 3.4, INK, null, 0);
  thickCurve([922, 604, 966, 598], 3.4, INK, null, 0);
  thickCurve([924, 617, 974, 620], 3.4, INK, null, 0);
  thickCurve([920, 630, 962, 640], 3.4, INK, null, 0);

  // The giveaway: a tuft of white sofa stuffing stuck on the cat's ear/head, plus a crumb beside its paw.
  puff(774, 464, 0.9, -24);
  ellipse(728, 890, 9, 7, 12, FOAM, INK, 2.6);
  ellipse(711, 898, 5, 4, 0, FOAM, INK, 2);
}

function pClose(p) {
  p.x = p.pts[0];
  p.y = p.pts[1];
}

function downsample() {
  const out = new Uint8Array(OUT_W * OUT_H * 3);
  for (let y = 0; y < OUT_H; y++) {
    const row0 = (2 * y) * W;
    const row1 = (2 * y + 1) * W;
    for (let x = 0; x < OUT_W; x++) {
      const i00 = (row0 + 2 * x) * 3;
      const i01 = i00 + 3;
      const i10 = (row1 + 2 * x) * 3;
      const i11 = i10 + 3;
      const o = (y * OUT_W + x) * 3;
      out[o] = (buf[i00] + buf[i01] + buf[i10] + buf[i11] + 2) >> 2;
      out[o + 1] = (buf[i00 + 1] + buf[i01 + 1] + buf[i10 + 1] + buf[i11 + 1] + 2) >> 2;
      out[o + 2] = (buf[i00 + 2] + buf[i01 + 2] + buf[i10 + 2] + buf[i11 + 2] + 2) >> 2;
    }
  }
  return out;
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = data.length;
  const out = new Uint8Array(12 + len);
  out[0] = (len >>> 24) & 255;
  out[1] = (len >>> 16) & 255;
  out[2] = (len >>> 8) & 255;
  out[3] = len & 255;
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + len));
  out[8 + len] = (crc >>> 24) & 255;
  out[9 + len] = (crc >>> 16) & 255;
  out[10 + len] = (crc >>> 8) & 255;
  out[11 + len] = crc & 255;
  return out;
}

function encodePng(rgb) {
  const stride = OUT_W * 3;
  const raw = new Uint8Array(OUT_H * (stride + 1));
  for (let y = 0; y < OUT_H; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(rgb.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  const ihdr = new Uint8Array(13);
  ihdr[0] = 0; ihdr[1] = 0; ihdr[2] = 4; ihdr[3] = 0; // 1024
  ihdr[4] = 0; ihdr[5] = 0; ihdr[6] = 4; ihdr[7] = 0; // 1024
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 2;  // RGB color type
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = pngChunk('IHDR', ihdr);
  const c2 = pngChunk('IDAT', compressed);
  const c3 = pngChunk('IEND', new Uint8Array(0));
  const png = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  let off = 0;
  for (const part of [sig, c1, c2, c3]) {
    png.set(part, off);
    off += part.length;
  }
  return png;
}

const t0 = Date.now();
drawBackground();
drawSofa();
drawFloorChaos();
drawCat();
const rgb = downsample();
const png = encodePng(rgb);
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'entry.png'), png);
const t1 = Date.now();
if (process.env.MAKEFUN_VERBOSE) {
  console.log(`Rendered ${OUT_W}x${OUT_H} PNG (${png.length} bytes) in ${t1 - t0} ms`);
}
