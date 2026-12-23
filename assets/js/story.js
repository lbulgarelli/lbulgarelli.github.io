// Tell the opening story: a question falls into a sea of people, and what happens to it follows the scroll.
import { colorOf } from './color.js';
import { easeInOut as ease } from './easing.js';

const $ = selector => document.querySelector(selector), canvas = $('canvas'), ctx = canvas.getContext('2d');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const part = (s, a, b) => ease(clamp((s - a) / (b - a)));
const mix = (a, b, t) => a + (b - a) * t;
const scenes = [...document.querySelectorAll('.scene')], said = $('.question');
let W, H, small, dots = [], drops = [], waves, floor, deep, people, s = 0, taken = 0, pours = [], c = 0, glide, lights, reds, reddening, picked = [], furthest, p = 0, groups = [], ink, line = [], grain;

// List the spots that some drawn text covers, in random order.
function inkOf(pen) {
  const px = pen.getImageData(0, 0, W, H).data, ink = [];
  const gap = pen.gap || 2;
  for (let y = 0; y < H; y += gap) for (let x = 0; x < W; x += gap) if (px[(y * W + x) * 4 + 3] > 128) ink.push([x, y]);
  for (let i = ink.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [ink[i], ink[j]] = [ink[j], ink[i]]; }
  return ink;
}
// Keep an even scatter of at most this many spots, so the letters fill without holes or clumps.
function scatter(spots, count, least) {
  for (let gap = Math.max(least, Math.sqrt(spots.length / count) * .8); ; gap *= 1.05) {
    const near = new Uint8Array(W * H), kept = [], g = Math.ceil(gap);
    for (const [x, y] of spots) {
      if (near[y * W + x]) continue;
      kept.push([x, y]);
      for (let b = -g; b <= g; b++) for (let a = -g; a <= g; a++) {
        if (a * a + b * b < gap * gap && x + a >= 0 && x + a < W && y + b >= 0 && y + b < H) near[(y + b) * W + x + a] = 1;
      }
    }
    if (kept.length <= count) return { kept, gap };
  }
}
function paper() {
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  pen.canvas.width = W; pen.canvas.height = H;
  return pen;
}

