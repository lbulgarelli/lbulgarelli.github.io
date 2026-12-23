// Draw the wave across the Work cards, and let a question's paint melt down into its claims card.
import { colorOf } from './color.js';
import { onWaveUpdate, travel, updateWave, workEdgeAt } from './copan-ripple.js';
import { clamp, easeInOut, span } from './easing.js';
import { PaintMelt } from './paint-melt.js';

// Find the stack of question cards, the strip that sets the wave's width, and the claims card.
const stack = document.querySelector('.questions');
const strip = stack.querySelector('.still');
const box = stack.querySelector('[data-work-claims]');
const toggle = stack.querySelector('[data-work-toggle]');
const card = box.previousElementSibling;
const cards = Array.from(stack.querySelectorAll('.question'), element => ({
  element,
  band: element.querySelector('.live .water'),
  line: element.querySelector('.live .line')
}));

// Find the parts of the claims card that the opening draws or uncovers.
const body = box.querySelector('.card');
const content = box.querySelector('.copy');
const canvas = box.querySelector('[data-melt]');
const bandPaths = box.querySelectorAll('.water');
const linePaths = box.querySelectorAll('.line');

// Open the card in this many seconds: the paint melts down it while the wave runs on.
const openSeconds = 0.9;

// Fade each line of text in over this many seconds.
const fadeSeconds = 0.08;

// Fold the card away faster than it came.
const closeSeconds = 0.45;

// Pulse the line's tip once for every this many pixels the drop comes down, by up to this many.
const pulseLength = 90;
const pulseReach = 26;

// Run the open band this far past the card's foot, so its rounded tip stays out of sight.
const runOff = 80;

// Match the cards' rounded corners.
const cornerRadius = 26;

// Follow the state of the claims card: closed, opening, open or closing.
const motionPreference = window.matchMedia('(prefers-reduced-motion: no-preference)');
let mode = 'closed';
let elapsed = 0;
let previousFrame = 0;
let frame = 0;
let isFollowing = false;
let closingHeight = 0;
let melt = null;

// Remember how far the wave had run on when the current movement began.
let travelFrom = 0;

// Read widths unrounded, so the wave never sticks out past a card by part of a pixel.
const widthOf = element => element.getBoundingClientRect().width;

// Write a point the way svg paths expect it.
const point = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;

function setPaths(paths, shape) {
  // Give the same shape to every svg that shows a part of it.
  for (const path of paths) path.setAttribute('d', shape);
}

function waveOf(element) {
  // Continue one wave through every card, measured from the top of the stack.
  const stripWidth = strip.clientWidth;
  const left = widthOf(element) - stripWidth;
  const top = element.offsetTop;
  return {
    edge: y => left + workEdgeAt(top + y, stripWidth),
    line: y => left + workEdgeAt(top + y, stripWidth, -1)
  };
}

function drawCards() {
  // Measure every card before drawing any, so the page is laid out only once.
  const shapes = cards.map(({ element }) => ({
    ...waveOf(element),
    width: widthOf(element),
    height: element.offsetHeight
  }));

  // Fill each card's stretch of the wave, and draw the line that travels against it.
  shapes.forEach(({ edge, line, width, height }, index) => {
    const heights = Array.from({ length: 61 }, (_, step) => height * step / 60);
    const side = heights.map(y => point(edge(y), y)).join('L');
    cards[index].band.setAttribute('d', `M${side}L${width} ${height}L${width} 0Z`);
    cards[index].line.setAttribute('d', `M${heights.map(y => point(line(y), y)).join('L')}`);
  });
}

function measureClaims() {
  // Read the claims card's size once per frame for everything that is drawn in it.
  return {
    width: widthOf(box),
    height: content.offsetHeight,
    indent: box.offsetLeft - card.offsetLeft,
    stripWidth: strip.clientWidth,
    gap: box.offsetTop - card.offsetTop - card.offsetHeight,
    top: card.offsetTop + card.offsetHeight - box.offsetTop - cornerRadius,
    ...waveOf(box)
  };
}

function noseLength(size, tip) {
  // Round the dark band's tip over this much of its length. Keep it below the question, so the
  // band leaves the question as wide as the wave there and only then narrows into a drop.
  return Math.max(1, Math.min(size.stripWidth * 0.9, 70, tip + size.gap));
}

function bandAt(size, tip, y) {
  // Return the dark band's two sides at this height, rounding its tip like a heavy drop.
  const nose = noseLength(size, tip);
  const into = clamp((y - (tip - nose)) / nose);
  const narrowing = Math.sqrt(1 - into * into);
  const middle = (size.edge(y) + size.width) / 2;
  const half = (size.width - size.edge(y)) / 2 * narrowing;
  return { left: middle - half, right: middle + half };
}

