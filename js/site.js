import { cut } from './cut.js';
const $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)];
const data = JSON.parse($('#data')?.textContent || '{}');
const glOK = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();

/* the moving background follows the part of the page you are reading */
if (glOK) import('./space.js').then(({ space }) => {
  const S = window.__space = space($('#space'), document.body.dataset.scene, $('#mark')), parts = $$('[data-scene]').filter(e => e !== document.body), rest = { side: .55, near: 1.35, up: 20, dim: .5 }; let on, hover = 0;
  const read = () => { const c = innerHeight * .5; const e = parts.find(p => { const r = p.getBoundingClientRect(); return r.top <= c && r.bottom > c; }); if (e === on) return; on = e; S.place(e ? JSON.parse(e.dataset.at) : rest); if (e) S.show(e.dataset.scene); };
  addEventListener('scroll', read, { passive: true }); addEventListener('resize', read); read();
  // rest while a 3D model, a room or a drawing fills the screen
  const full = new Set(), rd = $('.reader'), gl = $('.gallery'), nap = () => S.sleep(full.size > 0 || !!rd && rd.open || !!gl && gl.open), io = new IntersectionObserver(L => { L.forEach(e => { if (e.intersectionRect.height > innerHeight * .8) full.add(e.target); else full.delete(e.target); }); nap(); }, { threshold: [0, .5, .7, .8, .9, 1] }); $$('.view,.look').forEach(e => io.observe(e)); [rd, gl].forEach(d => d && new MutationObserver(nap).observe(d, { attributes: true, attributeFilter: ['open'] }));
  if (on) S.jump(JSON.parse(on.dataset.at));
  $$('.index a').forEach(a => { const go = () => { const k = a.dataset.k; $$('.index a').forEach(x => x.classList.toggle('on', x === a)); if (['modular', 'commercial', 'house', 'tray'].includes(k)) { clearTimeout(hover); hover = setTimeout(() => S.show(k), 140); } }; a.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') go(); }); a.addEventListener('focus', go); });
}).catch(e => console.error(e));

/* before and after */
$$('.cut:not(.plain)').forEach(b => { const to = +b.dataset.to || 50, when = b.closest('.open') ? null : new Promise(ok => { new IntersectionObserver((e, o) => { if (e.some(x => x.isIntersecting)) { o.disconnect(); ok(); } }, { threshold: .4 }).observe(b); }); cut(b, { from: 100, to, when }); });

/* sheets stand in a shallow arc */
const arc = $('.table'); if (arc && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const bend = () => { const w = arc.clientWidth; $$('button', arc).forEach(b => { const x = (b.offsetLeft - arc.scrollLeft + b.offsetWidth / 2) / w - .5; b.style.setProperty('--ry', Math.max(-32, Math.min(32, x * -30)) + 'deg'); b.style.setProperty('--tz', -Math.abs(x) * 90 + 'px'); }); }; arc.addEventListener('scroll', bend, { passive: true }); addEventListener('resize', bend); bend(); }

/* drawing table: drag sideways, click to read */
const reader = $('.reader'), paper = $('.paper'); let page = 0, sheets = data.sheets || [];
const gal = $('.gallery');
if (reader) {
  const turn = i => { const own = sheets.map((s, n) => n).filter(n => !sheets[page].k || sheets[n].k === (gal && gal.open ? gal.dataset.now : sheets[page].k)); page = own.includes(i) ? i : i < own[0] ? own[own.length - 1] : own[0]; const s = sheets[page], im = $('img', paper); im.src = s.f + '.webp'; im.alt = 'Drawing sheet: ' + s.n; $('p', reader).textContent = s.n; paper.classList.remove('near'); };
  const table = $('.table') || $('.gallery'); let sx = 0, sl = 0, id = null, moved = 0;
  table.addEventListener('pointerdown', e => { if (gal || e.pointerType !== 'mouse' || e.button) return; id = e.pointerId; sx = e.clientX; sl = table.scrollLeft; moved = 0; });
  addEventListener('pointermove', e => { if (e.pointerId !== id) return; const d = e.clientX - sx; moved = Math.max(moved, Math.abs(d)); if (moved > 6) { table.classList.add('drag'); table.scrollLeft = sl - d; } });
  addEventListener('pointerup', e => { if (e.pointerId === id) { id = null; setTimeout(() => table.classList.remove('drag')); } });
  table.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b && moved <= 6) { turn(+b.dataset.i); reader.showModal(); } moved = 0; });
  $$('img', table).forEach(i => i.draggable = false);
  reader.addEventListener('click', e => { const s = e.target.closest('[data-d]'); if (s) turn(page + +s.dataset.d); });
  reader.addEventListener('keydown', e => { if (!paper.classList.contains('near') && /^Arrow(Left|Right)$/.test(e.key)) turn(page + (e.key === 'ArrowRight' ? 1 : -1)); });
  reader.addEventListener('close', () => $(`button[data-i="${page}"]`, table)?.focus());
  paper.addEventListener('click', e => { const r = $('img', paper).getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; if (paper.classList.toggle('near')) paper.scrollTo(x * paper.scrollWidth - paper.clientWidth / 2, y * paper.scrollHeight - paper.clientHeight / 2); });
}

