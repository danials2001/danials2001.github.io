# danials2001.github.io

Personal site. Plain Jekyll (no theme), built by GitHub Pages.

- Projects: one Markdown file each in `_projects/`. `/projects/` and the home page cards read from them.
  To add a picture, put it in `assets/img/` and set `image:` and `image_alt:` in the project's front matter.
- Home page (about, experience, education): `index.html`. CV: `cv.md`.
- 3D figures: only the salsa page uses them now (`assets/js/fig/`). The full 3D version of the site is on branch `3d-site`.

Dance replay on /salsa: `tools/dance_lift.py` turns pose tracks (YOLO11-pose + ByteTrack, one JSON per video)
into `assets/data/<name>.json`, which `assets/js/fig/replay.js` plays as two low-poly figures. Run it with
`python -I tools/dance_lift.py track.json video.mp4 assets/data/<name>.json`.

Local preview: `bundle install && bundle exec jekyll serve`

## Open items

- Project pictures: none exist yet. Add them as described above.
- The home page bio in `index.html`: check it and edit it in your own words.
- Salsa videos: add YouTube ids to `_data/dance_videos.yml`. The Videos section on /salsa appears once the list has entries.
- Optional: a CV PDF at `files/Daniel_Lopez_CV.pdf`. `/cv` shows a download link only when the file exists.
