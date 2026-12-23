// Let readers check where each part of one invented AI sentence came from. No real patients or data.
const root = document.querySelector('[data-claims]');
const parts = [...root.querySelectorAll('[data-claim]')];
const sources = [...root.querySelectorAll('[data-claim-source]')];
const hint = root.querySelector('[data-claims-hint]');

function check(part) {
  // Show this part's source in place of the hint or the last one.
  hint.classList.remove('is-shown');
  parts.forEach((other, index) => {
    other.setAttribute('aria-pressed', other === part);
    sources[index].classList.toggle('is-shown', other === part);
  });

  // Let its ink settle to how well supported it is, and stay that way.
  part.style.setProperty('--support', `${part.dataset.claim}%`);
  part.classList.add('is-checked');
}

// Answer to the same keys as a real button, without letting the space bar scroll the page.
for (const part of parts) {
  part.addEventListener('click', () => check(part));
  part.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    check(part);
  });
}
