// Deny Everything: an editorial cartoon drawn entirely in code.
// A golden retriever sits proudly in the middle of an exploded sofa
// cushion, white fluff everywhere, wearing unshakeable calm.
// Renders at 2x and box-downsamples to a 1024x1024 PNG at /output/entry.png.
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

const S = 1024, SS = 2, W = S * SS, H = S * SS;
const px = new Uint8Array(W * H * 3);

// Deterministic PRNG so every run is byte-identical.
let seed = 123456789;
function rnd() {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

type C = [number, number, number];
const INK: C = [38, 44, 54];
const WALL_TOP: C = [250, 238, 214], WALL_BOT: C = [243, 219, 178];
const FLOOR: C = [196, 138, 92], FLOOR_D: C = [172, 114, 72];
const TEAL: C = [23, 128, 122], TEAL_D: C = [14, 92, 90], TEAL_L: C = [52, 160, 150];
const GOLD: C = [232, 163, 61], GOLD_D: C = [201, 123, 38], CREAM: C = [248, 220, 165];
const FLUFF: C = [255, 253, 248], FLUFF_SH: C = [203, 214, 224];

function blend(x: number, y: number, c: C, a: number) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = px[i] + (c[0] - px[i]) * a;
  px[i + 1] = px[i + 1] + (c[1] - px[i + 1]) * a;
  px[i + 2] = px[i + 2] + (c[2] - px[i + 2]) * a;
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: C, a = 1) {
  cx *= SS; cy *= SS; rx *= SS; ry *= SS;
  const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(W - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(H - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    const dy = (y - cy) / ry;
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / rx;
      if (dx * dx + dy * dy <= 1) blend(x, y, c, a);
    }
  }
}
// Ellipse with a cartoon ink outline.
function oEllipse(cx: number, cy: number, rx: number, ry: number, c: C, ow = 5) {
  ellipse(cx, cy, rx + ow, ry + ow, INK);
  ellipse(cx, cy, rx, ry, c);
}
function poly(pts: [number, number][], c: C, a = 1) {
  const p = pts.map(([x, y]) => [x * SS, y * SS] as [number, number]);
  let minY = 1e9, maxY = -1e9;
  for (const [, y] of p) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  minY = Math.max(0, Math.floor(minY)); maxY = Math.min(H - 1, Math.ceil(maxY));
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, yi] = p[i], [xj, yj] = p[j];
      if ((yi > y) !== (yj > y)) xs.push(xi + ((y - yi) / (yj - yi)) * (xj - xi));
    }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.max(0, Math.ceil(xs[k])), x1 = Math.min(W - 1, Math.floor(xs[k + 1]));
      for (let x = x0; x <= x1; x++) blend(x, y, c, a);
    }
  }
}
function line(x1: number, y1: number, x2: number, y2: number, w: number, c: C, a = 1) {
  const steps = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 3));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    ellipse(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, w / 2, w / 2, c, a);
  }
}
function curve(x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, w: number, c: C, a = 1) {
  const steps = 42;
  let px0 = x1, py0 = y1;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    const x = u * u * x1 + 2 * u * t * cx + t * t * x2;
    const y = u * u * y1 + 2 * u * t * cy + t * t * y2;
    line(px0, py0, x, y, w, c, a);
    px0 = x; py0 = y;
  }
}
function rrect(x: number, y: number, w: number, h: number, r: number, c: C) {
  poly([[x + r, y], [x + w - r, y], [x + w, y + r], [x + w, y + h - r],
        [x + w - r, y + h], [x + r, y + h], [x, y + h - r], [x, y + r]], c);
  ellipse(x + r, y + r, r, r, c); ellipse(x + w - r, y + r, r, r, c);
  ellipse(x + r, y + h - r, r, r, c); ellipse(x + w - r, y + h - r, r, r, c);
}
function oRrect(x: number, y: number, w: number, h: number, r: number, c: C, ow = 5) {
  rrect(x - ow, y - ow, w + 2 * ow, h + 2 * ow, r + ow, INK);
  rrect(x, y, w, h, r, c);
}
// A puff of cushion stuffing: shadowed white lobes.
function fluff(cx: number, cy: number, s: number) {
  const lobes: [number, number, number][] = [];
  const n = 6 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + rnd() * 0.7;
    const d = s * (0.35 + rnd() * 0.4);
    lobes.push([cx + Math.cos(ang) * d, cy + Math.sin(ang) * d * 0.72, s * (0.42 + rnd() * 0.3)]);
  }
  lobes.push([cx, cy, s * 0.62]);
  for (const [x, y, r] of lobes) ellipse(x, y + r * 0.16, r, r * 0.86, FLUFF_SH);
  for (const [x, y, r] of lobes) ellipse(x, y, r, r * 0.86, FLUFF);
}
// Small flying fluff bit with motion arcs.
function flyFluff(cx: number, cy: number, s: number, dir: number) {
  curve(cx - dir * s * 2.6, cy + s * 0.9, cx - dir * s * 1.5, cy + s * 1.3, cx - dir * s * 0.8, cy + s * 0.5, 5, INK, 0.35);
  curve(cx - dir * s * 2.9, cy - s * 0.4, cx - dir * s * 1.7, cy - s * 0.1, cx - dir * s * 0.9, cy - s * 0.5, 5, INK, 0.28);
  fluff(cx, cy, s);
}