// Fill the water evenly with people, and decide which part of the sentence reaches each one.
function layout() {
  W = canvas.clientWidth; H = canvas.clientHeight;
  // Count a phone as small when it's held sideways too.
  small = W < 600 || H < 450;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = W * ratio; canvas.height = H * ratio; ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  // Put the floor just past the bottom edge, so the water fills the page to the end. On short
  // screens, keep the water low enough for the talk and the people left out to fit above it.
  const round = small ? 21 : 30, lowest = selector => Math.max(...[...document.querySelectorAll(selector)].map(e => e.getBoundingClientRect().bottom));
  floor = H + 6; deep = clamp(floor - lowest('.chat > *') - round * 2 - 6 - H * .03, H * .2, H * .37);

  // Spell the advice as large as it fits between the words above it and the names of the people
  // left out, on one line or two. The water is about half as deep while the advice is up.
  const pen = paper(), names = Math.max(...[...$('.out').children].map(e => e.offsetHeight));
  const above = lowest('.caption > p') + 36, below = floor - deep * .52 - H * .03 - round * 2 - 18 - names - 12;
  pen.font = '800 100px Manrope, sans-serif';
  const fits = (W < 700 ? [['Drink more', 'water.'], ['Drink more water.']] : [['Drink more water.']]).map(lines => {
    const tall = (lines.length - 1) * 1.05 + .85, wide = Math.max(...lines.map(l => pen.measureText(l).width)) / 100;
    return { lines, tall, size: Math.min(W * .88 / wide, Math.max(below - above, 30) / tall, 150) };
  });
  const { lines, tall: high, size } = fits.reduce((a, b) => b.size > a.size ? b : a), half = high * size / 2;
  const center = Math.max(above + half, Math.min(H * .47, below - half));
  pen.font = `800 ${size}px Manrope, sans-serif`; pen.textAlign = 'center'; pen.textBaseline = 'middle';
  lines.forEach((l, i) => pen.fillText(l, W / 2, center + (i - (lines.length - 1) / 2) * size * 1.05));
  const advice = inkOf(pen);
  // Find where the page puts each word of the last sentence, then share its spots out evenly.
  const total = small ? 2800 : 6800, spell = small ? 950 : 2300, gold = small ? 600 : 1500, others = small ? 600 : 1500;
  const near = document.createRange(), [first, asks, comma, , rest] = $('.mission').childNodes, final = paper(), style = getComputedStyle($('.mission'));
  final.font = `800 ${style.fontSize} Manrope, sans-serif`; final.letterSpacing = style.letterSpacing; final.gap = 1;
  line = { font: final.font, spacing: style.letterSpacing, words: [] };
  for (const node of [first, asks.firstChild, comma, rest]) for (const { 0: word, index } of node.data.matchAll(/\S+/g)) {
    near.setStart(node, index); near.setEnd(node, index + word.length);
    const box = near.getBoundingClientRect(), y = box.top + final.measureText(word).fontBoundingBoxAscent;
    final.fillText(word, box.left, y);
    line.words.push({ word, x: box.left, y, you: node.parentNode === asks, late: node === comma || node === rest });
  }
  const { kept, gap } = scatter(inkOf(final), spell + gold + others, small ? 2.4 : 3), box = asks.getBoundingClientRect();
  grain = gap * .62;
  // The sentence comes in two parts: up to "asks", and what the people left out add at the end.
  const tall = parseFloat(style.fontSize), base = line.words.find(w => w.you).y;
  const isLast = ([x, y]) => y >= base + tall * .3 || x >= box.right && y >= base - tall * .77;
  const isAsks = at => !isLast(at) && at[0] >= box.left && at[1] >= base - tall * .77;
  const word = kept.filter(isAsks), early = kept.filter(at => !isLast(at) && !isAsks(at)), last = kept.filter(isLast);

  const long = Math.max(W * .55, 430);
  // Long waves travel faster than short ones, and none of them can move the floor up or down.
  waves = [[1, .036, 0], [.53, .014, 2.1], [.29, .006, 4.4]].map(([size, height, start]) => {
    const k = 2 * Math.PI / (long * size);
    return { k, height: height * H, start, speed: Math.sqrt(k * Math.tanh(k * deep)) };
  });
  const pace = 1.35 / waves[0].speed;
  waves.forEach(w => w.speed *= pace);
  const person = (x, q) => ({ x, q, sway: waves.map(w => {
    const up = w.k * deep * (1 - q), all = Math.sinh(w.k * deep);
    return [w.height * Math.cosh(up) / all, w.height * Math.sinh(up) / all];
  }) });

  // Mix each color with the sea's blue in steps, from all blue to all color. Blue against red
  // and gold stays easy to tell apart for colorblind people, in lightness as well as color.
  const rgb = element => colorOf(element).map(value => value * 255), blue = rgb(canvas);
  people = getComputedStyle(canvas).color; ink = getComputedStyle(document.body).color;
  const between = (color, start = blue) => Array.from({ length: 13 }, (_, n) => `rgb(${start.map((g, c) => Math.round(mix(g, color[c], n / 12)))})`);
  lights = between(rgb(asks));
  // Turn each word into its own drop, which lands right below the word.
  const ask = paper(), look = getComputedStyle(said), text = said.firstChild;
  ask.font = `800 ${look.fontSize} Manrope, sans-serif`; ask.letterSpacing = look.letterSpacing; ask.gap = 1;
  const ache = rgb($('.caption strong'));
  reds = between(ache); reddening = between(ache, rgb(document.body));
  drops = [...text.data.matchAll(/\S+/g)].map(({ 0: word, index }, i) => {
    near.setStart(text, index); near.setEnd(text, index + word.length);
    const box = near.getBoundingClientRect();
    ask.fillText(word, box.left, box.top + ask.measureText(word).fontBoundingBoxAscent);
    return { box, from: { x: box.left + box.width / 2, y: box.top + box.height / 2 }, start: .72 + i * .05, late: i * .05, size: (small ? 2.5 : 3.5) + Math.sqrt(word.length) * 1.1, letters: [], wet: false, splash: -1e9 };
  });
  drops.forEach(d => {
    d.x = d.from.x;
    d.way = Array.from({ length: 21 }, (_, n) => person(d.x, n / 20 * .05));
  });
  // Break the words into points, each with its own place in its word's drop.
  inkOf(ask).slice(0, small ? 1300 : 3600).forEach(([x, y]) => {
    const d = drops.find(({ box }) => x >= box.left - 1 && x <= box.right + 1 && y >= box.top && y <= box.bottom);
    if (!d) return;
    const turn = Math.random() * 7, out = Math.sqrt(Math.random()) * (d.size - 1.5);
    d.letters.push({ x, y, late: Math.random(), dx: Math.cos(turn) * out, dy: Math.sin(turn) * out });
  });

  dots = Array.from({ length: total }, (_, i) => {
    // Nudge each one off the even spacing, so the water doesn't look woven.
    const nudge = () => (Math.random() + Math.random() - 1) * 11;
    const d = person((i * .7548776662 % 1) * (W + 120) - 60 + nudge(), clamp(i * .5698402910 % 1 + nudge() / deep));
    // Red fits the advice. Gold is like you: it doesn't, but nobody can tell until you say so.
    d.part = i < spell ? 0 : i < spell + gold ? 1 : i < spell + gold + others ? 2 : -1;
    d.late = Math.random() * .3;
    return d;
  });

  // Give people their places in the last sentence. Gold writes "asks", every color mixes in the
  // rest of the first part, and a few of each join the people left out in the last line.
  const [red, yellow, blues] = [0, 1, 2].map(n => dots.filter(d => d.part === n));
  const crowd = small ? 45 : 60, seats = [...last], outsiders = Array.from({ length: crowd * 4 }, (_, i) => seats.pop() || last[i % last.length]);
  const seat = (at, end, ...from) => { const d = from.find(pool => pool.length)?.pop(); if (d) { d.last = at; d.end = end; } };
  word.forEach(at => seat(at, false, yellow));
  early.forEach((at, i) => seat(at, false, [red, yellow, red, blues][i % 4], red, blues));
  seats.slice(0, small ? 130 : 480).forEach((at, i) => seat(at, true, [red, yellow, blues][i % 3], red, blues));

  // Gather the people left out into round drops, one for each name, evenly spaced inside.
  groups = [...$('.out').children].map((e, i, all) => {
    const x = W * (i + .5) / all.length;
    return { e, round, middle: person(x, 0), start: i * .08, people: Array.from({ length: crowd }, (_, n) => {
      // Turn by the same angle each time and step outwards, like seeds in a sunflower.
      const turn = n * 2.39996, out = Math.sqrt((n + .5) / crowd) * round;
      return { dx: Math.cos(turn) * out, dy: Math.sin(turn) * out, late: Math.random() * .16, to: outsiders.pop(), home: person(Math.random() * W, .08 + Math.random() * .8) };
    }) };
  });

  // Match the red people to the letters of the advice from left to right, so they rise and
  // fall back almost straight instead of crossing the page.
  picked = dots.filter(d => d.part === 0).sort((a, b) => a.x - b.x);
  picked.map((_, i) => advice[i % advice.length]).sort((a, b) => a[0] - b[0]).forEach((at, i) => picked[i].to = at);

  // Find who is close enough to pass the red to whom.
  for (const d of picked) { d.slow = .5 + Math.random(); d.costs = []; d.near = []; }
  picked.forEach((a, i) => {
    for (let j = i + 1; j < picked.length; j++) {
      const b = picked[j], away = (a.x - b.x) ** 2 + ((a.q - b.q) * deep) ** 2;
      if (away < 1300) { a.near.push([b, away]); b.near.push([a, away]); }
    }
  });
  furthest = 1;
  drops.forEach((_, i) => pass(i, d => Math.hypot(d.x - drops[i].x, d.q * deep)));
  furthest = Math.max(...picked.map(d => Math.min(...d.costs)).filter(isFinite));
  picked.forEach(settle);
  // Each message you send drops gold straight down from its bubble. Find who it reaches first.
  const golds = dots.filter(d => d.part === 1);
  golds.forEach(d => d.gold = []);
  pours = [...$('.chat').querySelectorAll('button')].map((e, i) => {
    const box = e.getBoundingClientRect(), x = box.left + box.width / 2;
    const away = golds.map(d => Math.hypot(d.x - x, d.q * deep)), most = Math.max(...away);
    golds.forEach((d, n) => d.gold[i] = away[n] / most * .85 + Math.random() * .15);
    // The first message reaches the people around it, and the next one the rest.
    return { x, y: box.bottom - 8, way: person(x, 0), start: [.06, .5][i], reach: [.5, 1.2][i], wet: true, splash: -1e9 };
  });
}

