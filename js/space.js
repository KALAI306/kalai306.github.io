// The moving background: line models of the real buildings. A scan level travels through the floors: below it the finished building, above it the bare frame.
import * as THREE from 'three';
const TOP = { modular: 4.95, commercial: 12.3, house: 5.4, tray: 4.7 }, MID = { modular: [7, 2.4, -5], commercial: [10.5, 5.6, -7.2], house: [6, 1.9, -4], tray: [7.2, 2.3, -3.6] }, R = { modular: 9.4, commercial: 15.5, house: 9.8, tray: 8.8 };
const GAIN = { house: 1.25, tray: 2.6 };
const TONE = { modular: ['#0a1119', '#9cc3e6'], commercial: ['#120d0a', '#e3b184'], house: ['#08130f', '#b9f2d6'], tray: ['#100f0a', '#ecd98c'] };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function space(canvas, first, label) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); gl.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, .1, 400), bg = new THREE.Color(TONE[first][0]), bgTo = bg.clone(), ink = new THREE.Color(TONE[first][1]), inkTo = ink.clone();
  const U = { uIn: { value: 0 }, uScan: { value: 0 }, uAll: { value: 1 }, uInk: { value: ink }, uRed: { value: new THREE.Color('#ff3a1f') }, uFar: { value: 40 }, uOut: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 mid; attribute vec2 info; uniform float uIn, uScan, uFar, uOut; varying float vA, vG;
      void main(){ float k = smoothstep(info.x * .62, info.x * .62 + .38, uIn); float a = info.x * 91.7;
        vec3 fly = vec3(sin(a * 7.1) * 7., 5. + 9. * fract(a * 3.3), cos(a * 5.3) * 7.) * (1. - k) * (1. - k) + vec3(0., -uOut * uOut * (2. + 7. * info.x), 0.);
        vec3 p = mid + (position - mid) * k * (1. - uOut * .8) + fly; vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v;
        float under = smoothstep(uScan + .02, uScan - .5, p.y); vG = exp(-abs(p.y - uScan) * 9.) * k; float skin = info.y;
        vA = mix(.12 + .07 * under, .012 + .17 * under, skin) * k * (1. - uOut) * clamp(1.9 - (-v.z) / uFar, .12, 1.); }`,
    fragmentShader: `uniform vec3 uInk, uRed; uniform float uAll; varying float vA, vG; void main(){ gl_FragColor = vec4(mix(uInk, uRed, clamp(vG * 1.5, 0., 1.)), (vA + vG * .42) * uAll); }` });
  // ground: small survey crosses, fading into the distance
  const cross = [], N = 34; for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) { const x = i * 2.4, z = j * 2.4, s = (i % 5 === 0 && j % 5 === 0) ? .34 : .1; cross.push(x - s, 0, z, x + s, 0, z, x, 0, z - s, x, 0, z + s); }
  const gGeo = new THREE.BufferGeometry(); gGeo.setAttribute('position', new THREE.Float32BufferAttribute(cross, 3));
  const gMat = new THREE.ShaderMaterial({ uniforms: { uInk: U.uInk, uAll: U.uAll }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexShader: 'varying float d; void main(){ vec4 v = modelViewMatrix * vec4(position,1.); d = length(position.xz); gl_Position = projectionMatrix * v; }', fragmentShader: 'uniform vec3 uInk; uniform float uAll; varying float d; void main(){ gl_FragColor = vec4(uInk, .36 * uAll * smoothstep(74., 6., d)); }' });
  const ground = new THREE.LineSegments(gGeo, gMat); ground.frustumCulled = false; scene.add(ground);
  // the scan level itself: a thin red frame around the building with a faint sheet of light in it
  const level = new THREE.Group(), fr = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(p => new THREE.Vector3(p[0], 0, p[1]))), new THREE.LineBasicMaterial({ color: '#ff3a1f', transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthTest: false }));
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff3a1f', transparent: true, opacity: .05, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false })); level.add(fr, sheet); scene.add(level);

  const cache = {}, load = id => cache[id] ??= fetch(`models/${id}-lines.bin`).then(r => r.arrayBuffer()).then(b => {
    const n = b.byteLength / 13, I = new Int16Array(b, 0, n * 6), K = new Uint8Array(b, n * 12), take = Math.min(n, innerWidth < 700 ? 6000 : n), P = new Float32Array(take * 6), M = new Float32Array(take * 6), F = new Float32Array(take * 4), box = new THREE.Box3(), v = new THREE.Vector3(), [cx, , cz] = MID[id];
    for (let i = 0; i < take; i++) { for (let k = 0; k < 6; k++) P[i * 6 + k] = I[i * 6 + k] / 200 - [cx, 0, cz][k % 3]; const s = Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1; for (let e = 0; e < 2; e++) { for (let k = 0; k < 3; k++) M[i * 6 + e * 3 + k] = (P[i * 6 + k] + P[i * 6 + 3 + k]) / 2; F[i * 4 + e * 2] = s; F[i * 4 + e * 2 + 1] = K[i]; if (!K[i] || P[i * 6 + e * 3 + 1] > .4) box.expandByPoint(v.fromArray(P, i * 6 + e * 3)); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('mid', new THREE.BufferAttribute(M, 3)); g.setAttribute('info', new THREE.BufferAttribute(F, 2)); const o = new THREE.LineSegments(g, mat); o.frustumCulled = false; o.userData = { box, id }; return o; });

  // where the building stands in the picture: side -1 left .. 1 right, near 1 = fills the height, dim 0..1
  let now = null, want = first, phase = 'in', t0 = 0, last = 0, hold = null; const at = { side: .5, near: 1, up: 15, dim: 1, lift: 0 }, to = { ...at }; let mx = 0, my = 0, spin = -.6, dirty = true;
  async function show(id) { want = id; bgTo.set(TONE[id][0]); inkTo.set(TONE[id][1]); if (now?.userData.id === id && phase !== 'out') return; if (now) { phase = 'out'; t0 = performance.now(); } await load(id); dirty = true; }
  function swap(n) { load(want).then(o => { if (now) scene.remove(now); now = o; scene.add(o); phase = 'in'; t0 = performance.now(); U.uOut.value = 0; U.uIn.value = calm ? 1 : 0; const b = o.userData.box; level.scale.set((b.max.x - b.min.x) / 2 + 1.1, 1, (b.max.z - b.min.z) / 2 + 1.1); level.position.x = (b.max.x + b.min.x) / 2; level.position.z = (b.max.z + b.min.z) / 2; dirty = true; }); phase = 'wait'; }
  const size = () => { const w = innerWidth, h = canvas.clientHeight || innerHeight; gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true; }; addEventListener('resize', size); size();
  if (!calm) addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; } }, { passive: true });
  const right = new THREE.Vector3(), tip = new THREE.Vector3(); let off = false, sx = 0, sy = 0;
  function frame(n) {
    if (off || document.hidden || calm && !dirty) return; const dt = Math.min(60, n - last) / 1000; last = n; dirty = false; const e = calm ? 1 : 1 - Math.exp(-dt * 2.6);
    if (phase === 'out') { U.uOut.value = Math.min(1, (n - t0) / 550); if (U.uOut.value === 1 || calm) swap(n); } else if (phase === 'in') { const k = calm ? 1 : Math.min(1, (n - t0) / 2600); U.uIn.value = 1 - (1 - k) ** 2; if (k === 1) phase = 'on'; }
    for (const k in at) at[k] += (to[k] - at[k]) * e; bg.lerp(bgTo, e); ink.lerp(inkTo, e); scene.background = bg; U.uAll.value = at.dim * (GAIN[now?.userData.id] || 1);
    const id = now?.userData.id || first, top = TOP[id], wide = Math.min(1, cam.aspect / 1.5), d = R[id] * 3.05 / at.near / (.34 + .66 * wide); U.uFar.value = d * 1.05;
    const s = hold ?? (.5 - .5 * Math.cos(n / 1000 * .42)); U.uScan.value += ((-.1 + s * (top + .35)) - U.uScan.value) * (calm ? 1 : Math.min(1, dt * 5)); level.position.y = U.uScan.value; const on = at.dim * (phase === 'on' ? 1 : U.uIn.value) * (1 - U.uOut.value); fr.material.opacity = .75 * on; sheet.material.opacity = .045 * on;
    sx += (mx - sx) * e; sy += (my - sy) * e; const turn = spin + (calm ? 0 : n / 1000 * .045) + scrollY / innerHeight * .34 + sx * .35, up = THREE.MathUtils.degToRad(at.up + sy * 9), y = MID[id][1];
    cam.position.set(Math.sin(turn) * Math.cos(up) * d, y + Math.sin(up) * d, Math.cos(turn) * Math.cos(up) * d); cam.lookAt(0, y, 0); cam.updateMatrixWorld(); right.setFromMatrixColumn(cam.matrixWorld, 0); const w = Math.tan(THREE.MathUtils.degToRad(17)) * d; cam.position.addScaledVector(right, -at.side * w * cam.aspect * .5); cam.position.y -= at.lift * w * (cam.aspect < .8 ? 1.5 : .5);
    gl.render(scene, cam);
    if (label && now) { const b = level; let best = -9; for (const q of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = new THREE.Vector3(q[0], 0, q[1]).applyMatrix4(b.matrixWorld).project(cam); if (p.x > best) { best = p.x; tip.copy(p); } } const X = (tip.x + 1) / 2 * innerWidth, Y = (1 - tip.y) / 2 * canvas.clientHeight; label.style.transform = `translate(${Math.min(innerWidth - 90, X + 10)}px,${Y - 11}px)`; label.style.opacity = on > .75 ? 1 : 0; const m = Math.max(0, U.uScan.value); label.textContent = (m < .005 ? '0.00' : '+' + m.toFixed(2)) + ' m'; }
  }
  load(first).then(() => swap()); gl.setAnimationLoop(frame);
  return { show, place(o) { Object.assign(to, { side: .5, near: 1, up: 15, dim: 1, lift: 0 }, o); dirty = true; }, jump(o) { this.place(o); Object.assign(at, to); }, hold(v) { hold = v; dirty = true; }, sleep(v) { off = v; dirty = true; }, get id() { return want; } };
}
