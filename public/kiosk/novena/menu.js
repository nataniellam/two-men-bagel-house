/* Digital menu board — drawn to a canvas from the menu data below and
 * cycled page by page with a slide transition. */

export const MENU = {
  exclusive: [
    { name: 'Just Keep Swimming', price: 25, desc: 'Aburi miso tuna, mango salsa, avocado, arugula, lemon vinaigrette' },
    { name: 'Finding Nemo', price: 17, desc: 'Fried fish of the day, sunny, salted egg sauce, Thai chili jam, pickled 3 chilli, mesclun' },
  ],
  goat: [
    { name: 'Luxe', price: 18, tag: 'Seafood', desc: 'Smoked salmon, scallion cream cheese, tomato, pickled cucumber, red onion, caper, lemon vinaigrette' },
    { name: "Popeye's Fav.", price: 18, tag: 'Seafood', desc: 'Smoked salmon, creamed spinach, dill pickled onion, sunny egg, lemon vinaigrette' },
    { name: '2BAC', price: 15, tag: 'Pork', desc: 'House bacon, buttermilk scrambled eggs, double cheddar, smoked chipotle ketchup' },
    { name: 'Avo BV%', price: 17, tag: 'Pork', desc: 'House bacon, avocado, mesclun, tomato, dill pickled onion, sunny egg, smoked garlic aioli, balsamic glaze' },
    { name: 'Sunday Best', price: 17, tag: 'Pork', desc: 'Fennel pork patty, double cheddar, onion marmalade, smoked garlic aioli, sunny egg, hashbrown' },
    { name: 'The Great Suisse', price: 17, tag: 'Pork', desc: 'Fennel pork patty, mixed wild mushroom, emmental, spicy aioli, arugula, sautéed onion, all sorts butter' },
    { name: 'Personal Best', price: 17, tag: 'Pork', desc: 'Spam, Skippy peanut butter, sunny egg, hashbrown, spicy aioli' },
    { name: 'Motherclucker', price: 18, tag: 'Chicken', desc: 'Grilled sriracha chicken, smoked garlic aioli, mesclun, red onion, pickled jalapeño, sunny egg' },
    { name: 'Hambush', price: 18, tag: 'Chicken', desc: 'Smoked chicken ham, emmental, mixed berries jam, tomato, arugula, balsamic glaze, pesto rosso' },
    { name: 'Kayago', price: 15, tag: 'Chicken', desc: 'Smoked chicken ham, chicken floss, TMBH kaya, smoked Kewpie mayonnaise, buttermilk scrambled eggs' },
    { name: 'Mars Yard', price: 19, tag: 'Beef', desc: 'House roast beef, jalapeño relish, horseradish cream, arugula, sautéed onion, all sorts butter' },
    { name: 'Cow King', price: 18, tag: 'Beef', desc: 'House roast beef, double cheddar, jalapeño relish, smoked honey mustard, onion ring' },
    { name: 'Chickies', price: 18, tag: 'Chicken', desc: 'Baked chicken breast, halloumi, salted walnut, smoked honey mustard, dill pickled onion, mesclun, tomato, balsamic glaze, pesto rosso' },
    { name: 'Pizza Hart', price: 17, tag: 'Veg', note: 'Kids friendly', desc: 'Halloumi, mozzarella stick, emmental, cheddar, pesto rosso, Heinz ketchup, honey, hashbrown' },
  ],
  meals: [
    { name: 'Starter Kit', price: '+5', desc: 'Personal fries or onion rings + sodas or iced tea' },
    { name: 'Survival', price: '+7', desc: 'Personal fries or onion rings + coffee (white/black)' },
    { name: 'No Ragrets', price: '+8', desc: 'Personal fries or onion rings + any drinks' },
  ],
  superbowl: [
    { name: 'Falafel', price: 15, desc: 'Edamame falafel, mesclun, arugula, red onion, tomato, pickled cucumber, caper, avocado' },
    { name: 'Chicken', price: 15, desc: 'Baked chicken breast, mesclun, arugula, red onion, tomato, pickled cucumber, caper, avocado' },
  ],
  sides: [['Skin on fries', 8], ['Real onion rings', 8], ['Mozzarella sticks', 8]],
  addons: [['Buttermilk scrambled eggs', 5], ['Sunny egg', 2], ['Egg white', 3], ['Hashbrown', 2], ['Cheddar', 2], ['Halloumi', 5], ['Emmental', 2], ['Avocado', 2], ['Forged gras', 5]],
  schmears: [['Whipped cream cheese', '2 · 8'], ['Scallion cream cheese', '3 · 10'], ['Cinnamon roll cream cheese', '4 · 12'], ['Mixed berries jam', 2], ['Butter', 1], ['All sorts butter', 2], ['Vegemite', 3], ['Vegemite butter', 4], ['Peanut butter', 2], ['P.B.J', 4], ['Nutella', 2], ['Biscoff', 2], ['TMBH kaya', 2], ['TMBH kaya w/ sliced butter', 3]],
  coffee: [['Double espresso', 4.5, 5.5], ['Piccolo', 5.5, 6.5], ['Black', 5.5, 6.5], ['White', 6.5, 7.5], ['Mocha', 7, 8], ['Chai', 7, 8]],
  coffeeOpts: [['Oat milk', '+1'], ['Extra shot', '+1'], ['Dirty chai', '+1']],
  drinks: [['Tea', 3, 4.5], ['Sodas / bottled water', '', 3], ['Fresh O.J.', '', 6.5], ['Fresh lemonade', '', 6.5], ['Chocolate', 7, 8], ['P.B. shake', '', 7.5], ['Avocado smoothie', '', 7.5], ['Berry Boom smoothie', '', 7.5]],
  flavours: ['Plain', 'Sesame', 'All-sorts', 'Onion & garlic', 'Cheddar & jalapeño', 'Blueberry'],
};

