// Revision pass: steady rendering checked line by line.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

type RGB = [number, number, number];

const PAPER: RGB = [247, 243, 232];
const PANEL: RGB = [255, 255, 255];
const INK: RGB = [17, 24, 39];
const MUTED: RGB = [55, 65, 81];
const RED: RGB = [185, 28, 28];
const BLUE: RGB = [29, 78, 216];
const TEAL: RGB = [13, 148, 136];
const GOLD: RGB = [217, 119, 6];
const PURPLE: RGB = [109, 40, 217];
const GREEN: RGB = [22, 101, 52];
const SKY: RGB = [186, 230, 253];
const SAND: RGB = [254, 243, 199];

const pixels = new Uint8Array(W * H * 3);

function setPixel(x: number, y: number, color: RGB): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
  const i = (iy * W + ix) * 3;
  pixels[i] = color[0];
  pixels[i + 1] = color[1];
  pixels[i + 2] = color[2];
}

function fillRect(x: number, y: number, w: number, h: number, color: RGB): void {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(W, Math.round(x + w));
  const y1 = Math.min(H, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) setPixel(xx, yy, color);
  }
}

function rectOutline(x: number, y: number, w: number, h: number, t: number, color: RGB): void {
  fillRect(x, y, w, t, color);
  fillRect(x, y + h - t, w, t, color);
  fillRect(x, y, t, h, color);
  fillRect(x + w - t, y, t, h, color);
}

function fillCircle(cx: number, cy: number, r: number, color: RGB): void {
  const x0 = Math.floor(cx - r);
  const x1 = Math.ceil(cx + r);
  const y0 = Math.floor(cy - r);
  const y1 = Math.ceil(cy + r);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) setPixel(x, y, color);
    }
  }
}

function circleOutline(cx: number, cy: number, r: number, t: number, color: RGB): void {
  const x0 = Math.floor(cx - r - t);
  const x1 = Math.ceil(cx + r + t);
  const y0 = Math.floor(cy - r - t);
  const y1 = Math.ceil(cy + r + t);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (Math.abs(d - r) <= t / 2) setPixel(x, y, color);
    }
  }
}

function ellipseOutline(cx: number, cy: number, rx: number, ry: number, t: number, color: RGB): void {
  const x0 = Math.floor(cx - rx - t);
  const x1 = Math.ceil(cx + rx + t);
  const y0 = Math.floor(cy - ry - t);
  const y1 = Math.ceil(cy + ry + t);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const v = nx * nx + ny * ny;
      if (Math.abs(v - 1) <= t / Math.max(rx, ry)) setPixel(x, y, color);
    }
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, color: RGB): void {
  const x0 = Math.floor(cx - rx);
  const x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry);
  const y1 = Math.ceil(cy + ry);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1) setPixel(x, y, color);
    }
  }
}

function line(x0: number, y0: number, x1: number, y1: number, t: number, color: RGB): void {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps;
    const y = y0 + ((y1 - y0) * i) / steps;
    fillRect(x - t / 2, y - t / 2, t, t, color);
  }
}

function polyline(points: Array<[number, number]>, t: number, color: RGB): void {
  for (let i = 1; i < points.length; i++) {
    line(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1], t, color);
  }
}

function fillPolygon(points: Array<[number, number]>, color: RGB): void {
  let minY = H;
  let maxY = 0;
  for (const p of points) {
    minY = Math.min(minY, Math.floor(p[1]));
    maxY = Math.max(maxY, Math.ceil(p[1]));
  }
  for (let y = Math.max(0, minY); y <= Math.min(H - 1, maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      fillRect(xs[i], y, xs[i + 1] - xs[i] + 1, 1, color);
    }
  }
}

function polygonOutline(points: Array<[number, number]>, t: number, color: RGB): void {
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    line(a[0], a[1], b[0], b[1], t, color);
  }
}

