// 3D model viewer for the project pages. Loads only when the visitor asks for it.
import * as THREE from 'three';
import { OrbitControls } from './three/OrbitControls.js';
import { GLTFLoader } from './three/GLTFLoader.js';
import { DRACOLoader } from './three/DRACOLoader.js';
import { RoomEnvironment } from './three/RoomEnvironment.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

const pipeColours = { water: '#0f6fd0', rain: '#0a9a8c', soil: '#8a4a1c', waste: '#c98a14' }, pipeParts = /Pipe|Soil|Polyvinyl|PVC|NOT_DEFINED/;
// every pipe takes the colour of its system: the nearest route in the list decides
function tinter(routes) {
  const segs = routes.flatMap(([k, r, p]) => p.slice(1).map((q, i) => ({ r, c: new THREE.Color(pipeColours[k]), l: new THREE.Line3(new THREE.Vector3(...p[i]), new THREE.Vector3(...q)) })));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide }), v = new THREE.Vector3(), n = new THREE.Vector3();
  return geo => { const p = geo.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let best = 9, hit = segs[0]; for (const s of segs) { const d = Math.abs(s.l.closestPointToPoint(v, true, n).distanceTo(v) - s.r); if (d < best) { best = d; hit = s; } } hit.c.toArray(c, i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return mat; };
}

