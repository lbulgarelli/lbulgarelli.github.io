// Draw one wave across the Work cards, as if the gaps between them were not there.
import { onWaveUpdate, workEdgeAt } from './copan-ripple.js';

// Find the stack of question cards and the strip that sets the wave's width.
const stack = document.querySelector('.questions');
const strip = stack.querySelector('.still');
const cards = Array.from(stack.querySelectorAll('.question'), element => ({
  element,
  band: element.querySelector('.live .water'),
  line: element.querySelector('.live .line')
}));

// Read widths unrounded, so the wave never sticks out past a card by part of a pixel.
const widthOf = element => element.getBoundingClientRect().width;

// Write a point the way svg paths expect it.
const point = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;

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

// Redraw when the wave moves or a card changes size.
onWaveUpdate(drawCards);
const sizeObserver = new ResizeObserver(drawCards);
for (const { element } of cards) sizeObserver.observe(element);

// Swap the still artwork for the live wave.
stack.classList.add('is-live');
drawCards();