// ---------- room ----------
for (let y = 0; y < H; y++) {
  const t = y / H;
  const c: C = t < 0.78
    ? [WALL_TOP[0] + (WALL_BOT[0] - WALL_TOP[0]) * (t / 0.78),
       WALL_TOP[1] + (WALL_BOT[1] - WALL_TOP[1]) * (t / 0.78),
       WALL_TOP[2] + (WALL_BOT[2] - WALL_TOP[2]) * (t / 0.78)]
    : FLOOR;
  for (let x = 0; x < W; x++) blend(x, y, c, 1);
}
for (let i = 0; i < 7; i++) line(0, 830 + i * 30, 1024, 818 + i * 30, 3, FLOOR_D, 0.5);
line(0, 798, 1024, 798, 8, INK, 0.25);
// rug
ellipse(512, 930, 470, 92, [178, 74, 74]);
ellipse(512, 930, 428, 78, [205, 102, 92]);
ellipse(512, 930, 380, 62, [178, 74, 74], 0.55);
// tilted picture frame, knocked askew by the blast
poly([[96, 92], [268, 66], [288, 214], [116, 242]], INK);
poly([[112, 104], [256, 82], [272, 202], [128, 226]], [255, 250, 238]);
ellipse(192, 150, 34, 26, GOLD);            // little portrait dog
ellipse(160, 138, 14, 24, GOLD_D); ellipse(224, 138, 14, 24, GOLD_D);
ellipse(180, 146, 5, 6, INK); ellipse(204, 146, 5, 6, INK);
ellipse(192, 162, 9, 6, INK);
line(96, 92, 70, 60, 5, INK, 0.4);
// wall clock, also askew
oEllipse(880, 140, 62, 62, [255, 250, 238], 6);
line(880, 140, 880, 102, 7, INK); line(880, 140, 908, 156, 7, INK);
ellipse(880, 140, 7, 7, INK);

// ---------- sofa ----------
ellipse(512, 884, 452, 44, [90, 50, 30], 0.35);          // shadow
oRrect(118, 292, 788, 392, 74, TEAL, 6);                  // backrest
rrect(146, 318, 732, 150, 56, TEAL_L);
for (const bx of [230, 360, 664, 794])                    // tuft buttons
  for (const by of [392, 500]) ellipse(bx, by, 10, 10, TEAL_D);