const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "01010", "00100", "00100", "00100", "01010", "10001"],
  Y: ["10001", "01010", "00100", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "00000", "00100"],
  ",": ["00000", "00000", "00000", "00000", "00000", "00100", "01000"],
  ";": ["00000", "00100", "00000", "00000", "00000", "00100", "01000"],
  ":": ["00000", "00100", "00000", "00000", "00000", "00100", "00000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "|": ["00100", "00100", "00100", "00100", "00100", "00100", "00100"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "+": ["00000", "00100", "00100", "01110", "00100", "00100", "00000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
};

function textWidth(text: string, sx: number): number {
  if (text.length === 0) return 0;
  return text.length * 6 * sx - sx;
}

function drawText(x: number, y: number, text: string, sx: number, sy: number, color: RGB, bold = false): void {
  const upper = text.toUpperCase();
  let cx = x;
  for (const ch of upper) {
    const glyph = FONT[ch] ?? FONT["?"];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === "1") {
          fillRect(cx + col * sx, y + row * sy, sx + (bold ? 1 : 0), sy, color);
        }
      }
    }
    cx += 6 * sx;
  }
}

function drawCentered(cx: number, y: number, text: string, sx: number, sy: number, color: RGB, bold = false): void {
  drawText(cx - textWidth(text, sx) / 2, y, text, sx, sy, color, bold);
}

function drawGlobe(cx: number, cy: number, r: number): void {
  fillCircle(cx, cy, r, SKY);
  circleOutline(cx, cy, r, 6, INK);
  ellipseOutline(cx, cy, r * 0.45, r, 4, BLUE);
  ellipseOutline(cx, cy, r * 0.82, r, 3, BLUE);
  line(cx - r, cy, cx + r, cy, 4, BLUE);
  line(cx - r * 0.82, cy - r * 0.45, cx + r * 0.82, cy - r * 0.45, 3, BLUE);
  line(cx - r * 0.82, cy + r * 0.45, cx + r * 0.82, cy + r * 0.45, 3, BLUE);
  fillCircle(cx - r * 0.35, cy - r * 0.25, 7, GREEN);
  fillCircle(cx + r * 0.3, cy + r * 0.18, 6, GREEN);
}

function iconBallot(cx: number, cy: number): void {
  fillRect(cx - 16, cy - 34, 32, 36, PANEL);
  rectOutline(cx - 16, cy - 34, 32, 36, 5, INK);
  polyline([[cx - 8, cy - 17], [cx - 2, cy - 9], [cx + 10, cy - 24]], 6, GREEN);
  fillRect(cx - 48, cy + 2, 96, 32, BLUE);
  rectOutline(cx - 48, cy + 2, 96, 32, 5, INK);
  fillRect(cx - 26, cy + 9, 52, 7, INK);
  fillRect(cx - 56, cy + 34, 112, 6, INK);
}

function iconQuake(cx: number, cy: number): void {
  const wave1: Array<[number, number]> = [];
  const wave2: Array<[number, number]> = [];
  for (let i = 0; i <= 24; i++) {
    const x = cx - 64 + i * 5.33;
    wave1.push([x, cy - 26 + Math.sin(i * 0.85) * 7]);
    wave2.push([x, cy - 10 + Math.sin(i * 0.85 + 1.2) * 6]);
  }
  polyline(wave1, 7, BLUE);
  polyline(wave2, 6, TEAL);
  fillRect(cx - 68, cy + 8, 136, 26, SAND);
  line(cx - 68, cy + 8, cx + 68, cy + 8, 7, INK);
  polyline([[cx - 12, cy + 8], [cx + 4, cy + 18], [cx - 8, cy + 26], [cx + 10, cy + 34]], 7, RED);
  polyline([[cx + 4, cy + 18], [cx + 28, cy + 24]], 5, RED);
  polyline([[cx - 8, cy + 26], [cx - 34, cy + 31]], 5, RED);
}

