# danials2001.github.io

Personal site. Plain Jekyll (no theme), built by GitHub Pages.

- Projects: one Markdown file each in `_projects/`. The `/work` page and the home page list read from them.
- Timeline: `_data/timeline.yml`, shown on `/about`.
- 3D figures: `assets/js/fig/<name>.js`, one per project, with Three.js vendored in `assets/vendor/`.
  `assets/js/figures.js` loads a figure only when it scrolls near the viewport.

Dance replay on /salsa: `tools/dance_lift.py` turns pose tracks (YOLO11-pose + ByteTrack, one JSON per video)
into `assets/data/<name>.json`, which `assets/js/fig/replay.js` plays as two low-poly figures. Run it with
`python -I tools/dance_lift.py track.json video.mp4 assets/data/<name>.json`.

Local preview: `bundle install && bundle exec jekyll serve`

## Open items

Search the repository for `TODO(Daniel)`:

- "What it taught me" for NASA SUITS and the point cloud renderer.
- The home page sentence, the About paragraph, and the `/now` page: replace with your own words.
- Salsa videos: add YouTube ids to `_data/dance_videos.yml`. The Videos section on /salsa appears once the list has entries.
- Optional: a CV PDF at `files/Daniel_Lopez_CV.pdf`. `/cv` shows a download link only when the file exists.