const C = { ink: '#0b0b0b', paper: '#fbfaf6', yellow: '#f2a71b', green: '#3c9a48', red: '#c8312b', grey: '#3a3a3a' };
const F = {
  display: '"Anton", "Archivo Black", Impact, sans-serif',
  heavy: '"Archivo Black", Impact, sans-serif',
  mono: '"Space Mono", ui-monospace, monospace',
  western: '"Rye", "Archivo Black", serif',
  marker: '"Permanent Marker", cursive',
};

/* ---------- drawing helpers ---------- */
function fit(g, text, font, size, maxW) {
  let s = size;
  g.font = `${s}px ${font}`;
  while (g.measureText(text).width > maxW && s > 10) { s -= 2; g.font = `${s}px ${font}`; }
  return s;
}
function wrap(g, text, x, y, maxW, lh, maxLines = 9) {
  const words = text.split(' ');
  let line = '', n = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + ' ' + words[i] : words[i];
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, y + n * lh); n++; line = words[i];
      if (n >= maxLines) return n;
    } else line = test;
  }
  if (line) { g.fillText(line, x, y + n * lh); n++; }
  return n;
}
function pill(g, text, xRight, y, h, bg = C.ink, fg = C.paper) {
  g.font = `${Math.round(h * 0.58)}px ${F.heavy}`;
  const w = g.measureText(text).width + h * 0.9;
  g.fillStyle = bg; roundRect(g, xRight - w, y, w, h, h / 2); g.fill();
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, xRight - w / 2, y + h / 2 + 1);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function band(g, x, y, w, h, bg, text, fg, font = F.display, size = h * 0.78, align = 'center') {
  g.fillStyle = bg; g.fillRect(x, y, w, h);
  g.fillStyle = fg; g.textBaseline = 'middle';
  const s = fit(g, text, font, size, w - h * 0.6);
  g.font = `${s}px ${font}`;
  g.textAlign = align;
  g.fillText(text, align === 'center' ? x + w / 2 : x + h * 0.35, y + h / 2 + s * 0.04);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
}
function leaderRow(g, label, price, x, y, w, size, color = C.ink) {
  g.fillStyle = color;
  g.font = `${size}px ${F.heavy}`;
  const pw0 = g.measureText(String(price)).width;
  size = fit(g, label.toUpperCase(), F.heavy, size, w - pw0 - size * 1.2);
  g.font = `${size}px ${F.heavy}`;
  g.fillText(label.toUpperCase(), x, y);
  const lw = g.measureText(label.toUpperCase()).width;
  g.textAlign = 'right'; g.fillText(String(price), x + w, y);
  const pw = g.measureText(String(price)).width;
  g.textAlign = 'left';
  g.font = `${size * 0.8}px ${F.mono}`;
  g.globalAlpha = 0.45;
  const dot = g.measureText('·').width * 1.6;
  for (let dx = x + lw + 10; dx < x + w - pw - 10; dx += dot) g.fillText('·', dx, y);
  g.globalAlpha = 1;
}
const price = (p) => (typeof p === 'number' ? (Number.isInteger(p) ? String(p) : p.toFixed(1)) : p);

