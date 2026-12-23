// Express timing in scroll pixels and the shared contour in SVG coordinates.
const scrollDistancePerCycle = 450;
const radiansPerTurn = 2 * Math.PI;
const segmentCount = 140;
const wavelength = 0.8;
const firstCrestPosition = 0.2;
const waveAmplitude = 9.2;
const waveCenterX = 30;

// Keep each mask's straight borders and the static artwork for reduced motion.
function collectContours(selector) {
  return Array.from(document.querySelectorAll(selector), path => {
    const restingPath = path.getAttribute('d');
    const fixedBorder = restingPath.slice(restingSweep.length);
    return { path, restingPath, fixedBorder };
  });
}

// Keep every mask of the portrait on the same contour.
const sweepPath = document.querySelector('#copan-sweep');
const restingSweep = sweepPath.getAttribute('d');
const portraitContours = collectContours('[data-copan-contour]');
const portraitLine = document.querySelector('#copan-line');

// Cache the positions along the edge because only the phase changes on scroll.
const bottomY = sweepPath.getPointAtLength(0).y;
const topY = sweepPath.getPointAtLength(sweepPath.getTotalLength()).y;
const edgeHeight = bottomY - topY;

// Sample the portrait's edge from the bottom up; it spans one wave over its own height.
const portraitAngleAt = position => radiansPerTurn * (position - firstCrestPosition) / wavelength;
const portraitSamples = Array.from({ length: segmentCount + 1 }, (_, index) => {
  const position = index / segmentCount;
  const y = (topY + edgeHeight * (1 - position)).toFixed(2);
  return { y, angle: portraitAngleAt(position) };
});

// Find the elements whose size on screen decides where the Work wave picks up.
const profileCard = document.querySelector('.hero');
const portraitMask = document.querySelector('.hero .mask');
const portraitCopy = document.querySelector('.hero .beside');

// Remember the photo's height and scale while it sits beside the text; the height is 0 when it stacks.
let portraitHeight = 0;
let portraitPixelsPerUnit = 0;

function measurePortrait() {
  // Give Work its own wave when the hero stacks, because the photo's wave then runs sideways.
  const isStacked = getComputedStyle(profileCard).getPropertyValue('--copan-stacked').trim() === '1';
  const portraitBox = portraitMask.getBoundingClientRect();
  portraitHeight = isStacked ? 0 : portraitBox.height;
  portraitPixelsPerUnit = portraitBox.width / portraitCopy.viewBox.baseVal.width;
}

// Place the Work wave in its own strip, whose static artwork is 224 units wide and starts at -102.
const workUnits = 224;
const workOffset = 102;

// Shape the wave from its strip when the hero stacks, with the curve it has beside the photo.
const stackedLength = 3.7;
const stackedDepth = 0.118;
let currentPhase = 0;

// Send this much of every wave back the other way, as a shore does.
const returnShare = 0.25;

function swellAt(angle, direction) {
  // Mix a wave with its return, so the band and the line are two edges of the same water. The band
  // (1) mostly rolls one way and the line (-1) mostly the other, and they swell and settle together.
  const rolling = Math.cos(angle - direction * currentPhase);
  const returning = Math.cos(angle + direction * currentPhase);
  const swell = rolling + returnShare * returning;
  if (direction > 0) return swell;

  // Wash the line out and back on the same clock, out as the two waves part and in as they meet.
  // This is the gentlest cosine that always keeps up with them, so the two never cross.
  const wash = 0.75 - 0.5 * Math.cos(2 * currentPhase);
  return swell - 2 * (1 - returnShare) * wash - 0.1;
}

export function workEdgeAt(distance, stripWidth, direction = 1) {
  // Draw the wave as long and as deep on screen as the photo's, because the two use different scales.
  const length = portraitHeight ? wavelength * portraitHeight : stackedLength * stripWidth;
  const depth = portraitHeight ? waveAmplitude * portraitPixelsPerUnit : stackedDepth * stripWidth;

  // Continue the wave from where the photo ends.
  const angle = -radiansPerTurn * (firstCrestPosition / wavelength + distance / length);
  const middle = (waveCenterX + workOffset) * stripWidth / workUnits;
  return middle + depth * swellAt(angle, direction);
}

// Let an opening card run the wave and its line on, the same way scrolling down does.
export const travel = { cycles: 0 };

// Tell the Work cards when the wave has moved.
let notifyWork = () => {};
export function onWaveUpdate(listener) {
  notifyWork = listener;
}

// Derive every frame from the scroll position so the same position always looks the same.
const motionPreference = window.matchMedia('(prefers-reduced-motion: no-preference)');
let isFrameQueued = false;

// Ease toward the scroll position, because iPhones report a dragged page only about ten times a second.
let shownScroll = Math.max(0, window.scrollY);

function buildContour(samples, direction) {
  // Turn each sample into a point on the band or the line at the current phase.
  const coordinates = samples.map(({ y, angle }) => {
    const x = waveCenterX + waveAmplitude * swellAt(angle, direction);
    return `${x.toFixed(3)} ${y}`;
  });
  return `M${coordinates.join(' ')}`;
}

export function updateWave() {
  // Read scroll once so the line and shared contour update from the same position.
  isFrameQueued = false;
  const scrollPosition = Math.max(0, window.scrollY);
  const allowsMotion = motionPreference.matches;

  // Cover part of the distance left in each frame, until the wave has caught up with the page.
  shownScroll += (scrollPosition - shownScroll) * 0.14;
  if (Math.abs(scrollPosition - shownScroll) < 0.5) shownScroll = scrollPosition;
  else queueWaveUpdate();

  // Place that position within its cycle; scrolling down advances it and up reverses it.
  const cycleProgress = (shownScroll % scrollDistancePerCycle) / scrollDistancePerCycle;

  // Restore the static Copan artwork when motion is disabled.
  if (!allowsMotion) {
    for (const { path, restingPath } of portraitContours) {
      path.setAttribute('d', restingPath);
    }
    currentPhase = 0;
    notifyWork();
    return;
  }

  // Let the ends slide along the card borders so the wave keeps a continuous curvature.
  currentPhase = radiansPerTurn * (cycleProgress + travel.cycles);
  const portraitContour = buildContour(portraitSamples, 1);

  // Apply the sweep to its masks while preserving each mask's closure.
  for (const { path, fixedBorder } of portraitContours) {
    path.setAttribute('d', portraitContour + fixedBorder);
  }

  // Draw the portrait's line from the same water.
  portraitLine.setAttribute('d', buildContour(portraitSamples, -1));
  notifyWork();
}

function queueWaveUpdate() {
  // Coalesce scroll and preference changes into one update per frame.
  if (!isFrameQueued) {
    isFrameQueued = true;
    window.requestAnimationFrame(updateWave);
  }
}

// Measure the layout now and whenever the sections that decide the wave's phase change size.
measurePortrait();
const layoutObserver = new ResizeObserver(() => {
  measurePortrait();
  queueWaveUpdate();
});
layoutObserver.observe(profileCard);
layoutObserver.observe(portraitMask);
layoutObserver.observe(document.querySelector('main'));

// Draw the starting phase and redraw on scroll or when the motion preference changes.
window.addEventListener('scroll', queueWaveUpdate, { passive: true });
motionPreference.addEventListener('change', queueWaveUpdate);
queueWaveUpdate();
