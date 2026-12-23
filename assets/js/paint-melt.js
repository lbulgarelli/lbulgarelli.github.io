// Draw a question's paint melting down into the card below it.
import { clamp, easeInOut, span } from './easing.js';
import { PaintFilm } from './paint-film.js';

// Time the melt on its own clock, which the opening plays faster than real time.
const meltEnd = 1.4;
const ticksPerSecond = 120;

// Count paint as covering the card from this depth on.
const edgeDepth = 0.3;

// Fill the card's foot over this part of the melt, while the last drips are still landing.
const fillStart = 0.86;
const fillEnd = 1.36;

// Place bare card this far outside the paint, in the shader's measure of distance.
const barePaint = 2.75;

// Match the cards' rounded corners.
const cornerRadius = 26;

// Work this far past the card's foot, so its last row is like any other.
const roomBelow = 12;

function cornerDrop(distance) {
  // Return how far a rounded corner has turned away at this distance from the card's side.
  const into = clamp(1 - distance / cornerRadius);
  return cornerRadius * (1 - Math.sqrt(1 - into * into));
}

// Cover the whole canvas with one triangle; the fragment shader does the drawing.
const vertexSource = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`;

const fragmentSource = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D film;
uniform vec2 card, grid;
uniform float cell, formed, lift;
uniform vec3 light, blue;
uniform float indent, gap, ratio, canvasHeight;
uniform float side, sideReach, front, frontRight, neck, limit, unevenness, strength;
out vec4 paint;

const float radius = ${cornerRadius}.;

// Smooth the film between its cells with a cubic curve, so its coarse grid never shows.
vec4 weights(float t) {
  float s = 1. - t;
  return vec4(s*s*s, 3.*t*t*t - 6.*t*t + 4., 3.*s*s*s - 6.*s*s + 4., t*t*t) / 6.;
}
float depthAt(vec2 place) {
  vec2 position = place / cell + .5;
  ivec2 corner = ivec2(floor(position));
  vec2 within = position - vec2(corner);
  vec4 across = weights(within.x), down = weights(within.y);
  float depth = 0.;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    ivec2 near = clamp(corner + ivec2(x - 1, y - 1), ivec2(0), ivec2(grid) + 1);
    depth += across[x] * down[y] * texelFetch(film, near, 0).r;
  }
  return depth;
}

// Turn a distance from an edge into cover that is smooth over one pixel.
float inside(float distance) { return clamp(distance + .5, 0., 1.); }
float sharpen(float value) { return inside(value / max(fwidth(value), 1e-4)); }

// Round a corner, given the distances to its two sides.
float roundCorner(vec2 sides) {
  return max(sides.x, sides.y) < radius ? inside(radius - length(radius - sides)) : 1.;
}
float cornerDrop(float x) {
  float into = clamp(radius - x, 0., radius);
  return radius - sqrt(radius * radius - into * into);
}

// Measure how far this place is inside the finished card's foot and its rounded corners.
float insideFoot(vec2 place) {
  vec2 into = radius - vec2(min(place.x, card.x - place.x), card.y - place.y);
  return radius - length(max(into, 0.)) - min(max(into.x, into.y), 0.);
}

void main() {
  // Measure from the card's own corner; the question ends at -gap.
  vec2 place = vec2(gl_FragCoord.x, canvasHeight - gl_FragCoord.y) / ratio - vec2(indent, gap + radius);

  // Let the free side leave the question's border and flow in to the card's own.
  float belowQuestion = (place.y + gap + radius) / sideReach;
  float fromSide = place.x + indent * side * (1. - smoothstep(0., 1., belowQuestion));
  float cover = inside(fromSide);

  // Start under the question's rounded border.
  float questionEdge = -gap - cornerDrop(place.x + indent);
  if (place.y < questionEdge) cover = 0.;

  float depth = depthAt(vec2(place.x, max(place.y + lift, 0.)));
  float cardEdge = place.x < 0. ? radius : cornerDrop(place.x);

  // Between the cards, narrow each strand at its waist until it lets go; thin ones go first.
  float along = clamp((place.y - questionEdge) / (cardEdge - questionEdge), 0., 1.);
  float waist = sin(3.14159 * along) * (1. - neck);
  float strand = sharpen(depthAt(vec2(max(place.x, 0.), 0.)) * neck - limit - .35 * waist);

  // Let the paint's own front be the outline, then spread it to the card's as the drips land.
  float edge = sharpen(mix(min((depth - limit) * 10., 14.), insideFoot(place), formed));
  if (place.y < cardEdge && neck < 1.) {
    cover *= neck < .02 ? 0. : strand * sharpen(depth - limit);
  } else {
    // Round the paint where its sides meet its front.
    if (place.y > 0.) {
      cover *= edge * roundCorner(vec2(fromSide, front - place.y));
      cover *= roundCorner(vec2(card.x - place.x, frontRight - place.y));
    }
  }

  // Show more blue where the paint is deeper, by the law that gives the finished card its blue.
  // Give the paint that spreads in at the end the finished coat's depth, so it never looks pale.
  float coat = mix(min(depth, 2.), clamp(depth, 1., 2.), smoothstep(0., .25, formed));
  float shownDepth = max(1. + (coat - 1.) * unevenness, 0.);
  paint = vec4(mix(light, blue, 1. - pow(.87, shownDepth * strength)) * cover, cover);
}`;