function iconDoveShield(cx: number, cy: number): void {
  const shield: Array<[number, number]> = [
    [cx - 42, cy - 34],
    [cx + 42, cy - 34],
    [cx + 42, cy + 6],
    [cx, cy + 38],
    [cx - 42, cy + 6],
  ];
  fillPolygon(shield, TEAL);
  polygonOutline(shield, 6, INK);
  fillEllipse(cx - 4, cy + 2, 27, 13, PANEL);
  fillCircle(cx + 21, cy - 10, 10, PANEL);
  fillPolygon([[cx + 29, cy - 10], [cx + 41, cy - 6], [cx + 29, cy - 2]], GOLD);
  fillPolygon([[cx - 7, cy - 1], [cx - 30, cy - 22], [cx - 1, cy - 19]], PANEL);
  polyline([[cx - 26, cy + 6], [cx - 42, cy + 14]], 6, PANEL);
  fillCircle(cx + 24, cy - 12, 2.5, INK);
}

function iconFlags(cx: number, cy: number): void {
  line(cx - 44, cy - 34, cx - 44, cy + 34, 7, INK);
  line(cx + 44, cy - 34, cx + 44, cy + 34, 7, INK);
  fillCircle(cx - 44, cy - 38, 6, GOLD);
  fillCircle(cx + 44, cy - 38, 6, GOLD);
  fillPolygon([[cx - 44, cy - 30], [cx - 6, cy - 24], [cx - 44, cy - 10]], RED);
  fillPolygon([[cx + 44, cy - 30], [cx + 6, cy - 24], [cx + 44, cy - 10]], BLUE);
  fillCircle(cx - 30, cy - 20, 4, PANEL);
  fillCircle(cx + 30, cy - 20, 4, PANEL);
  line(cx - 58, cy + 34, cx + 58, cy + 34, 6, INK);
}

function iconScales(cx: number, cy: number): void {
  line(cx, cy - 34, cx, cy + 28, 8, INK);
  line(cx - 54, cy - 24, cx + 54, cy - 24, 8, INK);
  fillCircle(cx, cy - 24, 8, GOLD);
  fillPolygon([[cx - 15, cy + 28], [cx + 15, cy + 28], [cx, cy + 10]], INK);
  line(cx - 54, cy - 24, cx - 70, cy + 4, 5, INK);
  line(cx - 54, cy - 24, cx - 38, cy + 4, 5, INK);
  line(cx + 54, cy - 24, cx + 38, cy + 4, 5, INK);
  line(cx + 54, cy - 24, cx + 70, cy + 4, 5, INK);
  fillPolygon([[cx - 76, cy + 4], [cx - 32, cy + 4], [cx - 43, cy + 18], [cx - 65, cy + 18]], PURPLE);
  fillPolygon([[cx + 32, cy + 4], [cx + 76, cy + 4], [cx + 65, cy + 18], [cx + 43, cy + 18]], PURPLE);
}

function iconJet(cx: number, cy: number): void {
  const burst: Array<[number, number]> = [
    [cx + 14, cy - 36], [cx + 21, cy - 17], [cx + 42, cy - 24], [cx + 29, cy - 6],
    [cx + 48, cy + 1], [cx + 27, cy + 9], [cx + 38, cy + 27], [cx + 17, cy + 17],
    [cx + 13, cy + 37], [cx + 4, cy + 17], [cx - 14, cy + 27], [cx - 7, cy + 7],
    [cx - 27, cy + 6], [cx - 9, cy - 4], [cx - 17, cy - 23], [cx + 1, cy - 14],
  ];
  fillPolygon(burst, GOLD);
  polygonOutline(burst, 4, RED);
  fillPolygon([[cx - 44, cy + 13], [cx + 6, cy - 6], [cx + 40, cy - 13], [cx + 13, cy + 6], [cx + 25, cy + 17], [cx - 3, cy + 13], [cx - 18, cy + 24]], INK);
  fillPolygon([[cx - 18, cy + 6], [cx - 36, cy + 22], [cx - 13, cy + 19]], INK);
  line(cx - 52, cy + 20, cx - 30, cy + 16, 5, RED);
  line(cx - 48, cy + 29, cx - 22, cy + 24, 5, RED);
}

