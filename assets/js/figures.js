// Loads each 3D figure only when it nears the viewport, so the first page load stays small.
const figs = document.querySelectorAll('.fig3d[data-fig]');

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

function fail(el, msg) {
  const p = el.querySelector('.poster');
  if (p) p.textContent = msg;
}

if (!hasWebGL()) {
  figs.forEach((el) => fail(el, 'This figure needs WebGL, which this browser does not have.'));
} else {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      const el = e.target;
      const poster = el.querySelector('.poster');
      if (poster && !el.classList.contains('hero')) poster.textContent = 'Loading…';
      import(`./fig/${el.dataset.fig}.js`)
        .then((m) => m.default(el))
        .then(() => poster && poster.remove())
        .catch((err) => { console.error(err); fail(el, 'The figure could not load.'); });
    }
  }, { rootMargin: '300px 0px' });
  figs.forEach((el) => io.observe(el));
}
