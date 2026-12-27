// The section line: drag it or use the arrow keys. It moves once by itself when both pictures are loaded and in view.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function cut(box, { from = 100, to = 62, when } = {}) {
  const line = box.querySelector('.sec'), L = box.querySelector('.says.l'), R = box.querySelector('.says.r'); let x = to, run = 0, touched = false;
  const set = v => { x = Math.max(0, Math.min(100, v)); box.style.setProperty('--x', x + '%'); line.setAttribute('aria-valuenow', Math.round(x)); const w = box.clientWidth, p = x / 100 * w; L.style.opacity = p > L.offsetWidth + 46 ? 1 : 0; R.style.opacity = w - p > R.offsetWidth + 70 ? 1 : 0; };
  const glide = (a, b, ms) => { const id = ++run, t0 = performance.now(); if (calm) return set(b); const f = t => { if (id !== run) return; const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 4; set(a + (b - a) * e); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); };
  const at = e => { const r = box.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 100; };
  let hold = null, sx = 0, sy = 0;
  box.addEventListener('pointerdown', e => { if (e.button || e.target.closest('a')) return; hold = e.pointerId; touched = true; sx = e.clientX; sy = e.clientY; if (e.target.closest('.sec') || e.pointerType === 'mouse') { box.setPointerCapture(hold); glide(x, at(e), 160); } });
  box.addEventListener('pointermove', e => { if (e.pointerId !== hold) return; if (!box.hasPointerCapture(hold)) { if (Math.abs(e.clientX - sx) < 8 || Math.abs(e.clientY - sy) > Math.abs(e.clientX - sx)) return; box.setPointerCapture(hold); } run++; set(at(e)); });
  for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, () => { hold = null; });
  line.addEventListener('keydown', e => { const d = { ArrowLeft: -4, ArrowRight: 4, Home: -100, End: 100 }[e.key]; if (d) { e.preventDefault(); touched = true; run++; set(x + d); } });
  set(calm ? to : from); new ResizeObserver(() => set(x)).observe(box);
  const imgs = [...box.querySelectorAll('img')]; Promise.resolve(when).then(() => Promise.all(imgs.map(i => { i.loading = 'eager'; return i.decode().catch(() => {}); }))).then(() => setTimeout(() => { if (!touched) glide(from, to, 1900); }, 250));
  return { set, glide, get x() { return x; } };
}
