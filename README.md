# lbulgarelli.github.io

Lucas Bulgarelli's personal website, built with Jekyll and published by GitHub Pages.

## Run it locally

Needs Ruby 3.4 and Bundler.

```bash
bundle install
LC_ALL=en_US.UTF-8 bundle exec jekyll serve
```

Open http://127.0.0.1:4000. The `LC_ALL` setting stops Sass from failing on non-ASCII characters.

## Where things live

- `index.html`, `_layouts/story.html`, `assets/css/story.css`, `assets/js/story.js`: the story that opens the site. Its text is in `index.html`. The rest of the site starts at `/about/` (`about.md`).
- `_data/home.yml`: the mission line, About text and Work questions. A Work link can use `record: <title>` to reuse the address of an Index entry. `claims:` under a question holds the sentence that readers can check part by part; only one question can have one for now.
- `_data/*.yml`: the Index entries (publications, projects, books, events, courses, media, education). `external.yml` holds the entries that have their own pages.
- `_data/social.yml`: profile links. `footer: true` puts a profile in the footer.
- `_config.yml`: site title, description, url and the profile list for search engines. Keep its `social.links` in step with `_data/social.yml`.
- `_layouts/` and `_includes/`: the page templates.
- `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`: the LB icon for browser tabs, older browsers and phone home screens. Change all three together.
- `assets/css/`: one file per concept. `main.css` holds what every page shares; a layout lists the others it needs under `styles:` in its front matter. A class names one concept (`card`, `wave`, `links`), and the place it sits in overrides what differs there.
- `assets/js/`: the scripts. `copan-ripple.js` moves the wave, `work-cards.js` draws it across the Work cards and opens the claims card, `paint-film.js` simulates the paint that melts down into it, `paint-melt.js` draws that paint, and `claims.js` shows where each part of the sentence came from. `easing.js` and `color.js` hold what several of them share.

## Notes

- Images shown in the archive are displayed at most 200px wide, so keep them to about 640px on the longest side.
- Run a build before pushing: `bundle exec jekyll build`.
