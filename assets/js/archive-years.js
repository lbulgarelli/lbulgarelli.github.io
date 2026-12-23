// Read the selected year from the URL so direct archive links open on the right filter.
const archivePage = document.querySelector('[data-archive]');
const selectedYear = new URLSearchParams(window.location.search).get('year') || '';

// Hide records from other years while leaving the unfiltered archive intact.
for (const entry of archivePage.querySelectorAll('[data-year]')) {
  entry.hidden = selectedYear !== '' && entry.dataset.year !== selectedYear;
}

// Mark the matching link for sighted and screen-reader users.
for (const yearLink of archivePage.querySelectorAll('[data-filter-year]')) {
  if (yearLink.dataset.filterYear === selectedYear) {
    yearLink.setAttribute('aria-current', 'page');
  }
}