/* ---------- item card ---------- */
function card(g, it, x, y, w, h, opts = {}) {
  const pad = h * 0.08;
  g.fillStyle = opts.bg || C.paper; g.fillRect(x, y, w, h);
  const fg = opts.fg || C.ink;
  const nameSize = opts.nameSize || h * 0.25;
  const priceTxt = price(it.price);
  g.font = `${nameSize * 0.85}px ${F.heavy}`;
  const pw = g.measureText(priceTxt).width;
  g.fillStyle = fg;
  const s = fit(g, it.name.toUpperCase(), F.display, nameSize, w - pad * 3 - pw);
  g.font = `${s}px ${F.display}`;
  g.fillText(it.name.toUpperCase(), x + pad, y + pad + nameSize * 0.85);
  g.font = `${nameSize * 0.62}px ${F.heavy}`;
  g.textAlign = 'right';
  g.fillText(priceTxt, x + w - pad, y + pad + nameSize * 0.7);
  g.textAlign = 'left';
  let dy = y + pad + nameSize * 1.05;
  if (it.tag) pill(g, it.tag.toUpperCase(), x + w - pad, y + h - pad - h * 0.1, h * 0.1, opts.pill || C.ink, opts.bg || C.paper);
  if (it.note) { g.font = `${h * 0.075}px ${F.marker}`; g.fillStyle = C.red; g.fillText(it.note, x + pad, dy + h * 0.06); dy += h * 0.1; }
  g.fillStyle = opts.descColor || C.grey;
  const ds = opts.descSize || h * 0.088;
  g.font = `700 ${ds}px ${F.mono}`;
  wrap(g, it.desc.toUpperCase(), x + pad, dy + ds * 1.25, w - pad * 2, ds * 1.32, opts.descLines || 4);
}

/* ---------- pages ---------- */
function header(g, W, hh, left, right) {
  g.fillStyle = C.yellow; g.fillRect(0, 0, W, hh);
  g.fillStyle = C.ink; g.textBaseline = 'middle';
  g.font = `${hh * 0.86}px ${F.display}`;
  g.fillText(left, hh * 0.3, hh / 2 + 2);
  const lw = g.measureText(left).width;
  g.font = `${hh * 0.86}px ${F.display}`;
  g.fillText(right, hh * 0.3 + lw + hh * 0.28, hh / 2 + 2);
  g.textBaseline = 'alphabetic';
}

function pageGoat(items, extra, label) {
  return (g, W, H) => {
    const hh = H * 0.17, gap = 6;
    g.fillStyle = C.ink; g.fillRect(0, 0, W, H);
    header(g, W, hh, 'G.O.A.T', 'GREATEST OF ALL TIME');
    g.font = `${hh * 0.34}px ${F.heavy}`; g.fillStyle = C.ink; g.textAlign = 'right';
    g.fillText(label, W - hh * 0.3, hh * 0.62); g.textAlign = 'left';
    const cols = 4, rows = 2, cw = (W - gap * (cols + 1)) / cols, ch = (H - hh - gap * (rows + 1)) / rows;
    const cells = [...items, extra];
    cells.forEach((it, i) => {
      const cx = gap + (i % cols) * (cw + gap), cy = hh + gap + Math.floor(i / cols) * (ch + gap);
      if (it.draw) it.draw(g, cx, cy, cw, ch); else card(g, it, cx, cy, cw, ch);
    });
  };
}
const swapCard = { draw(g, x, y, w, h) {
  g.fillStyle = C.red; g.fillRect(x, y, w, h);
  g.fillStyle = C.paper;
  g.font = `${h * 0.2}px ${F.display}`;
  g.fillText('SWAP THE PROTEIN.', x + h * 0.08, y + h * 0.3);
  g.fillText('GO VEGETARIAN.', x + h * 0.08, y + h * 0.52);
  g.font = `700 ${h * 0.074}px ${F.mono}`;
  wrap(g, 'ALL PROTEINS ARE REPLACEABLE WITH VEGETARIAN OPTIONS LIKE FALAFEL OR SAUTÉED WILD MUSHROOMS. NO ADDITIONAL COST!', x + h * 0.08, y + h * 0.68, w - h * 0.16, h * 0.095, 3);
} };
const byoCard = { draw(g, x, y, w, h) {
  g.fillStyle = C.yellow; g.fillRect(x, y, w, h);
  g.fillStyle = C.ink;
  g.font = `${h * 0.1}px ${F.marker}`;
  g.fillText('Picky eater?', x + h * 0.08, y + h * 0.2);
  g.font = `${h * 0.19}px ${F.display}`;
  g.fillText('BUILD YOUR', x + h * 0.08, y + h * 0.44);
  g.fillText('OWN BAGEL', x + h * 0.08, y + h * 0.64);
  g.font = `700 ${h * 0.074}px ${F.mono}`;
  wrap(g, 'SCAN AND ASSEMBLE YOUR OWN DAMN BAGELWICH.', x + h * 0.08, y + h * 0.8, w - h * 0.16, h * 0.095, 2);
} };

