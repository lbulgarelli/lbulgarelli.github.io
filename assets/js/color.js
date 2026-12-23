// Let the browser turn any css color into the red, green and blue that a canvas can mix, from 0 to 1.
export function colorOf(element, property = 'color') {
  const pen = document.createElement('canvas').getContext('2d');
  pen.fillStyle = getComputedStyle(element)[property];
  pen.fillRect(0, 0, 1, 1);
  return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3).map(value => value / 255);
}