type IconKind = "ballot" | "quake" | "dove" | "flags" | "scales" | "jet";

function drawIcon(kind: IconKind, cx: number, cy: number): void {
  if (kind === "ballot") iconBallot(cx, cy);
  else if (kind === "quake") iconQuake(cx, cy);
  else if (kind === "dove") iconDoveShield(cx, cy);
  else if (kind === "flags") iconFlags(cx, cy);
  else if (kind === "scales") iconScales(cx, cy);
  else iconJet(cx, cy);
}

function drawPanel(x: number, y: number, w: number, h: number, accent: RGB, icon: IconKind, caption: string[], sub: string): void {
  fillRect(x, y, w, h, PANEL);
  rectOutline(x, y, w, h, 5, INK);
  fillRect(x + 5, y + 5, w - 10, 10, accent);
  drawIcon(icon, x + w / 2, y + 52);
  drawCentered(x + w / 2, y + 92, caption[0], 4, 6, INK, true);
  drawCentered(x + w / 2, y + 136, caption[1], 4, 6, INK, true);
  drawCentered(x + w / 2, y + 180, sub, 3, 5, MUTED, true);
}

function drawImage(): void {
  fillRect(0, 0, W, H, PAPER);
  fillRect(24, 22, W - 48, 6, INK);
  fillRect(24, 34, W - 48, 2, INK);
  drawGlobe(112, 112, 62);
  drawCentered(585, 48, "WORLD NEWS", 10, 13, INK, true);
  drawCentered(585, 150, "SUNDAY 29 NOVEMBER 2026", 5, 7, RED, true);
  fillRect(24, 204, W - 48, 5, INK);

  const panelW = 466;
  const panelH = 224;
  const xs = [34, 524];
  const ys = [220, 456, 692];

  drawPanel(xs[0], ys[0], panelW, panelH, RED, "ballot", ["SPAIN RIGHT", "WINS VOTE"], "SANCHEZ CONCEDES 178");
  drawPanel(xs[1], ys[0], panelW, panelH, BLUE, "quake", ["ALASKA QUAKE", "7.5"], "TSUNAMI WARNING ISSUED");
  drawPanel(xs[0], ys[1], panelW, panelH, TEAL, "dove", ["GAZA FORCE", "APPROVED"], "TWO AID WORKERS KILLED");
  drawPanel(xs[1], ys[1], panelW, panelH, PURPLE, "flags", ["KIM TO VISIT", "CHINA"], "NORTH KOREA LEADER");
  drawPanel(xs[0], ys[2], panelW, panelH, GOLD, "scales", ["DUTERTE", "FACES ICC"], "PHILIPPINES DRUG WAR");
  drawPanel(xs[1], ys[2], panelW, panelH, RED, "jet", ["MYANMAR", "AIR STRIKES"], "DEATH TOLL RISES TO 50");

  fillRect(34, 924, W - 68, 76, INK);
  drawCentered(W / 2, 932, "MIKE LOVE DIES AT 85 | PAKISTAN ASTRONAUT RETURNS", 2, 4, PAPER, true);
  drawCentered(W / 2, 964, "TAIWAN RULING PARTY GAINS | BEIJING: REUNIFICATION", 2, 4, PAPER, true);
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function encodePng(): Uint8Array {
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, W);
  ihdrView.setUint32(4, H);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const rowStart = y * (1 + W * 3);
    raw[rowStart] = 0;
    raw.set(pixels.subarray(y * W * 3, (y + 1) * W * 3), rowStart + 1);
  }
  const compressed = deflateSync(raw, { level: 9 });
  const parts = [signature, chunk("IHDR", ihdr), chunk("IDAT", compressed), chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const png = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    png.set(part, offset);
    offset += part.length;
  }
  return png;
}

drawImage();
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(outDir + "/entry.png", encodePng());
