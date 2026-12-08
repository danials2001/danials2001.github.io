import * as THREE from '../../vendor/three.module.min.js';
export { THREE };

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function palette() {
  return {
    bg: new THREE.Color(css('--panel') || '#f1efe9'),
    fg: new THREE.Color(css('--fg') || '#1d1d1b'),
    muted: new THREE.Color(css('--muted') || '#5f5e58'),
    accent: new THREE.Color(css('--accent') || '#0f766e'),
    dark: matchMedia('(prefers-color-scheme: dark)').matches,
  };
}

// Small deterministic RNG so every visitor sees the same figure.
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function gauss(r) {
  return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
}

// Value noise and fractal noise, enough for terrain and clouds.
export function makeNoise(seed = 7) {
  const r = rng(seed);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) { perm[i] = i; vals[i] = r(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const fade = (t) => t * t * (3 - 2 * t);
  const h = (x, y, z) => vals[perm[perm[perm[x & 255] + (y & 255)] + (z & 255)]];
  function n3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
    const l = (a, b, t) => a + (b - a) * t;
    return l(
      l(l(h(xi, yi, zi), h(xi + 1, yi, zi), xf), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), xf), yf),
      l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), xf), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), xf), yf),
      zf);
  }
  function fbm(x, y, z, oct = 4) {
    let a = 0.5, f = 1, s = 0, n = 0;
    for (let i = 0; i < oct; i++) { s += a * n3(x * f, y * f, z * f); n += a; a *= 0.5; f *= 2; }
    return s / n;
  }
  return { n3, fbm };
}

// Shared scene setup: renderer, camera, lights, drag-to-turn, tap picking, controls and a render loop
// that runs only while the figure is on screen.
export function setup(fig, opts = {}) {
  const stage = fig.querySelector('.stage');
  const controls = fig.querySelector('.controls');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const colors = palette();

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(colors.bg);
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(opts.fov || 40, 1.6, 0.1, 500);
  camera.position.copy(opts.camera || new THREE.Vector3(0, 3, 10));
  camera.lookAt(opts.target || new THREE.Vector3());

  scene.add(new THREE.HemisphereLight(0xffffff, colors.dark ? 0x222222 : 0x777770, colors.dark ? 1.4 : 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(5, 10, 7);
  scene.add(sun);

  const root = new THREE.Group();
  scene.add(root);
  if (opts.tilt) root.rotation.x = opts.tilt;
  if (opts.spin) root.rotation.y = opts.spin;

  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.setAttribute('aria-live', 'polite');
  stage.appendChild(hud);

  // Drag to turn. Vertical drags on touch still scroll the page (touch-action: pan-y).
  let drag = null, dirty = true;
  const tapHandlers = [];
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    root.rotation.y += (e.clientX - drag.x) * 0.008;
    root.rotation.x = Math.max(-0.9, Math.min(1.1, root.rotation.x + (e.clientY - drag.y) * 0.005));
    drag.x = e.clientX; drag.y = e.clientY; dirty = true;
  });
  el.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
    if (moved < 6 && performance.now() - drag.t < 500 && tapHandlers.length) {
      const r = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      tapHandlers.forEach((fn) => fn(ray));
    }
    drag = null;
  });
  el.addEventListener('pointercancel', () => { drag = null; });

  // Keyboard: arrow keys turn the model.
  stage.tabIndex = 0;
  stage.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [0, -0.15], ArrowRight: [0, 0.15], ArrowUp: [-0.1, 0], ArrowDown: [0.1, 0] }[e.key];
    if (!k) return;
    e.preventDefault();
    root.rotation.x += k[0]; root.rotation.y += k[1]; dirty = true;
  });

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  const frameFns = [];
  let visible = true, last = performance.now(), raf = 0;
  function loop(now) {
    raf = 0;
    if (!visible) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let busy = false;
    for (const fn of frameFns) if (fn(dt, now / 1000)) busy = true;
    if (busy || dirty) { renderer.render(scene, camera); dirty = false; }
    raf = requestAnimationFrame(loop);
  }
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
  }).observe(stage);

  function button(label, onClick, { toggle = false, pressed = false } = {}) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (toggle) b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', () => {
      if (toggle) b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
      onClick(b);
      dirty = true;
    });
    controls.appendChild(b);
    return b;
  }
  function range(label, { min, max, step = 1, value }, onInput) {
    const l = document.createElement('label');
    const i = document.createElement('input');
    Object.assign(i, { type: 'range', min, max, step, value });
    l.append(label, i);
    i.addEventListener('input', () => { onInput(+i.value); dirty = true; });
    controls.appendChild(l);
    return i;
  }

  return {
    THREE, scene, camera, renderer, root, stage, hud, colors, reduced,
    onFrame: (fn) => frameFns.push(fn),
    onTap: (fn) => tapHandlers.push(fn),
    invalidate: () => { dirty = true; },
    button, range,
  };
}