export class PaintMelt {
  constructor(canvas) {
    // Stay unavailable where the browser can't draw the melt, so the card can open without it.
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2');
    this.program = this.gl && this.buildProgram();
    if (this.program) this.prepareDrawing();
  }

  get isAvailable() {
    return Boolean(this.program) && !this.gl.isContextLost();
  }

  buildProgram() {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
  }

  prepareDrawing() {
    const { gl, program } = this;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    // Hand the film to the shader as a picture whose brightness is the paint's depth.
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    // Look up each of the shader's inputs once.
    this.inputs = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let index = 0; index < count; index++) {
      const { name } = gl.getActiveUniform(program, index);
      this.inputs[name] = gl.getUniformLocation(program, name);
    }
  }

  setInput(name, ...values) {
    this.gl[`uniform${values.length}f`](this.inputs[name], ...values);
  }

  start({ width, height, indent, gap }, light, blue) {
    // Lay a fresh film over the card, in square cells of at least 5 pixels.
    const columns = Math.round(width / Math.max(5, width / 84, height / 60));
    this.cell = width / columns;
    this.film = new PaintFilm(columns, Math.ceil((height + roomBelow) / this.cell), Math.round(height / this.cell));
    this.width = width;
    this.height = height;
    this.gap = gap;
    this.time = 0;
    this.hollow = Infinity;
    this.unfilled = Infinity;

    // Cover the card, its indent, the gap and the question's rounded corner above.
    const { canvas, gl } = this;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const top = gap + cornerRadius;
    const drawnHeight = height + top + roomBelow;
    canvas.width = Math.round((width + indent) * ratio);
    canvas.height = Math.round(drawnHeight * ratio);
    canvas.style.inset = `${-top}px auto auto ${-indent}px`;
    canvas.style.width = `${width + indent}px`;
    canvas.style.height = `${drawnHeight}px`;
    gl.viewport(0, 0, canvas.width, canvas.height);

    // Tell the shader what stays the same for the whole melt.
    this.setInput('card', width, height);
    this.setInput('grid', this.film.columns, this.film.rows);
    this.setInput('cell', this.cell);
    this.setInput('indent', indent);
    this.setInput('gap', gap);
    this.setInput('ratio', ratio);
    this.setInput('canvasHeight', canvas.height);
    this.setInput('light', ...light);
    this.setInput('blue', ...blue);
    this.setInput('limit', edgeDepth);
  }

  draw(progress) {
    // Step at a fixed rate, so every screen shows the same paint.
    const goal = progress * meltEnd;
    while (this.time + 1 / ticksPerSecond <= goal + 1e-6) {
      this.time += 1 / ticksPerSecond;
      // Hurry once the first drips near the foot, so the last gaps close while the paint still runs.
      const clock = 125 * span(this.time, 0, 1.3) ** 1.15 + 62.5 * span(this.time, 1.3, 1.9)
        + 50 * span(this.time, 0.6, 1.35) ** 1.3;
      this.film.runTo(clock, 1 - easeInOut(span(this.time, 1.05, 1.45)));
    }

    this.fillFoot();

    // Repeat the first row above the card, so the paint keeps its depth up to the question.
    const { gl, film, time } = this;
    film.depth.copyWithin(0, film.stride, 2 * film.stride);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, film.stride, film.rows + 2, 0, gl.RED, gl.FLOAT, film.depth);

    // Draw the free side in to the card's indent, no further down than the paint has run.
    const besides = [2, 10, 18, 26, 34, 42];
    const spare = 2 * (1 - this.formed);
    const front = Math.max(...besides.map(x => this.frontAt(x))) + spare;
    const frontRight = Math.max(...besides.map(x => this.frontAt(this.width - x))) + spare;
    this.setInput('front', front);
    this.setInput('frontRight', frontRight);
    this.setInput('side', 1 - easeInOut(span(time, 0.4, 0.95)));
    this.setInput('sideReach', Math.min(240, front + this.gap + cornerRadius + 6));

    // Let go of the question, then settle to one even coat of the finished card's blue.
    this.setInput('neck', 1 - span(time, 0.72, 1.2));
    this.setInput('formed', this.formed);
    this.setInput('lift', this.lift);
    this.setInput('unevenness', 1 - easeInOut(span(time, 0.5, meltEnd - 0.05)));
    this.setInput('strength', 0.35 + 0.65 * easeInOut(span(time, 0.1, meltEnd - 0.05)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  fillFoot() {
    // Take over from the highest hollow left between the drips, and close in on the card's foot
    // without a pause, so the paint never seems to stop.
    if (this.time < fillStart) return;
    if (this.hollow === Infinity) {
      const runs = Array.from({ length: 81 }, (_, step) => this.runAt(this.width * step / 80));
      this.hollow = Math.max(0, this.height - Math.min(...runs));
    }
    this.unfilled = this.hollow * (1 - span(this.time, fillStart, fillEnd)) ** 1.3;
  }

  get landed() {
    // Return how far through its landing the paint is, for whatever has to land with it.
    return easeInOut(span(this.time, fillStart, fillEnd));
  }

  get formed() {
    // Weigh the card's shape against the paint's own, so it covers all but the unfilled foot.
    return barePaint / (barePaint + this.unfilled);
  }

  get lift() {
    // Start the paint at the question's edge, and let it cross the gap instead of appearing there.
    return this.gap * (1 - easeInOut(span(this.time, 0, 0.2)));
  }

  runAt(x) {
    // Return how far down the paint itself has run here, in pixels.
    const across = clamp(x / this.width) * this.film.columns + 0.5;
    const column = Math.floor(across);
    const [here, next] = [column, column + 1].map(at => this.film.frontAt(at, edgeDepth));
    return (here + (next - here) * (across - column)) * this.cell - this.lift;
  }

  frontAt(x) {
    // Return how far down the outline is here: the paint's own front, until the coat that spreads
    // to the card's foot at the end has passed it, as the shader draws it.
    const foot = this.height - cornerDrop(Math.min(x, this.width - x));
    const run = this.runAt(x);
    return Math.max(Math.min(run, foot + (run - foot) * (1 - this.formed)), foot - this.unfilled);
  }

  get coveredHeight() {
    // Find how far down the card is covered under all of the text.
    let least = this.height;
    for (let step = 0; step <= 40; step++) {
      least = Math.min(least, this.frontAt(this.width * (0.05 + 0.02 * step)));
    }
    return least;
  }
}