// Pass one drop's red from person to person, starting with the ones it touches. Short steps
// are much cheaper than long ones, so it always moves through close neighbors.
function pass(i, away) {
  for (const d of picked) d.costs[i] = Infinity;
  const gaps = picked.map(away), closest = Math.min(...gaps), steps = Array.from({ length: 400 }, () => []);
  // Sort the waiting ones into rough steps by cost, which is much faster than a full search.
  const wait = (d, cost) => { if (cost < d.costs[i]) { d.costs[i] = cost; steps[Math.min(399, cost / 60 | 0)].push([d, cost]); } };
  picked.forEach((d, n) => { if (gaps[n] < Math.max(drops[i].size + 4, closest + 2)) wait(d, 0); });
  for (const step of steps) for (const [d, cost] of step) {
    if (cost > d.costs[i]) continue;
    for (const [other, gap] of d.near) wait(other, cost + gap * other.slow);
  }
}
// Give each person the red from whichever drop gets to them first. Later words start later.
function settle(d) {
  d.order = Math.min(...drops.map((drop, i) => d.costs[i] / furthest * .7 + drop.late));
}

// Drop from 0 to 1 and bounce a few times, lower each time.
function bounce(v) {
  if (v < .36) return (v / .36) ** 2;
  if (v < .7) return 1 - .3 * (1 - ((v - .53) / .17) ** 2);
  if (v < .9) return 1 - .1 * (1 - ((v - .8) / .1) ** 2);
  return 1;
}