function pageExclusive(g, W, H) {
  g.fillStyle = C.ink; g.fillRect(0, 0, W, H);
  const gap = 6, lw = W * 0.22;
  // Richie Rich panel
  g.fillStyle = C.green; g.fillRect(0, 0, lw, H * 0.5);
  g.fillStyle = C.yellow; g.textAlign = 'center';
  const rs = fit(g, 'Richie Rich', F.western, H * 0.17, lw * 0.88);
  g.font = `${rs}px ${F.western}`; g.fillText('Richie Rich', lw / 2, H * 0.31);
  g.fillStyle = C.ink; g.fillRect(0, H * 0.5, lw, H * 0.5);
  g.fillStyle = C.yellow;
  g.font = `${H * 0.15}px ${F.display}`; g.fillText('PUNGGOL', lw / 2, H * 0.7);
  g.fillStyle = C.paper; g.font = `${H * 0.1}px ${F.display}`; g.fillText('EXCLUSIVE', lw / 2, H * 0.86);
  g.textAlign = 'left';
  // the two exclusives
  const mx = lw + gap, mw = W * 0.44, ih = (H - gap * 3) / 2;
  MENU.exclusive.forEach((it, i) => card(g, it, mx, gap + i * (ih + gap), mw, ih, { nameSize: ih * 0.3, descSize: ih * 0.1, descLines: 3 }));
  // Happiest meal
  const rx = mx + mw + gap, rw = W - rx - gap;
  band(g, rx, gap, rw, H * 0.2, C.yellow, 'HAPPIEST MEAL', C.ink);
  const rowH = (H - H * 0.2 - gap * 5) / 3;
  MENU.meals.forEach((m, i) => {
    const y = gap * 2 + H * 0.2 + i * (rowH + gap);
    g.fillStyle = C.paper; g.fillRect(rx, y, rw, rowH);
    g.fillStyle = C.ink;
    g.font = `${rowH * 0.42}px ${F.display}`; g.fillText(m.name.toUpperCase(), rx + rowH * 0.25, y + rowH * 0.5);
    g.font = `${rowH * 0.38}px ${F.heavy}`; g.textAlign = 'right'; g.fillText(m.price, rx + rw - rowH * 0.25, y + rowH * 0.5); g.textAlign = 'left';
    g.font = `700 ${rowH * 0.16}px ${F.mono}`; g.fillStyle = C.grey;
    g.fillText(m.desc.toUpperCase(), rx + rowH * 0.25, y + rowH * 0.8);
  });
}