/* a still picture with a start button; the heavy part loads only when asked for */
function starter(box, open) {
  let job = null; const wait = $('.wait', box), btn = $('.start', box);
  const run = () => job ??= (box.classList.add('is-busy'), wait.hidden = false, open(wait).then(v => { box.classList.add('is-open'); wait.hidden = true; return v; })
    .catch(e => { console.error(e); wait.hidden = false; wait.textContent = 'This could not load here. The photos on this page show the same building.'; job = null; throw e; }).finally(() => box.classList.remove('is-busy')));
  btn.addEventListener('click', () => run().then(() => $('canvas', box).focus({ preventScroll: true })).catch(() => {}));
  if (!glOK) { btn.hidden = true; wait.hidden = false; wait.textContent = 'This browser cannot show 3D.'; } return run;
}

/* rooms, all around */
const look = $('#look');
if (look) {
  const row = $('.spots'), spots = data.spots, small = Math.min(innerWidth, innerHeight) < 700; for (const k in spots) spots[k].img = `img/${data.id}/360/${k}${small ? '-m' : ''}.webp`;
  let L = null, first = Object.keys(spots)[0];
  const open = starter(look, async wait => { const m = await import('./look360.js'); L = m.openLook(look, { spots, start: first, onLoad: b => { wait.textContent = 'Loading the room'; wait.hidden = !b; }, onSpot: k => { $$('button', row).forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); $('canvas', look).setAttribute('aria-label', spots[k].name + ', all around. Use the arrow keys to look around.'); } }); await L.ready; return L; });
  row.addEventListener('click', e => { const k = e.target.closest('button')?.dataset.k; if (!k) return; if (L) L.go(k); else { first = k; open().catch(() => {}); } });
  $$('[data-room]').forEach(a => a.addEventListener('click', () => { if (L) L.go(a.dataset.room); else { first = a.dataset.room; open().catch(() => {}); } }));
}

/* 3D model */
const view = $('#view');
if (view) {
  const { views, layers } = data.model, level = $('#level'), boxes = $('.layers'), out = $('#levelOut'); let V = null, want = Object.keys(views)[0];
  const open = starter(view, async wait => { const m = await import('./viewer.js'); V = await m.openViewer(view, { url: data.model.url, light: data.model.light, top: data.model.top, pipes: data.model.pipes, views, start: want, onProgress: p => { wait.textContent = p ? `Loading the model, ${Math.min(99, Math.round(p * 100))}%` : 'Loading the model'; }, onView: sync }); $('.zoom', view).hidden = false; window.__viewer = V; return V; });
  const tell = () => { const h = data.model.top * (1 - level.value / 100); out.textContent = level.value === '0' ? 'closed' : `cut ${h.toFixed(1)} m above ground`; };
  function sync(name, s) { $$('.presets button').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === name)); level.value = s.cut * 100; tell(); $$('input', boxes).forEach(i => { i.checked = s.layers[i.value] !== 'off'; }); }
  const show = n => { if (V) V.show(n); else { want = n; open().catch(() => {}); } }, free = () => $$('.presets button').forEach(b => b.setAttribute('aria-pressed', false));
  $('.presets').addEventListener('click', e => { const n = e.target.dataset.view; if (n) show(n); });
  level.addEventListener('input', () => { tell(); free(); if (V) V.setCut(level.value / 100); else open().then(v => v.setCut(level.value / 100)).catch(() => {}); });
  boxes.addEventListener('change', e => { const f = v => { v.setLayer(e.target.value, e.target.checked ? 'on' : 'off'); free(); }; if (V) f(V); else open().then(f).catch(() => {}); });
  $$('[data-show]').forEach(a => a.addEventListener('click', () => { const n = a.dataset.show; if (V) return show(n); want = Object.keys(views)[0]; open().then(() => setTimeout(() => show(n), 500)).catch(() => {}); }));
  $('.zoom').addEventListener('click', e => { const z = e.target.dataset.z; if (z) V.zoom(+z); });
  const big = $('#big'), full = on => { view.classList.toggle('is-full', on); document.documentElement.style.overflow = on ? 'hidden' : ''; big.textContent = on ? 'Close' : 'Full screen'; V?.wheel(on); };
  big.addEventListener('click', () => full(!view.classList.contains('is-full'))); addEventListener('keydown', e => { if (e.key === 'Escape' && view.classList.contains('is-full')) { full(false); big.focus(); } });
}