oRrect(140, 668, 744, 168, 34, TEAL_D, 6);                // base
// exploded seat: two torn cushion halves flung apart, white guts out
poly([[150, 648], [452, 606], [420, 652], [452, 676], [398, 706], [430, 736], [170, 762], [138, 700]], INK);
poly([[158, 654], [438, 616], [408, 654], [436, 678], [388, 706], [414, 730], [178, 752], [148, 700]], TEAL);
poly([[874, 648], [572, 606], [604, 652], [572, 676], [626, 706], [594, 736], [854, 762], [886, 700]], INK);
poly([[866, 654], [586, 616], [616, 654], [588, 678], [636, 706], [610, 730], [846, 752], [876, 700]], TEAL);
// burst seam zigzags + springs poking out
for (const sx of [300, 724]) {
  let x = sx, y = 700;
  for (let i = 0; i < 5; i++) { line(x, y, x + 26, y - 16, 7, [120, 130, 140]); x += 26; y -= 16; line(x, y, x + 26, y + 16, 7, [120, 130, 140]); x += 26; y += 16; }
}
// stuffing crater behind the dog
fluff(360, 640, 74); fluff(664, 640, 74); fluff(512, 612, 86);
fluff(258, 676, 58); fluff(766, 676, 58);

// ---------- the dog: planted dead centre, denying everything ----------
// tail, curled round the right side with a fluff tip
curve(668, 800, 806, 820, 820, 712, 62, INK);
curve(668, 800, 806, 820, 820, 712, 48, GOLD);
curve(820, 712, 828, 668, 798, 640, 40, CREAM);
// haunches
oEllipse(356, 796, 104, 96, GOLD);
oEllipse(668, 796, 104, 96, GOLD);
// torso
oEllipse(512, 656, 196, 238, GOLD, 6);
ellipse(512, 700, 128, 176, CREAM);                       // chest
// front legs, straight and formal, paws together
oRrect(420, 688, 66, 196, 30, GOLD);
oRrect(538, 688, 66, 196, 30, GOLD);
oEllipse(453, 896, 56, 30, CREAM);
oEllipse(571, 896, 56, 30, CREAM);
for (const tx of [436, 453, 470, 554, 571, 588]) line(tx, 884, tx, 902, 5, GOLD_D);
// one paw rests proprietorially on a pile of fluff
fluff(648, 884, 52);
// ears: long, floppy, unbothered
curve(368, 300, 292, 420, 322, 566, 118, INK);
curve(368, 300, 292, 420, 322, 566, 102, GOLD_D);
curve(656, 300, 732, 420, 702, 566, 118, INK);
curve(656, 300, 732, 420, 702, 566, 102, GOLD_D);
// head
oEllipse(512, 366, 190, 172, GOLD, 6);
// (cheek ruffs tried twice, read as lightning then as poodle puffs: cut)
// forehead tuft
poly([[452, 212], [486, 160], [512, 204], [540, 156], [568, 212], [512, 192]], GOLD_D);
// muzzle
oEllipse(512, 456, 112, 80, CREAM, 4);
oEllipse(512, 420, 46, 31, [52, 44, 48], 3);              // nose
ellipse(496, 408, 14, 8, [255, 255, 255], 0.75);
line(512, 450, 512, 472, 6, INK);
// the mouth: one flat, unbothered line, the tiniest smirk at the end
curve(458, 486, 512, 494, 556, 482, 8, INK);
curve(556, 482, 568, 478, 574, 468, 8, INK);
// eyes: half-lidded, sliding sideways. Nothing happened.
for (const ex of [430, 594]) {
  oEllipse(ex, 356, 42, 34, [255, 255, 255], 4);
  ellipse(ex - 16, 360, 15, 17, INK);                     // pupils look away
  ellipse(ex - 21, 353, 5, 6, [255, 255, 255]);
  poly([[ex - 46, 318], [ex + 46, 318], [ex + 46, 346], [ex - 46, 352]], GOLD); // heavy lid
  curve(ex - 44, 350, ex, 340, ex + 44, 348, 9, INK);     // lid line
}
// brows: one raised in mild surprise at the accusation
curve(388, 292, 430, 272, 472, 290, 11, GOLD_D);
curve(552, 302, 594, 296, 636, 304, 11, GOLD_D);
// a single tuft of evidence, balanced on his head
fluff(512, 168, 34);
fluff(330, 520, 26);                                      // and on one ear

