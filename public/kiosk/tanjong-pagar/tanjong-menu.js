/* Tanjong Pagar menu board: laid out like the board in the shop, stretched to wrap the corner. */
import { MENU } from './menu.js';

const EXCLUSIVE = { name: 'MOHO JOJO', price: 18, desc: 'Pressed bagel + roasted mojo pork belly, cheddar, emmental, schug, apple mostarda' };
const RICHIE = { name: ['THE JURASSIC', 'PROJECT'], price: 25, desc: 'Short rib pastrami, chorizo, mustard green relish, mustard slaw' };
const INK = '#141312', PAPER = '#fbfaf5', RED = '#b3202c', AMBER = '#f5a51f', GREEN = '#2f9a55';
const HEAVY = '"Archivo Black", Impact, sans-serif', MONO = '"Space Mono", monospace', HAND = '"Permanent Marker", cursive';

export const BOARD = { W: 3200, H: 1000 };
export function drawBoard(g) {
  const { W, H } = BOARD;
  const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const rule = (x, y, w, h) => { g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(x, y, w, h); };
  const text = (s, x, y, size, maxW, { font = HEAVY, color = INK, align = 'left', style = '' } = {}) => {
    g.font = `${style} ${size}px ${font}`; const w = g.measureText(s).width; if (maxW && w > maxW) g.font = `${style} ${size * maxW / w}px ${font}`;
    g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y);
  };
  const para = (s, x, y, size, maxW, { lh = 1.16, font = MONO, align = 'left', weight = 700 } = {}) => {
    g.font = `${weight} ${size}px ${font}`; g.fillStyle = INK; g.textAlign = align; let line = '';
    for (const w of s.toUpperCase().split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y); y += size * lh; line = w; } else line = t; }
    g.fillText(line, x, y); return y + size * lh;
  };
  box(0, 0, W, H, RED);

  /* left: the two Tanjong Pagar specials, and the vegetarian swap */
  box(14, 14, 420, H - 28, PAPER); const lx = 34, lw = 380, mid = lx + lw / 2;
  box(lx, 34, lw, 62, INK); text('TANJONG PAGAR', mid, 82, 50, lw - 30, { color: AMBER, align: 'center' });
  box(lx, 96, lw, 60, AMBER); text('EXCLUSIVE', mid, 145, 50, lw - 60, { align: 'center' });
  rule(lx, 156, lw, 150); text(EXCLUSIVE.name, lx + 14, 206, 42, lw - 100); text('18', lx + lw - 14, 206, 40, 0, { align: 'right', style: 'italic' }); para(EXCLUSIVE.desc, lx + 14, 236, 18.5, lw - 26);
  box(lx, 336, lw, 104, GREEN); g.lineWidth = 9; g.strokeStyle = INK; g.lineJoin = 'round'; g.font = '68px "Rye", serif'; g.textAlign = 'center'; g.strokeText('Richie Rich', mid, 412, lw - 30); g.fillStyle = AMBER; g.fillText('Richie Rich', mid, 412, lw - 30);
  rule(lx, 440, lw, 182); RICHIE.name.forEach((s, i) => text(s, lx + 14, 488 + i * 44, 40, lw - 90)); text('25', lx + lw - 14, 488, 40, 0, { align: 'right', style: 'italic' }); para(RICHIE.desc, lx + 14, 562, 18.5, lw - 26);
  box(lx, 652, lw, 100, RED); text('SWAP THE PROTEIN.', mid, 696, 38, lw - 24, { color: PAPER, align: 'center' }); text('GO VEGETARIAN.', mid, 738, 38, lw - 24, { color: PAPER, align: 'center' });
  rule(lx, 752, lw, 96); para('All proteins are replaceable with vegetarian options like falafel or sautéed wild mushrooms. No additional cost!', mid, 776, 16.5, lw - 20, { align: 'center', font: HEAVY, weight: 400, lh: 1.22 });
  rule(lx, 848, lw, 66); para('Picky eater? Scan and assemble your own damn bagelwich.', mid, 875, 17, lw - 24, { align: 'center', font: HEAVY, weight: 400, lh: 1.2 });
  rule(lx, 930, lw, 40); text('NO SERVICE CHARGE', mid, 959, 24, lw - 30, { align: 'center' });

  /* centre: G.O.A.T, two columns as on the wall */
  const ix = 460, iw = 2126, top = 22, hh = 112; box(ix, top, iw, hh, INK);
  text('G.O.A.T', ix + 30, top + 94, 104, 0, { color: AMBER, style: 'italic' }); text('GREATEST', ix + 640, top + 92, 98, 0, { color: AMBER });
  const gw = (g.font = `98px ${HEAVY}`, g.measureText('GREATEST').width); text('OF', ix + 640 + gw + 62, top + 54, 42, 0, { color: AMBER, align: 'center' }); text('ALL', ix + 640 + gw + 62, top + 92, 42, 0, { color: AMBER, align: 'center' }); text('TIME', ix + 640 + gw + 118, top + 92, 98, 0, { color: AMBER });
  const y0 = top + hh, rh = 88, cw = iw / 2, by = (n) => MENU.goat.find((d) => d.name.toUpperCase().startsWith(n));
  [['LUXE', '2BAC', 'SUNDAY', 'PERSONAL', 'HAMBUSH', 'MARS', 'CHICKIES'], ['POPEYE', 'AVO', 'THE GREAT', 'MOTHER', 'KAYAGO', 'COW', 'PIZZA']].forEach((names, c) => names.forEach((n, r) => {
    const d = by(n), x = ix + c * cw, y = y0 + r * rh, tag = 128, tw = cw - tag; box(x, y, cw, rh, PAPER); rule(x, y, tw, rh); rule(x + tw, y, tag, rh);
    if (n === 'MARS') text('MARS YARD', x + 16, y + 48, 46, 0, { font: HAND }); else if (n === '2BAC') text('2BAC', x + 16, y + 48, 52, 0, { font: 'Georgia, serif' });
    else if (n === 'CHICKIES') { g.fillStyle = INK; g.beginPath(); g.roundRect(x + 14, y + 7, 236, 46, 10); g.fill(); text('Chickies', x + 132, y + 44, 40, 206, { color: PAPER, align: 'center', style: 'italic' }); }
    else text(d.name.toUpperCase(), x + 16, y + 48, 46, tw - 110);
    if (d.note) text(d.note, x + tw - 90, y + 40, 24, 0, { font: HAND, align: 'right' });
    text(String(d.price), x + tw - 16, y + 45, 36, 0, { align: 'right', style: 'italic' }); para(d.desc, x + 16, y + 67, 14.5, tw - 22, { lh: 0.98 });
    g.fillStyle = INK; g.beginPath(); g.roundRect(x + tw + 12, y + 16, tag - 24, 32, 16); g.fill(); text(d.tag.toUpperCase(), x + tw + tag / 2, y + 38, 18, tag - 40, { font: MONO, color: PAPER, align: 'center', style: '700' });
  }));
  const yb = y0 + 7 * rh, bh = 72, br = H - 22 - yb - bh;
  box(ix, yb, cw, bh, AMBER); text('HAPPIEST MEAL', ix + 24, yb + 57, 60, cw - 48, { style: 'italic' });
  MENU.meals.forEach((m, i) => { const h = br / 3, y = yb + bh + i * h; box(ix, y, cw, h, PAPER); rule(ix, y, cw * 0.36, h); rule(ix + cw * 0.36, y, cw * 0.1, h); rule(ix + cw * 0.46, y, cw * 0.54, h); text(m.name.toUpperCase(), ix + 20, y + h * 0.7, 36, 0, { style: 'italic' }); text(m.price, ix + cw * 0.41, y + h * 0.7, 32, 0, { align: 'center', style: 'italic' }); text(m.desc.toUpperCase(), ix + cw * 0.475, y + h * 0.66, 24, cw * 0.51); });
  const sx = ix + cw; box(sx, yb, cw, bh, GREEN); text('SUPER', sx + 330, yb + 60, 68, 0, { align: 'right', style: 'italic' }); text('BOWL', sx + 338, yb + 60, 68, 0, { font: '"Anton", sans-serif' });
  MENU.superbowl.forEach((m, i) => { const w = cw / 2, x = sx + i * w; box(x, yb + bh, w, br, PAPER); rule(x, yb + bh, w, br); text(m.name.toUpperCase(), x + 16, yb + bh + 38, 34, w - 80); text(String(m.price), x + w - 14, yb + bh + 38, 30, 0, { align: 'right', style: 'italic' }); para(m.desc, x + 16, yb + bh + 64, 15.5, w - 26, { lh: 1.08 }); });

  /* right: sides, add-ons, schmears */
  const rx = 2632, rw = 534, step = 26.4; box(2612, 14, W - 2626, H - 28, PAPER);
  const band = (s, y) => { box(rx, y, rw, 54, RED); text(s, rx + rw / 2, y + 43, 42, rw - 30, { color: PAPER, align: 'center' }); };
  const row = (n, p, y) => { p = String(p); text(n.toUpperCase(), rx + 14, y, 22, rw - 130); const nw = g.measureText(n.toUpperCase()).width; text(p, rx + rw - 14, y, 22, 0, { align: 'right' }); const pw = g.measureText(p).width; g.strokeStyle = INK; g.lineWidth = 2; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(rx + nw + 24, y - 7); g.lineTo(rx + rw - pw - 24, y - 7); g.stroke(); g.setLineDash([]); };
  let y = 32; const block = (title, rows, sub) => { band(title, y); const h = rows.length * step + 14 + (sub ? 24 : 0); rule(rx, y + 54, rw, h); let q = y + 54 + 28; if (sub) { para(sub, rx + rw / 2, q - 8, 15.5, rw - 14, { align: 'center' }); q += 24; } rows.forEach(([n, p], i) => row(n, p, q + i * step)); y += 54 + h + 11; };
  block('HOUSE SIDES', MENU.sides, 'Served with smoked chipotle ketchup'); block('ADD-ONS', MENU.addons); block('SCHMEARS', MENU.schmears);
}