/* home page: one viewer for the three buildings */
const three = $('.three');
if (three) {
  const M = data.models, all = $$('.view', three), tabs = $$('.which button', three), level = $('#level'), out = $('#levelOut'), V = {}, open = {}; let now = all[0].dataset.id;
  const tell = () => { out.textContent = level.value === '0' ? 'closed' : `cut ${(M[now].top * (1 - level.value / 100)).toFixed(1)} m above ground`; };
  all.forEach(b => { const id = b.dataset.id;
    open[id] = starter(b, async wait => { const m = await import('./viewer.js'); V[id] = await m.openViewer(b, { ...M[id], start: 'cut', onProgress: p => { wait.textContent = p ? `Loading the model, ${Math.min(99, Math.round(p * 100))}%` : 'Loading the model'; } }); $('.zoom', b).hidden = false; window.__viewers = V; return V[id]; });
    $('.zoom', b).addEventListener('click', e => { const z = e.target.dataset.z; if (z) V[id].zoom(+z); }); });
  tabs.forEach(t => t.addEventListener('click', () => { const live = !!V[now]; now = t.dataset.id; all.forEach(b => { b.hidden = b.dataset.id !== now; }); tabs.forEach(x => x.setAttribute('aria-pressed', x === t)); $('.more a', three).href = now + '.html#model'; level.value = (V[now]?.state.cut ?? M[now].views.cut.cut) * 100; tell(); if (live) open[now]().catch(() => {}); }));
  level.addEventListener('input', () => { tell(); const id = now, c = level.value / 100; V[id] ? V[id].setCut(c) : open[id]().then(v => v.setCut(level.value / 100)).catch(() => {}); });
  tell();
}

/* build stages: one picture per step */
const st = $('.stages');
if (st) { const im = $$('.stage-pic img', st), bt = $$('.steps button', st); const go = i => { im.forEach((m, k) => { if (Math.abs(k - i) < 2) m.loading = 'eager'; m.classList.toggle('on', k === i); }); bt.forEach((b, k) => { b.setAttribute('aria-pressed', k === i); b.classList.toggle('past', k < i); }); }; bt.forEach((b, i) => { b.addEventListener('click', () => go(i)); b.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') go(i); }); }); }

/* short silent clips play only while visible */
$$('video[data-loop]').forEach(v => { if (matchMedia('(prefers-reduced-motion: reduce)').matches) { v.controls = true; return; } new IntersectionObserver(e => { e[0].isIntersecting ? v.play().catch(() => {}) : v.pause(); }, { threshold: .3 }).observe(v); });
/* the three drawing sets on the home page */
if (gal) {
  let from = null;
  const lay = k => { gal.dataset.now = k; $$('[data-panel]', gal).forEach(p => p.hidden = p.dataset.panel !== k); $$('nav button', gal).forEach(b => b.setAttribute('aria-pressed', b.dataset.set === k)); gal.scrollTop = 0; tab(); };
  const tab = () => { const n = $('nav', gal), b = $('[aria-pressed=true]', n); n.scrollLeft = b.offsetLeft - n.offsetLeft - 8; };
  $$('.folder').forEach(f => f.addEventListener('click', e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); from = f; lay(f.dataset.set); gal.showModal(); tab(); document.documentElement.style.overflow = 'hidden'; $(`[data-panel="${f.dataset.set}"] h2`, gal).focus({ preventScroll: true }); }));
  gal.addEventListener('click', e => { const b = e.target.closest('nav button'); if (b) lay(b.dataset.set); if (e.target.closest('.shut')) gal.close(); });
  gal.addEventListener('close', () => { document.documentElement.style.overflow = ''; from?.focus({ preventScroll: true }); });
}