// ---------- fluff: everywhere ----------
flyFluff(150, 330, 40, 1); flyFluff(874, 300, 46, -1);
flyFluff(212, 168, 30, 1); flyFluff(806, 452, 34, -1);
flyFluff(120, 540, 34, 1); flyFluff(912, 596, 30, -1);
flyFluff(330, 96, 24, 1); flyFluff(694, 92, 26, -1);
for (let i = 0; i < 26; i++) {                            // drifting bits
  const x = 60 + rnd() * 904, y = 60 + rnd() * 620;
  if (Math.hypot(x - 512, y - 400) < 230) continue;       // keep the face clear
  fluff(x, y, 9 + rnd() * 15);
}
// the exploded cushion, front and centre: torn fabric flaps draped over
// the sofa base either side of the dog, white guts spilling out, springs
// sprung. This is the crime scene; he is sitting in the middle of it.
fluff(262, 712, 66); fluff(762, 712, 66);
// each half: a tilted cushion slab, torn white edge facing the dog
poly([[192, 734], [376, 704], [398, 826], [218, 862]], INK);
poly([[204, 742], [364, 716], [384, 816], [228, 848]], TEAL);
poly([[832, 734], [648, 704], [626, 826], [806, 862]], INK);
poly([[820, 742], [660, 716], [640, 816], [796, 848]], TEAL);
// torn seam: jagged white stuffing strip along each inner edge
for (let i = 0; i < 6; i++) {
  const t = i / 5;
  fluff(372 - 6 * t, 724 + 96 * t, 20);
  fluff(652 + 6 * t, 724 + 96 * t, 20);
}
// burst stitching dashes across the slabs
for (let i = 0; i < 5; i++) {
  line(238 + i * 28, 772 - i * 4, 254 + i * 28, 769 - i * 4, 5, TEAL_D);
  line(786 - i * 28, 772 - i * 4, 770 - i * 28, 769 - i * 4, 5, TEAL_D);
}
for (const sx of [238, 700]) {
  let x = sx, y = 806;
  for (let i = 0; i < 4; i++) { line(x, y, x + 22, y - 14, 6, [120, 130, 140]); x += 22; y -= 14; line(x, y, x + 22, y + 14, 6, [120, 130, 140]); x += 22; y += 14; }
}
fluff(300, 742, 40); fluff(724, 742, 40);
// arms of the sofa, in front, with fluff spilling over
oRrect(64, 486, 148, 330, 58, TEAL, 6);
oRrect(812, 486, 148, 330, 58, TEAL, 6);
ellipse(138, 512, 62, 40, TEAL_L); ellipse(886, 512, 62, 40, TEAL_L);
fluff(150, 492, 44); fluff(884, 486, 48);
// floor drifts and a torn scrap of cushion fabric
fluff(150, 922, 66); fluff(880, 930, 72); fluff(300, 956, 48); fluff(726, 958, 50);
fluff(512, 962, 44);
poly([[196, 852], [286, 830], [262, 866], [300, 884], [214, 902], [188, 878]], TEAL_D);
poly([[760, 846], [838, 868], [796, 888], [824, 908], [748, 896]], TEAL);
// sofa legs
rrect(168, 836, 30, 52, 8, [90, 58, 36]); rrect(826, 836, 30, 52, 8, [90, 58, 36]);

// ---------- downsample + PNG ----------
const out = new Uint8Array(S * S * 3);
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  const o = (y * S + x) * 3;
  for (let ch = 0; ch < 3; ch++) {
    let sum = 0;
    for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++)
      sum += px[((y * SS + dy) * W + x * SS + dx) * 3 + ch];
    out[o + ch] = Math.round(sum / (SS * SS));
  }
}
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Uint8Array) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type: string, data: Uint8Array) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), Buffer.from(data)]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const raw = Buffer.alloc(S * (S * 3 + 1));
for (let y = 0; y < S; y++) {
  raw[y * (S * 3 + 1)] = 0;
  Buffer.from(out.buffer, y * S * 3, S * 3).copy(raw, y * (S * 3 + 1) + 1);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", new Uint8Array(0)),
]);
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(outDir + "/entry.png", png);
