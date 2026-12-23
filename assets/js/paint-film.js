// Simulate a thin film of paint running down a card and coming to rest at its foot.
// Follow Huppert (1982), "Flow and instability of a viscous current down a slope": thick paint runs
// faster than thin paint, and surface tension rounds its front, so an even edge breaks into drips.
import { clamp, easeInOut } from './easing.js';

// Measure depth against the finished coat, which is 1. A bare card still has a trace of paint.
const bareDepth = 0.025;
const leastDepth = 0.02;
const surfaceTension = 1.3;

// Slow down very deep paint, so its ridges stay steady.
const deepPaint = 2.6;

// Hold no more than this much, or paint gathering at the card's foot would turn unstable.
const mostDepth = 3;

// Advance in steps this long; much longer ones turn the paint unstable.
const stepLength = 0.012;

function mobility(depth) {
  // Paint moves with the cube of its depth.
  return depth * depth * depth / (3 * (1 + (depth / deepPaint) ** 2));
}

function supplyAcross(columns) {
  // Let more paint in toward the wave, unevenly, so the drips differ.
  return Float32Array.from({ length: columns }, (_, index) => {
    const across = index / (columns - 1);
    const unevenness = Math.sin(across * 31 + 1) * 0.5 + Math.sin(across * 47 + 2.3) * 0.35
      + Math.sin(across * 19 + 0.4) * 0.4;
    return (1.3 + 0.65 * across ** 1.6) * (1 + 0.2 * unevenness);
  });
}

function speedsNearFoot(columns, rows, cardRows) {
  // Slow the paint to rest just above the card's foot, a little sooner in some places than in
  // others, so its drips land unevenly and never run past the card.
  const speeds = new Float32Array((columns + 2) * (rows + 2));
  for (let column = 1; column <= columns; column++) {
    const across = column / columns;
    const rest = cardRows - 3 + 1.2 * Math.sin(across * 17 + 0.6) + 0.8 * Math.sin(across * 29 + 2);
    for (let row = 0; row <= rows + 1; row++) {
      speeds[row * (columns + 2) + column] = easeInOut(clamp((rest - row) / 5));
    }
  }
  return speeds;
}

export class PaintFilm {
  constructor(columns, rows, cardRows) {
    // Keep a border of one cell around the card, so its edges need no special cases.
    this.columns = columns;
    this.rows = rows;
    this.cardRows = cardRows;
    this.stride = columns + 2;
    const cells = this.stride * (rows + 2);
    this.depth = new Float32Array(cells).fill(bareDepth);
    this.pressure = new Float32Array(cells);
    this.flowDown = new Float32Array(cells);
    this.supply = supplyAcross(columns);
    this.speeds = speedsNearFoot(columns, rows, cardRows);
    this.clock = 0;
    this.lowestRow = 1;
  }

  runTo(clock, pull) {
    // Work only a little further down than the paint has come.
    this.lowestRow = this.findLowestRow();
    const reach = Math.min(this.rows, this.lowestRow + 6);
    while (this.clock < clock) {
      this.step(reach, pull);
      this.clock += stepLength;
    }
  }

  step(rows, pull) {
    const { columns, stride, depth, pressure, flowDown, supply, speeds } = this;

    // Feed the top, carry the last row on below itself, and let nothing pass the sides.
    for (let column = 1; column <= columns; column++) {
      depth[column] = supply[column - 1];
      depth[(rows + 1) * stride + column] = depth[rows * stride + column];
      flowDown[column] = mobility(depth[column]) * pull;
    }
    for (let row = 0; row <= rows + 1; row++) {
      depth[row * stride] = depth[row * stride + 1];
      depth[row * stride + columns + 1] = depth[row * stride + columns];
    }

    // Find the first row's pressure, which surface tension raises wherever the paint bulges.
    for (let column = 1, cell = stride + 1; column <= columns; column++, cell++) {
      pressure[cell] = -surfaceTension * (depth[cell - 1] + depth[cell + 1] + depth[cell - stride]
        + depth[cell + stride] - 4 * depth[cell]);
    }

    // Go down the card once: find the next row's pressure, then this row's flows and new depth.
    // Hold on to the old depths while passing, because each cell is overwritten as it is done.
    for (let row = 1; row <= rows; row++) {
      let cell = row * stride + 1;
      let here = depth[cell];
      let belowLeft = depth[cell + stride - 1];
      let below = depth[cell + stride];
      let fromLeft = 0;
      for (let column = 1; column <= columns; column++, cell++) {
        const right = depth[cell + 1];
        const belowRight = depth[cell + stride + 1];

        // Paint falls by its own weight, and pressure evens it out in every direction.
        let down = mobility(here) * pull;
        let toRight = 0;
        if (row < rows) {
          pressure[cell + stride] = -surfaceTension * (belowLeft + belowRight + here
            + depth[cell + 2 * stride] - 4 * below);
          down += mobility((here + below) / 2) * (pressure[cell] - pressure[cell + stride]);
        }
        if (column < columns) {
          toRight = mobility((here + right) / 2) * (pressure[cell] - pressure[cell + 1]);
        }
        down *= speeds[cell];
        flowDown[cell] = down;
        const change = fromLeft - toRight + flowDown[cell - stride] - down;
        depth[cell] = Math.min(mostDepth, Math.max(leastDepth, here + stepLength * change));

        fromLeft = toRight;
        here = right;
        belowLeft = below;
        below = belowRight;
      }
    }
  }

  findLowestRow() {
    // Go on from the last answer, because the paint only ever moves down.
    const { columns, rows, stride, depth } = this;
    let row = Math.max(1, this.lowestRow - 1);
    while (row <= rows) {
      const start = row * stride + 1;
      if (!depth.subarray(start, start + columns).some(value => value > bareDepth * 1.2)) break;
      row++;
    }
    return row;
  }

  frontAt(column, edgeDepth) {
    // Return how far down the card the paint has run here, in rows.
    const { columns, rows, stride, depth } = this;
    column = Math.max(1, Math.min(columns, column));
    let row = 1;
    while (row <= rows && depth[row * stride + column] > edgeDepth) row++;
    if (row > rows) return rows;

    // Place the edge between the last covered cell and the first bare one.
    const above = depth[(row - 1) * stride + column];
    const below = depth[row * stride + column];
    const between = clamp((above - edgeDepth) / Math.max(0.001, above - below));
    return Math.max(0, row - 1.5 + between);
  }
}