function pageBowls(g, W, H) {
  g.fillStyle = C.ink; g.fillRect(0, 0, W, H);
  const gap = 6, lw = W * 0.5;
  // SUPERBOWL
  g.fillStyle = C.green; g.fillRect(gap, gap, lw - gap, H * 0.2);
  g.fillStyle = C.ink; g.font = `italic ${H * 0.16}px ${F.heavy}`; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.fillText('SUPERBOWL', gap + (lw - gap) / 2, gap + H * 0.1 + 2);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const bw = (lw - gap * 2) / 2, bh = H - H * 0.2 - gap * 3 - H * 0.12;
  MENU.superbowl.forEach((it, i) => card(g, it, gap + i * (bw + gap), gap * 2 + H * 0.2, bw, bh, { nameSize: bh * 0.2, descSize: bh * 0.07, descLines: 5 }));
  g.fillStyle = C.paper; g.fillRect(gap, H - H * 0.12 - gap, lw - gap, H * 0.12);
  g.fillStyle = C.ink; g.font = `700 ${H * 0.04}px ${F.mono}`;
  g.fillText('CHOICE OF SAUCE  •  LEMON VINAIGRETTE OR YUZU SESAME', gap + H * 0.04, H - gap - H * 0.045);
  // sides + add-ons
  const rx = lw + gap, cw = (W - rx - gap * 2) / 2;
  [['HOUSE SIDES', MENU.sides, 'SERVED WITH SMOKED CHIPOTLE KETCHUP'], ['ADD-ONS', MENU.addons]].forEach(([title, rows, sub], c) => {
    const x = rx + c * (cw + gap);
    band(g, x, gap, cw, H * 0.16, C.red, title, C.paper);
    g.fillStyle = C.paper; g.fillRect(x, gap * 2 + H * 0.16, cw, H - H * 0.16 - gap * 3);
    let y = gap * 2 + H * 0.16 + H * 0.085;
    if (sub) { g.fillStyle = C.grey; g.font = `700 ${H * 0.028}px ${F.mono}`; g.fillText(sub, x + H * 0.04, y - H * 0.02); y += H * 0.07; }
    const rh = Math.min(H * 0.1, (H - y - gap - H * 0.03) / rows.length);
    rows.forEach(([n, p]) => { leaderRow(g, n, price(p), x + H * 0.04, y, cw - H * 0.08, rh * 0.62); y += rh; });
  });
}

function pageDrinks(g, W, H) {
  g.fillStyle = C.ink; g.fillRect(0, 0, W, H);
  const gap = 6, half = (W - gap * 3) / 2;
  const table = (x, title, bg, fg, rows, extra) => {
    band(g, x, gap, half, H * 0.22, bg, title, fg);
    g.fillStyle = C.paper; g.fillRect(x, gap * 2 + H * 0.22, half, H - H * 0.22 - gap * 3);
    const top = gap * 2 + H * 0.22 + H * 0.09, pad = H * 0.05;
    const hotX = x + half * 0.72, icedX = x + half - pad;
    g.fillStyle = C.ink; g.font = `${H * 0.036}px ${F.heavy}`; g.textAlign = 'right';
    g.fillText('HOT', hotX, top); g.fillText('ICED', icedX, top);
    g.textAlign = 'left';
    const avail = H - top - gap - H * (extra ? 0.12 : 0.04);
    const rh = Math.min(H * 0.075, avail / rows.length);
    rows.forEach(([n, hot, iced], i) => {
      const y = top + (i + 1) * rh;
      g.font = `${rh * 0.62}px ${F.heavy}`; g.fillText(n.toUpperCase(), x + pad, y);
      g.textAlign = 'right';
      if (hot !== '') g.fillText(price(hot), hotX, y);
      if (iced !== '') g.fillText(price(iced), icedX, y);
      g.textAlign = 'left';
    });
    if (extra) {
      g.font = `700 ${H * 0.034}px ${F.mono}`; g.fillStyle = C.grey;
      g.fillText(extra.map(([n, p]) => `${n.toUpperCase()} ${p}`).join('   ·   '), x + pad, H - gap - H * 0.045);
    }
  };
  table(gap, 'COFFEE', C.ink, C.paper, MENU.coffee, MENU.coffeeOpts);
  g.strokeStyle = C.paper; g.lineWidth = 4; g.strokeRect(gap + 2, gap + 2, half - 4, H * 0.22 - 4);
  table(gap * 2 + half, 'THIRST QUENCHERS', C.yellow, C.ink, MENU.drinks);
}

