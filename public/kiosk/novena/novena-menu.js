/* Novena menu board: one static backlit panel, laid out like the board in the shop. */
import { MENU } from './menu.js';

export const NOVENA = {
  exclusive: { name: 'All My Exes', price: 18, desc: 'Smoked pulled pork, pepper jack, green mango slaw, dill pickled onion, sunny egg' },
  richie: { name: 'Hangul Stack', price: 25, desc: 'Smoked galbi brisket, breaded pulled pork, double pepper jack, smoked mustard aioli, chilli jangajji, kimchi relish' },
};
const INK = '#111', PAPER = '#fdfdfb', RED = '#8e2a22', AMBER = '#f5b021', GREEN = '#35a03c', SAGE = '#cfd3bd';
const HEAVY = '"Archivo Black", Impact, sans-serif', MONO = '"Space Mono", monospace', HAND = '"Permanent Marker", cursive';

export const BOARD = { W: 3072, H: 868 };
export function drawBoard(g) {
  const { W, H } = BOARD;
  const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const rule = (x, y, w, h) => { g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(x, y, w, h); };
  // text that shrinks to fit maxW
  const text = (s, x, y, size, maxW, { font = HEAVY, color = INK, align = 'left', style = '' } = {}) => {
    g.font = `${style} ${size}px ${font}`;
    const w = g.measureText(s).width; if (maxW && w > maxW) g.font = `${style} ${size * maxW / w}px ${font}`;
    g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y);
  };
  const para = (s, x, y, size, maxW, { lh = 1.16, font = MONO, color = INK, align = 'left', weight = 700 } = {}) => {
    g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align;
    let line = '';
    for (const w of s.toUpperCase().split(' ')) {
      const t = line ? line + ' ' + w : w;
      if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y); y += size * lh; line = w; } else line = t;
    }
    g.fillText(line, x, y); return y + size * lh;
  };
  const by = (n) => MENU.goat.find((d) => d.name.toUpperCase().startsWith(n));

  box(0, 0, W, H, PAPER);

  /* left: Novena exclusive + Richie Rich */
  const lx = 38, lw = 356;
  box(lx, 34, lw, 58, INK); text('NOVENA', lx + lw / 2, 82, 54, lw - 60, { color: AMBER, align: 'center' });
  box(lx, 92, lw, 54, AMBER); text('EXCLUSIVE', lx + lw / 2, 137, 48, lw - 50, { align: 'center' });
  rule(lx, 146, lw, 200);
  text('ALL MY', lx + 16, 192, 42); text('EXES', lx + 16, 232, 42); text('18', lx + lw - 16, 192, 38, 0, { align: 'right', style: 'italic' });
  para(NOVENA.exclusive.desc, lx + 16, 262, 19, lw - 26);
  box(lx, 388, lw, 88, GREEN); g.lineWidth = 8; g.strokeStyle = INK; g.lineJoin = 'round';
  g.font = '64px "Rye", serif'; g.textAlign = 'center'; g.strokeText('Richie Rich', lx + lw / 2, 455, lw - 30); g.fillStyle = AMBER; g.fillText('Richie Rich', lx + lw / 2, 455, lw - 30);
  box(lx, 476, lw, 248, SAGE);
  text('HANGUL', lx + 16, 524, 42); text('STACK', lx + 16, 564, 42); text('25', lx + lw - 16, 524, 38, 0, { align: 'right', style: 'italic' });
  para(NOVENA.richie.desc, lx + 16, 594, 19, lw - 26);
  rule(lx, 768, lw, 58); text('NO SERVICE CHARGE', lx + lw / 2, 806, 26, lw - 30, { align: 'center' });

  /* centre: G.O.A.T on a red surround */
  const cx = 432, cw = 1790; box(cx, 0, cw, H, RED);
  const ix = cx + 22, iw = cw - 44, top = 22, hh = 98;
  box(ix, top, iw, hh, INK);
  text('G.O.A.T', ix + 26, top + 80, 88, 0, { color: AMBER, style: 'italic' });
  text('GREATEST OF ALL TIME', ix + iw - 26, top + 78, 82, iw - 560, { color: AMBER, align: 'right' });
  const y0 = top + hh, rh = (H - 22 - y0) / 6, colW = iw / 3;
  const cols = [['LUXE', '2BAC', 'SUNDAY', 'PERSONAL'], ['HAMBUSH', 'MARS', 'CHICKIES', 'POPEYE', 'AVO', 'THE GREAT'], ['MOTHER', 'KAYAGO', 'COW', 'PIZZA']];
  cols.forEach((names, c) => names.forEach((n, r) => {
    const d = by(n), x = ix + c * colW, y = y0 + r * rh, tagW = 104, tw = colW - tagW;
    box(x, y, colW, rh, PAPER); rule(x, y, tw, rh); rule(x + tw, y, tagW, rh);
    if (n === 'MARS') text('MARS YARD', x + 14, y + 44, 40, tw - 90, { font: HAND });
    else if (n === 'CHICKIES') { g.fillStyle = INK; g.beginPath(); g.roundRect(x + 12, y + 8, 200, 44, 8); g.fill(); text('Chickies', x + 112, y + 43, 36, 176, { color: PAPER, align: 'center', style: 'italic' }); }
    else if (n === '2BAC') text('2BAC', x + 14, y + 45, 46, 0, { font: 'Georgia, serif' });
    else text(d.name.toUpperCase(), x + 14, y + 44, 40, tw - 84);
    if (d.note) text(d.note, x + tw - 66, y + 36, 19, 0, { font: HAND, align: 'right' });
    text(String(d.price), x + tw - 14, y + 42, 32, 0, { align: 'right', style: 'italic' });
    para(d.desc, x + 14, y + 67, 15.5, tw - 22, { lh: 1.08 });
    g.fillStyle = INK; g.beginPath(); g.roundRect(x + tw + 8, y + 16, tagW - 16, 26, 13); g.fill();
    text(d.tag.toUpperCase(), x + tw + tagW / 2, y + 35, 15, tagW - 28, { font: MONO, color: PAPER, align: 'center', style: '700' });
  }));
  // Happiest meal (column 1, last two rows)
  { const x = ix, y = y0 + 4 * rh, h = rh * 2, b = 76, r = (h - b) / 3;
    box(x, y, colW, b, INK); text('HAPPIEST MEAL', x + 14, y + 60, 58, colW - 28, { color: AMBER, style: 'italic' });
    MENU.meals.forEach((m, i) => { const yy = y + b + i * r; box(x, yy, colW, r, AMBER); rule(x, yy, colW * 0.42, r); rule(x + colW * 0.42, yy, colW * 0.12, r); rule(x + colW * 0.54, yy, colW * 0.46, r);
      text(m.name.toUpperCase(), x + 12, yy + r * 0.66, 30, colW * 0.42 - 22, { style: 'italic' }); text(m.price, x + colW * 0.48, yy + r * 0.66, 28, 0, { align: 'center', style: 'italic' });
      para(m.desc, x + colW * 0.77, yy + r * 0.42, 12.5, colW * 0.44, { align: 'center', font: HEAVY, weight: 400, lh: 1.15 }); }); }
  // Superbowl (column 3, last two rows)
  { const x = ix + 2 * colW, y = y0 + 4 * rh, h = rh * 2, b = 76;
    box(x, y, colW, b, INK); text('SUPERBOWL', x + colW / 2, y + 62, 72, colW - 30, { color: GREEN, align: 'center', style: 'italic' });
    MENU.superbowl.forEach((m, i) => { const xx = x + i * colW / 2, w = colW / 2; box(xx, y + b, w, h - b, GREEN); rule(xx, y + b, w, h - b);
      text(m.name.toUpperCase(), xx + 12, y + b + 38, 34, w - 74); text('15', xx + w - 12, y + b + 36, 28, 0, { align: 'right', style: 'italic' });
      const yy = para(m.desc, xx + 12, y + b + 62, 14.5, w - 20, { lh: 1.1 }); para('Choice of sauce: lemon vinaigrette or yuzu sesame', xx + 12, yy + 6, 14.5, w - 20, { lh: 1.1 }); }); }

  /* right: add-ons, sides, swap, schmears */
  const rx = cx + cw + 34, rw = W - rx - 34, c1 = rw * 0.5, x2 = rx + c1, c2 = rw - c1;
  const band = (s, x, y, w) => { box(x, y, w, 62, RED); text(s, x + w / 2, y + 48, 46, w - 30, { color: PAPER, align: 'center' }); };
  const row = (n, p, x, y, w, size) => {
    const room = w - (String(p).length > 2 ? 92 : 44);
    text(n.toUpperCase(), x, y, size, room); const nw = g.measureText(n.toUpperCase()).width;
    text(String(p), x + w, y, size, 0, { align: 'right' });
    g.strokeStyle = INK; g.lineWidth = 2; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(x + nw + 8, y - size * 0.3); g.lineTo(x + w - (String(p).length > 2 ? 82 : 28), y - size * 0.3); g.stroke(); g.setLineDash([]);
  };
  band('ADD-ONS', rx, 34, c1); rule(rx, 96, c1, 262);
  MENU.addons.forEach(([n, p], i) => row(n, p, rx + 14, 128 + i * 27, c1 - 28, 22));
  box(rx, 358, c1, 190, RED);
  ['SWAP THE', 'PROTEIN.', 'GO', 'VEGETARIAN.'].forEach((s, i) => text(s, rx + c1 / 2, 402 + i * 43, 42, c1 - 40, { color: PAPER, align: 'center' }));
  rule(rx, 548, c1, 110); para('All proteins are replaceable with vegetarian options like falafel or sautéed wild mushrooms. No additional cost!', rx + c1 / 2, 572, 15.5, c1 - 20, { align: 'center', font: HEAVY, weight: 400, lh: 1.2 });
  rule(rx, 658, c1, 176); para('Picky eater? Scan and assemble your own damn bagelwich.', rx + c1 / 2, 696, 27, c1 - 40, { align: 'center', font: HEAVY, weight: 400, lh: 1.12 });
  band('HOUSE SIDES', x2, 34, c2); rule(x2, 96, c2, 138); para('Served with smoked chipotle ketchup', x2 + c2 / 2, 122, 15, c2 - 14, { align: 'center' });
  MENU.sides.forEach(([n, p], i) => row(n, p, x2 + 14, 158 + i * 28, c2 - 28, 22));
  band('SCHMEARS', x2, 234, c2); rule(x2, 296, c2, 538);
  MENU.schmears.forEach(([n, p], i) => row(n, p, x2 + 14, 334 + i * 36, c2 - 28, 21));
}
