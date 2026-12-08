# danials2001.github.io

Personal site. Plain Jekyll (no theme), built by GitHub Pages.

- Projects: one Markdown file each in `_projects/`. The `/work` page and the home page list read from them.
- Timeline: `_data/timeline.yml`, shown on `/about`.
- 3D figures: `assets/js/fig/<name>.js`, one per project, with Three.js vendored in `assets/vendor/`.
  `assets/js/figures.js` loads a figure only when it scrolls near the viewport.

Local preview: `bundle install && bundle exec jekyll serve`

## Open items

Search the repository for `TODO(Daniel)`:

- Public email for the footer (`_config.yml`). The footer hides it while it is empty.
- CV PDF at `files/Daniel_Lopez_CV.pdf`. The `/cv` page links to it.
- "What it taught me" for NASA SUITS and the point cloud renderer.
- Years for the point cloud work, SHPE, and the Google observability role.
- The home page sentence, the About paragraph, and the `/now` page: replace with your own words.