function ribbon(points) {
  // Outline a line that can change width, given its middle and half its width at each point.
  const sides = [[], []];
  points.forEach(({ x, y, half }, index) => {
    const before = points[Math.max(0, index - 1)];
    const after = points[Math.min(points.length - 1, index + 1)];
    const [alongX, alongY] = [after.x - before.x, after.y - before.y];
    const length = Math.hypot(alongX, alongY) || 1;
    const [outX, outY] = [alongY / length * half, -alongX / length * half];
    sides[0].push(point(x + outX, y + outY));
    sides[1].push(point(x - outX, y - outY));
  });
  return `M${sides[0].join('L')}L${sides[1].reverse().join('L')}Z`;
}

function drawBand(size, tip, settle = (x, y) => y) {
  // Leave the band undrawn until its tip comes out from behind the question.
  if (tip <= size.top) {
    setPaths(bandPaths, '');
    setPaths(linePaths, '');
    return;
  }

  // Trace both sides of the band from the question down to its tip.
  const heights = Array.from({ length: 161 }, (_, step) => size.top + (tip - size.top) * step / 160);
  const place = (x, y) => point(x, settle(x, y));
  const left = heights.map(y => place(bandAt(size, tip, y).left, y));
  const right = heights.map(y => place(bandAt(size, tip, y).right, y));
  setPaths(bandPaths, `M${left.join('L')}L${right.reverse().join('L')}Z`);

  // Bring the line down beside the drop, bending in with it and thinning to a point near its tip.
  // Start thinning below the question, so the line leaves it at full width.
  const nose = noseLength(size, tip);

  // Let the line's tip gather, short and round, then reach out, long and thin, over and over as the
  // drop comes down. Each pulse is too small for its length to ever pull the tip back up. Calm it
  // over the last stretch, so the tip runs straight on to the card's foot instead of waiting there.
  const calm = clamp((size.height - tip) / pulseLength);
  const gathered = calm * (1 - Math.cos(2 * Math.PI * (tip + size.gap) / pulseLength)) / 2;
  const lineEnd = tip - nose * 0.15 - pulseReach * gathered;
  const thinning = Math.max(1, Math.min(nose * (0.85 - 0.45 * gathered), lineEnd + size.gap));
  const roundness = 1.5 + 2 * gathered;
  const line = heights.map(y => {
    const into = clamp((y - lineEnd) / thinning + 1);
    const bend = bandAt(size, tip, y).left - size.edge(y);
    return { x: size.line(y) + bend, y, half: 1 - into ** roundness };
  }).filter(({ x, y }) => settle(x, y) === y);
  setPaths(linePaths, line.length > 1 ? ribbon(line) : '');
}

function prepareMelt() {
  // Set the drawing up once and keep it, because a page can only hold a few of them.
  melt ??= new PaintMelt(canvas);
}

function drawOpening(progress, seconds) {
  // Run the wave on by one whole cycle, back to where scrolling left it.
  travel.cycles = travelFrom + (1 - travelFrom) * easeInOut(progress ** 0.8);
  updateWave();

  // Make room on the page just ahead of the paint.
  melt.draw(progress);
  const size = measureClaims();
  const lead = size.width - size.stripWidth * 0.32;
  const front = melt.frontAt(lead);
  const room = Math.max(body.offsetHeight, front + 40, size.height * easeInOut(span(progress, 0, 0.58)));
  body.style.height = `${Math.min(size.height, room)}px`;

  // Bring the band down just behind the paint, then fill it out to the card's edge as that forms.
  const run = melt.runAt(lead) - 4;
  const tip = run + (size.height + runOff - run) * melt.landed;
  const inset = 4 * (1 - melt.landed);
  drawBand(size, Math.max(size.top + 1, tip), (x, y) => Math.min(y, melt.frontAt(x) - inset));

  // Fade each line of text in once the paint has covered the card under it.
  const covered = melt.coveredHeight;
  for (const child of content.children) {
    const isReady = covered >= Math.min(size.height, child.offsetTop + child.offsetHeight + 2);
    if (isReady) child.style.opacity = clamp(Number(child.style.opacity) + seconds / fadeSeconds);
  }
}

function drawOpenBand() {
  // Run the band past the floor, so the card's own corner cuts it.
  const size = measureClaims();
  drawBand(size, size.height + runOff);
}

