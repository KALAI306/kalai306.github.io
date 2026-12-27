// Look around inside a 360 degree render. Drag, arrow keys or the round markers on the floor.
import * as THREE from 'three';

export function openLook(box, { spots, start, onSpot, onLoad }) {
  const canvas = box.querySelector('canvas'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true }); gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(70, 1, .1, 50);
  const uni = { a: { value: null }, b: { value: null }, mixv: { value: 0 }, ra: { value: 0 }, rb: { value: 0 } };
  const ball = new THREE.Mesh(new THREE.SphereGeometry(20, 64, 32), new THREE.ShaderMaterial({ uniforms: uni, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform sampler2D a,b; uniform float mixv,ra,rb; const float P=3.14159265; vec4 mix2(vec4 p,vec4 q){ return mix(p,q,mixv); }
      vec4 at(sampler2D t,float r){ vec3 n=normalize(d); float u=atan(n.x,-n.z); u=fract((u-r)/(2.*P)+.5); return textureLod(t,vec2(u,asin(clamp(n.y,-1.,1.))/P+.5),0.); }
      void main(){ gl_FragColor=mix2(at(a,ra),at(b,rb)); }` }));
  scene.add(ball);
  const dots = document.createElement('div'); dots.className = 'look-dots'; box.append(dots);
  const load = new THREE.TextureLoader(), cache = {}; let yaw = 0, pitch = -.04, vy = 0, vp = 0, due = true, now = null, fade = null, busy = 0;
  const tex = n => cache[n] ??= load.loadAsync(spots[n].img).then(t => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; }).catch(e => { delete cache[n]; throw e; });
  // headings: 0 = straight into the plot (plan north), clockwise
  const head = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
  async function go(n, face) {
    const me = ++busy; onLoad?.(true); let t; try { t = await tex(n); } finally { if (me === busy) onLoad?.(false); } if (me !== busy) return;
    const s = spots[n], first = !now; uni.a.value = first ? t : (fade ? uni.b.value : uni.a.value); uni.ra.value = first ? s.zero : (fade ? uni.rb.value : uni.ra.value); uni.b.value = t; uni.rb.value = s.zero;
    if (first || face == null) { yaw = s.face ?? s.zero; pitch = -.04; } vy = vp = 0; now = n;
    if (first || calm) { uni.a.value = t; uni.ra.value = s.zero; uni.mixv.value = 0; fade = null; } else { uni.mixv.value = 0; fade = performance.now(); }
    dots.replaceChildren(...(s.to || []).map(k => { const b = document.createElement('button'); b.type = 'button'; b.textContent = spots[k].name; b.dataset.k = k; b.onclick = () => go(k, true); return b; }));
    due = true; onSpot?.(n); (s.to || []).forEach(k => tex(k).catch(() => {}));
  }
  const dir = (h, p) => new THREE.Vector3(Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p));
  function place() { const s = spots[now]; for (const b of dots.children) { const q = s.via?.[b.dataset.k] || spots[b.dataset.k].at, dist = Math.hypot(q[0] - s.at[0], q[1] - s.at[1]), v = dir(head(s.at, q), -Math.atan2(.5, dist)).project(cam), ok = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1; b.hidden = !ok; if (ok) b.style.transform = `translate(${(v.x + 1) / 2 * box.clientWidth}px,${(1 - v.y) / 2 * box.clientHeight}px) translate(-50%,-50%)`; } }
  const drag = new Map(); let pinch = 0;
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', e => { drag.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); vy = vp = 0; box.classList.add('is-drag'); });
  canvas.addEventListener('pointermove', e => { const p = drag.get(e.pointerId); if (!p) return; const k = cam.fov * Math.PI / 180 / box.clientHeight; const dx = e.clientX - p[0], dy = e.clientY - p[1]; drag.set(e.pointerId, [e.clientX, e.clientY]);
    if (drag.size === 2) { const [m, n] = [...drag.values()], L = Math.hypot(m[0] - n[0], m[1] - n[1]); if (pinch) zoom(pinch / L); pinch = L; return; }
    vy = -dx * k; vp = dy * k; yaw += vy; pitch = Math.max(-1.2, Math.min(1.2, pitch + vp)); due = true; });
  const up = e => { drag.delete(e.pointerId); pinch = 0; if (!drag.size) box.classList.remove('is-drag'); }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, .07], ArrowDown: [0, -.07] }[e.key]; if (k) { e.preventDefault(); yaw += k[0]; pitch = Math.max(-1.2, Math.min(1.2, pitch + k[1])); due = true; } });
  function zoom(k) { cam.fov = Math.max(35, Math.min(90, cam.fov * k)); cam.updateProjectionMatrix(); due = true; }
  function resize() { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; gl.setSize(w, h, false); cam.aspect = w / h; cam.fov = cam.aspect < 1 ? 82 : 66; cam.updateProjectionMatrix(); due = true; }
  new ResizeObserver(resize).observe(box); resize();
  let seen = true; new IntersectionObserver(e => { seen = e[0].isIntersecting; due = true; }).observe(box);
  gl.setAnimationLoop(t => { if (!seen || !now) return;
    if (!drag.size && !calm && Math.abs(vy) + Math.abs(vp) > 1e-4) { vy *= .93; vp *= .93; yaw += vy; pitch = Math.max(-1.2, Math.min(1.2, pitch + vp)); due = true; }
    if (fade) { const u = Math.min(1, (t - fade) / 650); uni.mixv.value = u * u * (3 - 2 * u); due = true; if (u === 1) { uni.a.value = uni.b.value; uni.ra.value = uni.rb.value; uni.mixv.value = 0; fade = null; } }
    if (!due) return; due = false; cam.lookAt(dir(yaw, pitch)); cam.updateMatrixWorld(); gl.render(scene, cam); place(); });
  return { go, zoom, ready: go(start) };
}