function pageSchmears(g, W, H) {
  g.fillStyle = C.ink; g.fillRect(0, 0, W, H);
  const gap = 6, lw = W * 0.56;
  band(g, gap, gap, lw - gap, H * 0.18, C.red, 'SCHMEARS', C.paper);
  g.fillStyle = C.paper; g.fillRect(gap, gap * 2 + H * 0.18, lw - gap, H - H * 0.18 - gap * 3);
  const cw = (lw - gap - H * 0.12) / 2, top = gap * 2 + H * 0.18 + H * 0.09, rh = (H - top - H * 0.04) / 7;
  MENU.schmears.forEach(([n, p], i) => {
    const c = Math.floor(i / 7), r = i % 7;
    leaderRow(g, n, price(p), gap + H * 0.04 + c * (cw + H * 0.04), top + r * rh, cw, rh * 0.55);
  });
  g.fillStyle = C.paper; g.font = `700 ${H * 0.03}px ${F.mono}`;
  g.textAlign = 'right'; g.fillText('CREAM CHEESE: SINGLE · 300G', lw - H * 0.04, gap + H * 0.11); g.textAlign = 'left';
  // Build your own
  const rx = lw + gap, rw = W - rx - gap;
  g.fillStyle = C.paper; g.fillRect(rx, gap, rw, H - gap * 2);
  g.fillStyle = C.ink;
  g.font = `${H * 0.2}px ${F.display}`;
  g.fillText('BUILD YOUR', rx + H * 0.05, gap + H * 0.22);
  g.fillText('OWN BAGEL', rx + H * 0.05, gap + H * 0.43);
  band(g, rx + H * 0.05, gap + H * 0.5, rw * 0.36, H * 0.09, C.yellow, 'BAGEL FLAVOURS', C.ink, F.heavy, H * 0.05);
  g.fillStyle = C.ink; g.font = `${H * 0.045}px ${F.heavy}`;
  MENU.flavours.forEach((f, i) => {
    const c = i % 2, r = Math.floor(i / 2);
    g.fillText('◉  ' + f.toUpperCase(), rx + H * 0.05 + c * rw * 0.44, gap + H * 0.69 + r * H * 0.085);
  });
  g.font = `700 ${H * 0.03}px ${F.mono}`; g.fillStyle = C.grey;
  g.fillText('PICK A BAGEL, THEN ADD-ONS, PROTEINS, SCHMEARS, GREENS, PICKLES & CONDIMENTS', rx + H * 0.05, H - gap - H * 0.035);
}

const PAGES = [
  pageGoat(MENU.goat.slice(0, 7), swapCard, '1 / 2'),
  pageGoat(MENU.goat.slice(7), byoCard, '2 / 2'),
  pageExclusive,
  pageBowls,
  pageDrinks,
  pageSchmears,
];

/* ---------- screen ---------- */
export function createMenuScreen(THREE, aspect, { hold = 6.5, slide = 0.8 } = {}) {
  const H = 640, W = Math.round(H * aspect);
  const pages = PAGES.map(() => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; });
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const og = out.getContext('2d');
  const tex = new THREE.CanvasTexture(out);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const render = () => pages.forEach((c, i) => PAGES[i](c.getContext('2d'), W, H));
  const fonts = ['Anton', 'Archivo Black', 'Space Mono', 'Rye', 'Permanent Marker'].map((f) => document.fonts.load(`40px "${f}"`));
  render();
  Promise.all(fonts).then(() => { render(); draw(); });

  let idx = 0, t = 0;
  function draw(k = 0) {
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    og.fillStyle = '#000'; og.fillRect(0, 0, W, H);
    og.drawImage(pages[idx], -e * W, 0);
    if (k > 0) og.drawImage(pages[(idx + 1) % pages.length], W - e * W, 0);
    // page dots
    const n = pages.length, r = H * 0.012, cx = W - H * 0.04 - (n - 1) * r * 3.2, cy = H - H * 0.03;
    for (let i = 0; i < n; i++) {
      og.beginPath(); og.arc(cx + i * r * 3.2, cy, r, 0, Math.PI * 2);
      og.fillStyle = i === (k > 0.5 ? (idx + 1) % n : idx) ? C.yellow : 'rgba(255,255,255,.35)'; og.fill();
    }
    tex.needsUpdate = true;
  }
  draw();

  return {
    texture: tex,
    size: [W, H],
    tick(dt) {
      t += dt;
      if (t < hold) return;
      const k = Math.min(1, (t - hold) / slide);
      draw(k);
      if (k >= 1) { idx = (idx + 1) % pages.length; t = 0; draw(0); }
    },
    next() { t = hold; },
  };
}