function drawClosing(progress) {
  // Fade the text and fold the card away.
  content.style.opacity = 1 - clamp(progress * 2.5);
  body.style.height = `${closingHeight * (1 - easeInOut(progress))}px`;

  // Bring a wave that was still running to its nearest whole cycle, so it never jumps.
  travel.cycles = travelFrom + (Math.round(travelFrom) - travelFrom) * easeInOut(progress);
  updateWave();
}

function finishMoving(nextMode) {
  // Drop everything the movement set.
  mode = nextMode;
  box.classList.remove('is-opening');
  travel.cycles = 0;
  for (const element of [box, body, content, ...content.children]) element.removeAttribute('style');

  // Take the claims card out of the page when it closes, then redraw everything at rest.
  if (mode === 'closed') {
    box.hidden = true;
    card.classList.remove('is-joined');
  }
  updateWave();
}

function keepInView() {
  // Follow the card down the page, without pushing the question itself out of view.
  if (!isFollowing) return;
  const below = box.getBoundingClientRect().bottom + 24 - window.innerHeight;
  const room = card.getBoundingClientRect().top - 24;
  const distance = Math.min(below, room);
  if (distance > 0) window.scrollBy({ top: distance, behavior: 'instant' });
}

function drawFrame(now) {
  // Limit the step after a pause, so the movement carries on instead of jumping ahead.
  const seconds = Math.min(50, previousFrame ? now - previousFrame : 16) / 1000;
  elapsed += seconds;
  previousFrame = now;
  frame = requestAnimationFrame(drawFrame);

  // Draw this moment of the card opening or closing.
  const progress = clamp(elapsed / (mode === 'opening' ? openSeconds : closeSeconds));
  if (mode === 'opening') {
    drawOpening(progress, seconds);
    keepInView();
  } else {
    drawClosing(progress);
  }

  // Stop once the movement is over.
  if (progress === 1) {
    cancelAnimationFrame(frame);
    finishMoving(mode === 'opening' ? 'open' : 'closed');
  }
}

function startMoving(nextMode) {
  // Replace a movement that is still running, so two never overlap.
  cancelAnimationFrame(frame);
  mode = nextMode;
  elapsed = 0;
  previousFrame = 0;

  // Carry the wave on from where it is, whichever movement it was in.
  travelFrom = travel.cycles;
  frame = requestAnimationFrame(drawFrame);
}

function openClaims() {
  // Make the claims card part of the page, joined to its question.
  const room = body.offsetHeight;
  box.hidden = false;
  card.classList.add('is-joined');

  // Open it straight away for readers who avoid motion, and where the melt can't be drawn.
  if (motionPreference.matches) prepareMelt();
  if (!motionPreference.matches || !melt.isAvailable) {
    cancelAnimationFrame(frame);
    finishMoving('open');
    return;
  }

  // Start afresh from the room the card has now, even if it was still closing.
  content.removeAttribute('style');
  for (const child of content.children) child.style.opacity = 0;
  body.style.height = `${room}px`;
  melt.start(measureClaims(), colorOf(card, 'backgroundColor'), colorOf(canvas, 'color'));
  isFollowing = true;
  box.classList.add('is-opening');
  startMoving('opening');
}

function closeClaims() {
  // Fold the card away from the height it has now, which may be half open.
  if (!motionPreference.matches) {
    cancelAnimationFrame(frame);
    finishMoving('closed');
    return;
  }
  closingHeight = body.offsetHeight;
  box.classList.remove('is-opening');
  startMoving('closing');
}

function drawWork() {
  // Keep the cards, and the open claims card's band, in step with the wave and the layout.
  drawCards();
  if (mode === 'open' || mode === 'closing') drawOpenBand();
}

// Open or close the claims card from its item in the question's links.
toggle.addEventListener('click', () => {
  const willOpen = toggle.getAttribute('aria-expanded') !== 'true';
  toggle.setAttribute('aria-expanded', String(willOpen));
  box.inert = !willOpen;
  if (willOpen) openClaims();
  else closeClaims();
});

// Stop following the card as soon as the reader scrolls.
for (const type of ['wheel', 'touchmove', 'keydown']) {
  window.addEventListener(type, () => { isFollowing = false; }, { passive: true });
}

// Redraw when the wave moves or a card changes size.
onWaveUpdate(drawWork);
const sizeObserver = new ResizeObserver(drawWork);
sizeObserver.observe(content);
for (const { element } of cards) sizeObserver.observe(element);

// Swap the still artwork for the live wave, and offer the claims card now that it works.
stack.classList.add('is-live');
toggle.disabled = false;
drawWork();

// Prepare the melt while the page is idle, so the first opening doesn't have to wait for it.
if (motionPreference.matches) window.requestIdleCallback?.(prepareMelt);
