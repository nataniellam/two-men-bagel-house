/* Holland Village menu board: the white printed board that hangs over the counter. */
import { MENU } from './menu.js';

const INK = '#141312', PAPER = '#fbfaf5', RED = '#b8182b', HEAVY = '"Archivo Black", Impact, sans-serif', MONO = '"Space Mono", monospace';
export const BOARD = { W: 2400, H: 1760 };
export function drawBoard(g) {
  const { W, H } = BOARD, text = (s, x, y, size, maxW, { font = HEAVY, color = INK, align = 'left' } = {}) => { g.font = `${size}px ${font}`; const w = g.measureText(s).width; if (maxW && w > maxW) g.font = `${size * maxW / w}px ${font}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); };
  const para = (s, x, y, size, maxW, max = 9) => { g.font = `700 ${size}px ${MONO}`; g.fillStyle = INK; g.textAlign = 'left'; let line = '', n = 1; for (const w of s.split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y); if (n++ >= max) return y; y += size * 1.14; line = w; } else line = t; } g.fillText(line, x, y); return y + size * 1.14; };
  const box = (x, y, w, h) => { g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(x, y, w, h); }, band = (s, x, y, w, c = INK) => { g.fillStyle = c; g.fillRect(x, y, w, 62); text(s, x + w / 2, y + 48, 44, w - 30, { color: PAPER, align: 'center' }); };
  const row = (n, p, x, y, w) => { text(n, x, y, 25, w - 150); const a = g.measureText(n).width; text(String(p), x + w, y, 25, 0, { align: 'right' }); const b = g.measureText(String(p)).width; g.strokeStyle = INK; g.lineWidth = 2; g.setLineDash([4, 7]); g.beginPath(); g.moveTo(x + a + 14, y - 6); g.lineTo(x + w - b - 14, y - 6); g.stroke(); g.setLineDash([]); };
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  text('TWO MEN BAGEL HOUSE', 50, 106, 78, 1240); text('MADE THE HARD WAY. SINCE 2014', W - 50, 100, 42, 900, { align: 'right', color: RED });

  /* left: the G.O.A.T list */
  const x0 = 50, w0 = 1400, cw = w0 / 2, y0 = 212, rh = (H - 50 - y0) / 7; band('G.O.A.T: GREATEST OF ALL TIME', x0, 142, w0);
  MENU.goat.slice(0, 14).forEach((d, i) => { const x = x0 + Math.floor(i / 7) * cw, y = y0 + (i % 7) * rh; box(x, y, cw, rh); text(d.name.toUpperCase(), x + 20, y + 58, 46, cw - 130); text(String(d.price), x + cw - 20, y + 58, 44, 0, { align: 'right', color: RED }); para(d.desc, x + 20, y + 96, 26, cw - 44, 4); text(d.tag.toUpperCase(), x + 20, y + rh - 18, 20, 0, { font: MONO, color: '#6b665e' }); });

  /* right: the two Holland Village bagels, then sides, add-ons, schmears and coffee */
  const x1 = 1490, w1 = W - 50 - x1; band('HOLLAND VILLAGE EXCLUSIVE', x1, 142, w1, RED);
  [['WHAT SHE ORDERED', 18, 'Battered fish, cheddar, tartar sauce, sambal ijo, red onion, fried caper'], ['WHAT HE ORDERED', 25, 'Double Labo beef patty, smoked cheese, emmental, tomato bacon jam, boom boom sauce, dill pickled onion']].forEach(([n, p, d], i) => { const y = 204 + i * 172; box(x1, y, w1, 172); text(n, x1 + 20, y + 58, 48, w1 - 130); text(String(p), x1 + w1 - 20, y + 58, 46, 0, { align: 'right', color: RED }); para(d, x1 + 20, y + 98, 26, w1 - 40, 3); });
  let y = 572; const half = (w1 - 24) / 2, xr = x1 + half + 24, block = (t, rows, x, yy, w, st = 36) => { band(t, x, yy, w); const h = rows.length * st + 26; box(x, yy + 62, w, h); rows.forEach(([n, p], i) => row(n.toUpperCase(), p, x + 16, yy + 62 + 38 + i * st, w - 32)); return yy + 62 + h + 24; };
  y = block('HAPPIEST MEAL', MENU.meals.map((m) => [`${m.name}: ${m.desc}`, m.price]), x1, y, w1, 40);
  const a = block('SCHMEARS', MENU.schmears, x1, y, half), b = block('HOUSE SIDES', MENU.sides, xr, y, half), c = block('ADD-ONS', MENU.addons, xr, b, half), q = Math.max(a, 0);
  block('BAGELS', MENU.flavours.map((f) => [f, '']), x1, q, half); if (c < H - 330) block('COFFEE', MENU.coffee.map(([n, h2]) => [n, h2]), xr, c, half, 34);
}