// Move a person the way water does: in circles near the top, only side to side at the floor.
function float(d, t, level, now) {
  let dx = 0, up = 0;
  for (let i = 0; i < waves.length; i++) {
    const w = waves[i], turn = w.k * d.x - w.speed * t + w.start;
    dx -= d.sway[i][0] * Math.sin(turn); up += d.sway[i][1] * Math.cos(turn);
  }
  // Spread rings from where each drop lands.
  for (const list of [drops, pours]) for (const drop of list) {
    const since = (now - drop.splash) / 1000, away = Math.abs(d.x - drop.x);
    if (since < 5 && away < since * 230) up += 9 * Math.exp(-since * .9 - away / 380) * Math.sin(away * .045 - since * 9) * (1 - d.q) ** 2;
  }
  return { x: d.x + dx * level, y: floor - ((1 - d.q) * deep + up) * level };
}

// Find the top of the water right below a fixed spot, wherever the waves have moved it from.
function surface(d, t, level, now) {
  let at, x = d.x;
  for (let i = 0; i < 4; i++) { at = float({ ...d, x }, t, level, now); x += d.x - at.x; }
  return at.y;
}

function draw(now) {
  // Scroll the page to where a pressed message plays out.
  if (glide) {
    const g = clamp((now - glide.start) / 2200);
    scrollTo(0, mix(glide.from, glide.to, ease(g)));
    if (g === 1) glide = null;
  }
  // Hold the story still for a while under the advice, so the people it left out get their
  // turn, and again in the talk, so scrolling plays the talk forwards and backwards.
  p += (scrollY / H - p) * (still ? 1 : .14);
  s = p - clamp(p - 3.45, 0, .9) - clamp(p - 5.5, 0, .9); c = clamp((p - 5.5) / .9);
  const t = still ? 0 : now / 1000;

  scenes.forEach(e => {
    const a = Math.min(part(s, +e.dataset.in, +e.dataset.in + .22), 1 - part(s, +e.dataset.out, +e.dataset.out + .22));
    e.style.opacity = a; e.style.visibility = a > .02 ? 'visible' : 'hidden';
  });

  // Swap the question for its points, and clear the line above it too.
  said.style.opacity = said.previousElementSibling.style.opacity = 1 - part(s, .1, .2);

  // Fill the water from the floor up, and lower it by as many people as have left. When the
  // advice falls back in it grows again, but it only fills up once everyone is let in.
  ctx.clearRect(0, 0, W, H);
  const joined = part(s, 6.25, 6.7), seen = part(s, .02, .25), level = part(s, .02, .75) * (1 - taken / dots.length - .14 * part(s, 1.95, 2.55) * (1 - joined)), mixed = clamp((s - 1.07) / .9);
  // Fill in behind the points at the end, so the last sentence is easy to read.
  const written = part(s, 5.85, 6.1), finished = part(s, 7.2, 7.4);
  if (written) {
    ctx.font = line.font; ctx.letterSpacing = line.spacing;
    for (const w of line.words) { ctx.globalAlpha = w.late ? finished : written; ctx.fillStyle = w.you ? lights[12] : ink; ctx.fillText(w.word, w.x, w.y); }
  }
  taken = 0;
  if (seen > 0) {
    const tints = reds.map(() => new Path2D()), golds = lights.map(() => new Path2D()), rest = new Path2D();
    // Each message you send carries gold into the sea, spreading as far as the page has scrolled.
    const spread = pours.map(pour => clamp((c - pour.start - .14) / (.24 + (pour.reach > 1) * .1)) * pour.reach);
    for (const d of dots) {
      let { x, y } = float(d, t, level, now), r = small ? 1.5 : 1.8, path = rest;
      if (d.part >= 0) {
        // The advice takes the people it fits, and holds them while the people left out show up.
        // Then it lets them fall back in and fill the sea again.
        const up = d.part ? 0 : part(s, 1.95 + d.late, 2.25 + d.late) * (1 - part(s, 3.65 + d.late, 4 + d.late));
        // At the end every color rises to write the mission up to "asks". The few in the last
        // line wait until the people left out are in.
        const from = d.end ? 6.8 : 5.35, g = d.last ? part(s, from + d.late, from + .35 + d.late) : 0;
        const full = d.part === 1 ? Math.max(...spread.map((v, i) => (v - d.gold[i]) / .12)) : (mixed * 1.2 - d.order) / .12;
        const n = Math.round(ease(clamp(full)) * 12);
        taken += up + g;
        if (d.part === 1) r *= 1 + n / 40;
        if (up) { x = mix(x, d.to[0], up); y = mix(y, d.to[1], up); r = mix(r, small ? 1.6 : 2.3, up); }
        if (g) { x = mix(x, d.last[0], g); y = mix(y, d.last[1], g); r = mix(r, grain, g); }
        if (d.part < 2) path = d.part ? golds[n] : tints[n];
      }
      path.moveTo(x + r, y); path.arc(x, y, r, 0, 7);
    }
    const quiet = mix(1, .75, part(s, 1.95, 2.55) - part(s, 5.35, 5.8)), calm = part(s, 4, 4.3) - part(s, 5.2, 5.6);
    ctx.fillStyle = people; ctx.globalAlpha = seen * quiet; ctx.fill(rest);
    // Hold the red back a little during the talk, so the gold stands out when it lights up.
    tints.forEach((path, n) => { ctx.globalAlpha = seen * mix(.95, .6, calm); ctx.fillStyle = reds[n]; ctx.fill(path); });
    golds.forEach((path, n) => { ctx.globalAlpha = seen * mix(quiet, .95, n / 12); ctx.fillStyle = lights[n]; ctx.fill(path); });
  }

  // Pull each word together, turning red on the way, then let it fall and run out as its
  // color moves on to the people it touched.
  drops.forEach((d, i) => {
    const { x, y } = d.from, sunk = clamp((s - d.start - .35) / .16);
    const fall = clamp((s - d.start) / .35) ** 2, step = sunk * 20;
    const a = float(d.way[Math.floor(step)], t, level, now), b = float(d.way[Math.ceil(step)], t, level, now);
    if (fall < 1) d.wet = false;
    else if (!d.wet) {
      // Start the red from the people under the drop at this moment, wherever the waves have them.
      d.wet = true;
      if (!still) d.splash = now;
      if (sunk < 1) {
        pass(i, p => { const at = float(p, t, level, now); return Math.hypot(at.x - x, at.y - a.y); });
        picked.forEach(settle);
      }
    }
    if (s <= .08 || sunk >= 1) return;
    let share = 1;
    if (s < d.start) {
      const path = new Path2D(), r = small ? 1 : 1.5;
      share = 0;
      for (const l of d.letters) {
        const g = ease(clamp((s - d.start + .54 - l.late * .2) / .34));
        share += g / d.letters.length;
        const px = mix(l.x, x + l.dx, g), py = mix(l.y, y + l.dy, g);
        path.moveTo(px + r, py); path.arc(px, py, r, 0, 7);
      }
      ctx.globalAlpha = part(s, .08, .18); ctx.fillStyle = reddening[Math.min(12, Math.round(share * 12))]; ctx.fill(path);
    }
    ctx.globalAlpha = 1 - sunk; ctx.fillStyle = reds[12];
    ctx.beginPath();
    ctx.arc(x, mix(y, mix(a.y, b.y, step % 1), fall), mix(d.size * Math.sqrt(share), 1.8, sunk), 0, 7);
    ctx.fill();
  });

  // Show each message, and let its gold drop fall and sink, only as far as the page has scrolled.
  for (const e of $('.chat').querySelectorAll('[data-at]')) {
    const a = part(c, +e.dataset.at, +e.dataset.at + .06);
    e.style.opacity = a; e.style.visibility = a > .02 ? '' : 'hidden';
  }
  pours.forEach(pour => {
    const fall = clamp((c - pour.start) / .14) ** 2, sunk = clamp((c - pour.start - .14) / .04);
    if (fall < 1) pour.wet = false;
    else if (!pour.wet) { pour.wet = true; if (!still) pour.splash = now; }
    if (!fall || sunk === 1) return;
    ctx.globalAlpha = 1 - sunk; ctx.fillStyle = lights[12];
    ctx.beginPath(); ctx.arc(pour.x, mix(pour.y, surface(pour.way, t, level, now), fall) + sunk * 14, small ? 6 : 8, 0, 7); ctx.fill();
  });

  // Let the people left out come down from below the advice to the water and bounce off, over
  // and over, without getting in. They float there, hollow because nobody counted them, until the mission
  // is written up to "asks". Then they fill up, sink in with everyone else, and finish it.
  const turn = clamp((p - 3.25) / 1.05);
  $('.few').style.opacity = part(turn, .05, .25);
  groups.forEach(g => {
    const top = surface(g.middle, t, level, now), v = clamp((turn - g.start) / .6), shown = part(v, 0, .12);
    // Name each group once it has settled, and keep the name above it as it bobs.
    g.e.style.opacity = part(v, .74, .92);
    g.e.style.transform = `translate(${clamp(g.middle.x, g.e.offsetWidth / 2 + 8, W - g.e.offsetWidth / 2 - 8)}px, ${top - g.round * 2 - (small ? 14 : 18)}px) translate(-50%, -100%)`;
    if (!shown) return;
    // Each drop opens up as it falls, and stays round as it bobs just above the water.
    const path = new Path2D(), open = mix(.2, 1, part(v, 0, .3)), middle = mix(H * .6, top - g.round - 6, bounce(clamp(v / .84)));
    for (const one of g.people) {
      const sink = part(s, 6.25 + one.late, 6.55 + one.late), rise = part(s, 6.8 + one.late, 7.15 + one.late), home = float(one.home, t, level, now);
      const x = mix(mix(g.middle.x + one.dx * open, home.x, sink), one.to[0], rise), y = mix(mix(middle + one.dy * open, home.y, sink), one.to[1], rise);
      const r = mix(small ? 1.7 : 2.1, grain, rise);
      path.moveTo(x + r, y); path.arc(x, y, r, 0, 7);
    }
    ctx.globalAlpha = shown * (1 - finished); ctx.strokeStyle = ink; ctx.lineWidth = small ? 1 : 1.3; ctx.stroke(path);
    ctx.globalAlpha = shown * joined; ctx.fillStyle = ink; ctx.fill(path);
  });
  ctx.globalAlpha = 1;
  // Keep the hint and the name in the corner on the whole way, until the ending shows the name.
  const left = 1 - part(s, 7.3, 7.45), name = $('.name').style;
  $('.hint').style.opacity = name.opacity = left; name.visibility = left > .02 ? '' : 'hidden';
  requestAnimationFrame(draw);
}

// Pressing a message scrolls the page through it. Scrolling by hand takes over at any time.
$('.chat').addEventListener('click', e => {
  if (e.target.tagName !== 'BUTTON') return;
  const to = (5.5 + (e.target.dataset.at ? 1 : .46) * .9) * H;
  if (scrollY < to) { if (still) scrollTo(0, to); else glide = { from: scrollY, to, start: performance.now() }; }
});
for (const kind of ['wheel', 'touchstart', 'keydown']) addEventListener(kind, () => glide = null, { passive: true });

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', layout);
document.fonts.ready.then(() => { layout(); p = scrollY / H; requestAnimationFrame(draw); new ResizeObserver(layout).observe(canvas); });