export async function openViewer(box, { url, light, top, pipes, views, start, onProgress, onView }) {
  const canvas = box.querySelector('canvas');
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true });
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false;
  gl.toneMapping = THREE.AgXToneMapping; gl.toneMappingExposure = 1.25;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(getComputedStyle(box).getPropertyValue('--view-bg').trim() || '#2a323c');
  const pm = new THREE.PMREMGenerator(gl); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .62; pm.dispose();
  const cam = new THREE.PerspectiveCamera(32, 1, .5, 200);
  const ctl = new OrbitControls(cam, canvas); ctl.enableDamping = !calm; ctl.dampingFactor = .09; ctl.maxPolarAngle = 1.62; ctl.enablePan = false; ctl.enableZoom = false; ctl.rotateSpeed = .75;
  canvas.style.touchAction = 'pan-y';

  const draco = new DRACOLoader(); draco.setDecoderPath('js/three/draco/');
  const file = await new GLTFLoader().setDRACOLoader(draco).loadAsync(url, e => onProgress?.(e.total ? e.loaded / e.total : 0));
  draco.dispose();
  const tint = pipes && tinter(await (await fetch(pipes)).json());
  const model = file.scene, layers = {}; scene.add(model);
  for (const g of [...model.children]) {
    const name = g.name.replaceAll('_', ' '); layers[name] = g;
    g.traverse(o => { if (!o.isMesh) return;
      const glass = o.material.transparent; o.material.side = THREE.DoubleSide; o.castShadow = !glass; o.receiveShadow = true;
      if (name === 'Roof') { o.material = o.material.clone(); o.userData.base = o.material.opacity; }
      // pipes are thin: clearer colours and no light of their own shape lost against the pale walls
      if (name === 'Pipes' && pipes && pipeParts.test(o.material.name)) o.userData.clear = tint(o.geometry);
      if (o.material.map) o.material.map.anisotropy = 8;
      o.userData.own = o.material; });
  }
  if (light) { // sky light and sun bounce worked out in Blender, on the second UV
    const group = { Walls: 'main', Floors: layers.Rooms ? 'floor' : 'main', Site: 'main', 'Doors and windows': 'main', Furniture: 'inside', Structure: 'frame', Roof: 'roof', Foundations: 'main', Platforms: 'main', Floor: 'main', 'Walls and doors': 'main', 'Steel frame': 'frame', Equipment: 'inside', 'Cables and earthing': 'inside', Facade: 'main', Rooms: 'main', 'Concrete frame': 'frame', Ceilings: 'roof', Services: 'inside' }, maps = {};
    await Promise.all([...new Set(Object.keys(layers).map(k => group[k]).filter(Boolean))].map(async k => { const m = await new THREE.TextureLoader().loadAsync(light + k + '.webp'); m.flipY = false; m.channel = 1; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4; maps[k] = m; }));
    for (const k in layers) if (group[k]) layers[k].traverse(o => { if (!o.isMesh || o.material.transparent || !o.geometry.attributes.uv1) return;
      const m = o.material = o.userData.own = o.material.clone(); m.lightMap = maps[group[k]]; m.lightMapIntensity = 2 * Math.PI;
      m.userData.lit = true; });
    scene.environmentIntensity = .4;
  }
  // the cut: everything above the plane is taken away, cut faces show red like on a section drawing
  gl.localClippingEnabled = true; const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4), cutOn = { value: 0 }, red = new THREE.Color('#e8321a');
  // the ground fades into the dark a few metres outside the walls
  const body = layers.Walls || layers.Facade || layers['Walls and doors'] || model, foot = new THREE.Box3().setFromObject(body), fade = { value: new THREE.Vector4((foot.min.x + foot.max.x) / 2, (foot.min.z + foot.max.z) / 2, (foot.max.x - foot.min.x) / 2, (foot.max.z - foot.min.z) / 2) }, far = { value: new THREE.Vector2(2, 9.5) }, night = { value: scene.background };
  const prepare = m => { if (m.userData.ready) return; m.userData.ready = true; m.clippingPlanes = [plane]; m.clipShadows = true; const lit = m.userData.lit, solid = !m.transparent;
    m.customProgramCacheKey = () => 'p' + +!!lit + +solid;
    m.onBeforeCompile = s => { s.uniforms.cutOn = cutOn; s.uniforms.cutRed = { value: red }; s.uniforms.fade = fade; s.uniforms.fadeAt = far; s.uniforms.night = night;
      s.vertexShader = 'varying vec3 vAt;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
      // a light picture already holds the sky: keep reflections, drop the second helping of soft light
      if (lit) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', ''));
      if (solid) s.fragmentShader = 'uniform float cutOn; uniform vec3 cutRed, night; uniform vec4 fade; uniform vec2 fadeAt; varying vec3 vAt;\n' + s.fragmentShader.replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\n if (cutOn > .5 && !gl_FrontFacing) gl_FragColor.rgb = cutRed;\n gl_FragColor.rgb = mix(gl_FragColor.rgb, night, smoothstep(fadeAt.x, fadeAt.y, length(max(abs(vAt.xz - fade.xy) - fade.zw, 0.))));'); }; };
  model.traverse(o => { if (o.isMesh) { prepare(o.material); if (o.userData.clear) prepare(o.userData.clear); } });
  const size = new THREE.Box3().setFromObject(body), mid = size.getCenter(new THREE.Vector3()), R = size.getSize(new THREE.Vector3()).length() / 2;
  const sun = new THREE.DirectionalLight('#fff0dc', 3.1); sun.position.set(mid.x - R * 1.1, mid.y + R * 1.9, mid.z + R * 1.35); sun.target.position.copy(mid);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, { left: -R * 1.7, right: R * 1.7, top: R * 1.7, bottom: -R * 1.7, near: .5, far: R * 5 }); scene.add(sun, sun.target);
  const ghost = new THREE.MeshBasicMaterial({ color: '#7d93a6', transparent: true, opacity: .045, depthWrite: false, side: THREE.DoubleSide }); ghost.clippingPlanes = [plane];
  const tall = new THREE.Box3().setFromObject(model).max.y;

  // state: roof 0 (on) to 1 (off), layer = on | off | ghost
  const state = { roof: 0, cut: 0, layers: Object.fromEntries(Object.keys(layers).map(k => [k, 'on'])) };
  let due = true, tween = null;
  const draw = () => { due = true; };
  function setRoof(t) {
    state.roof = t; const g = layers.Roof; if (!g) return;
    g.position.y = t * R * .42; const o = 1 - THREE.MathUtils.smoothstep(t, .55, 1);
    g.visible = state.layers.Roof !== 'off' && o > .01;
    g.traverse(m => { if (m.isMesh && m.userData.own === m.material) { const a = m.userData.base * o; m.material.opacity = a; const tr = a < .999; if (m.material.transparent !== tr) { m.material.transparent = tr; m.material.needsUpdate = true; } m.castShadow = o > .6; } });
    gl.shadowMap.needsUpdate = true; draw();
  }
  function setCut(t) { state.cut = t; cutOn.value = t > 0 ? 1 : 0; plane.constant = t > 0 ? (top || tall) * (1 - t) : 1e4; gl.shadowMap.needsUpdate = true; draw(); }
  function setLayer(k, how) {
    if (!layers[k]) return; state.layers[k] = how; layers[k].visible = how !== 'off';
    layers[k].traverse(m => { if (m.isMesh) { m.material = how === 'ghost' ? ghost : m.userData.own; m.castShadow = how === 'on' && !(m.userData.own.transparent && k !== 'Roof'); } });
    if (layers.Pipes && state.layers.Pipes !== 'ghost') layers.Pipes.traverse(m => { if (m.userData.clear) m.material = state.layers.Walls === 'on' ? m.userData.own : m.userData.clear; });
    if (k === 'Roof') setRoof(state.roof); gl.shadowMap.needsUpdate = true; draw();
  }
  function fit(v) { // camera for a named view, further away on narrow screens
    const dir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - v.up), THREE.MathUtils.degToRad(v.turn));
    // fit the box of the building into the picture, seen from this side
    const f = dir.clone().negate(), side = new THREE.Vector3().crossVectors(f, cam.up).normalize(), up = new THREE.Vector3().crossVectors(side, f), th = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), tw = th * cam.aspect; let d = 0;
    for (let i = 0; i < 8; i++) { const c = new THREE.Vector3(i & 1 ? size.max.x : size.min.x, i & 2 ? size.max.y : size.min.y, i & 4 ? size.max.z : size.min.z).sub(mid), z = c.dot(f); d = Math.max(d, Math.abs(c.dot(side)) / tw - z, Math.abs(c.dot(up)) / th - z); }
    d *= v.far || 1.12;
    const at = mid.clone(); at.y += v.y || 0; return { at, pos: at.clone().addScaledVector(dir, d) };
  }
  let now = null;
  function show(name, quick) {
    const v = views[name]; if (!v) return; now = name;
    for (const k in layers) setLayer(k, v.ghost?.includes(k) ? 'ghost' : v.hide?.includes(k) ? 'off' : 'on');
    const to = fit(v), r0 = state.roof, r1 = v.roof || 0, c0 = state.cut, c1 = v.cut || 0, a = new THREE.Spherical().setFromVector3(cam.position.clone().sub(ctl.target)), b = new THREE.Spherical().setFromVector3(to.pos.clone().sub(to.at)), t0 = ctl.target.clone();
    while (b.theta - a.theta > Math.PI) b.theta -= 2 * Math.PI; while (a.theta - b.theta > Math.PI) b.theta += 2 * Math.PI;
    const put = u => { ctl.target.lerpVectors(t0, to.at, u); const s = new THREE.Spherical(a.radius + (b.radius - a.radius) * u, a.phi + (b.phi - a.phi) * u, a.theta + (b.theta - a.theta) * u); cam.position.setFromSpherical(s).add(ctl.target); setRoof(r0 + (r1 - r0) * u); setCut(c0 + (c1 - c0) * u); };
    onView?.(name, state);
    if (quick || calm) { tween = null; put(1); ctl.update(); onView?.(name, state); return; }
    const T = performance.now(); tween = n => { const u = Math.min(1, (n - T) / 1500); put(ease(u)); if (u === 1) { tween = null; onView?.(name, state); } };
  }
  function zoom(k) { tween = null; const o = cam.position.clone().sub(ctl.target); o.setLength(THREE.MathUtils.clamp(o.length() * k, R * .5, R * 6)); cam.position.copy(ctl.target).add(o); ctl.update(); draw(); }
  function turn(dx, dy) { tween = null; const s = new THREE.Spherical().setFromVector3(cam.position.clone().sub(ctl.target)); s.theta += dx; s.phi = THREE.MathUtils.clamp(s.phi + dy, .1, 1.6); cam.position.setFromSpherical(s).add(ctl.target); ctl.update(); draw(); }
  function resize() { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); draw(); }

  ctl.addEventListener('change', draw); ctl.addEventListener('start', () => { tween = null; });
  canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.08], ArrowDown: [0, .08] }[e.key]; if (k) { e.preventDefault(); turn(...k); } else if (e.key === '+' || e.key === '=') zoom(.87); else if (e.key === '-') zoom(1.15); });
  new ResizeObserver(resize).observe(box); resize();
  let seen = true; new IntersectionObserver(e => { seen = e[0].isIntersecting; if (seen) draw(); }).observe(box);
  cam.position.copy(mid).add(new THREE.Vector3(1, 1, 1)); show(start, true);
  gl.setAnimationLoop(n => { if (!seen) return; tween?.(n); ctl.update(); if (due || tween) { due = false; gl.render(scene, cam); } });
  return { show, setRoof(t) { tween = null; setRoof(t); }, setCut(t) { tween = null; if (state.roof) setRoof(0); setCut(t); }, setLayer, zoom, state, layers: Object.keys(layers), wheel(on) { ctl.enableZoom = on; canvas.style.touchAction = on ? 'none' : 'pan-y'; }, current: () => now, info: gl.info };
}
