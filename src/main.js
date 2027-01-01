import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GARDEN } from './config.js';
import { rng } from './random.js';
import { lilyGeometry, butterflySprite, wordPetals } from './art.js';
import { loadFace } from './portrait.js';

// The whole opening runs on the song's clock, in seconds after it starts (see song in config.js).
const SCREENS = [
  [0.3, 2.9, GARDEN.opening[0]],
  [3.1, 5.7, GARDEN.opening[1]],
  [5.9, 9.5, GARDEN.opening[2]],
];
const BRIGHT = 9.8; // the dark turns to light and the film begins
const HYPE = 26; // the song lifts, and the portrait is there
const END = 22;
const params = new URLSearchParams(location.search);
const exporting = params.has('export');
const stage = document.getElementById('stage');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (error) {
  document.getElementById('loading').textContent = 'This garden needs WebGL. Try opening it in a browser with hardware acceleration.';
  throw error;
}
renderer.domElement.setAttribute('aria-hidden', 'true');
stage.prepend(renderer.domElement);
const overlay = document.createElement('canvas');
renderer.domElement.after(overlay);
const ink = overlay.getContext('2d');

const scene = new THREE.Scene();
scene.background = new THREE.Color('#cfe8fb');
const camera = new THREE.PerspectiveCamera(50, 9 / 16, 0.1, 700);
const coarse = matchMedia('(pointer: coarse)').matches;
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: coarse ? 2 : 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new OutputPass());

const U = { time: { value: 0 }, breeze: { value: 1 }, haze: { value: 0.008 }, snug: { value: 1 }, closeUp: { value: 0 }, afar: { value: 1 } };
const AIR = 'vec3(0.70, 0.86, 0.97)'; // sunlit haze, shared by sky, soil and flowers
const R = rng(99);
const lin = (hex) => new THREE.Color(hex);

// ---------- wind ----------
// Gust fronts roll across the whole garden, so neighbouring flowers lean together.
const WIND = /* glsl */`
  uniform float time, breeze;
  const vec2 DOWNWIND = vec2(0.86, 0.51);
  float gustAt(vec2 p) {
    float along = dot(p, DOWNWIND), across = dot(p, vec2(-0.51, 0.86));
    float g = 0.5 + 0.5 * sin(along * 0.42 - time * 1.15 + sin(across * 0.31 + time * 0.23) * 1.3);
    return g * g * (3.0 - 2.0 * g);
  }
  vec2 windAt(vec2 p, float gust) {
    float flutter = sin(dot(p, vec2(1.0, 1.6)) - time * 3.1);
    return (DOWNWIND * (gust - 0.35) + vec2(-0.51, 0.86) * flutter * 0.2 * (0.4 + gust)) * breeze;
  }
  float reach(float h) { return 0.11 + 0.08 * h; }`;

// ---------- garden of lilies ----------
const lilyMaterial = new THREE.ShaderMaterial({
  uniforms: { ...U, wordsMap: { value: wordPetals(GARDEN.petals) } },
  side: THREE.DoubleSide,
  vertexShader: WIND + /* glsl */`
    attribute float part; attribute vec2 axis; attribute vec3 tint; attribute float seed, mosaic, shown;
    uniform float snug, closeUp;
    varying vec2 vUv, vGround; varying vec3 vTint, vN, vView; varying float vPart, vSeed, vMosaic, vGust, vTurn;
    void main() {
      vUv = uv; vTint = tint; vPart = part; vSeed = seed; vMosaic = mosaic;
      vec3 head = instanceMatrix[3].xyz;
      float size = length(instanceMatrix[0].xyz);
      // Portrait flowers overlap from above, and draw apart into single blooms up close.
      vec3 local = position * mix(1.0, snug, step(0.5, mosaic)) * min(shown, 1.0);
      if (shown > 1.5 && part > 0.5) local *= closeUp;
      vGround = head.xz; vGust = gustAt(head.xz);
      vec2 wind = windAt(head.xz, vGust);
      vec3 w = (instanceMatrix * vec4(local, 1.0)).xyz;
      // The stem stays rooted: the head slides, nods, and its petal tips flutter.
      w.y -= dot(w.xz - head.xz, wind) * 0.55 / max(breeze, 1.0);
      w.y += sin(time * 4.2 + seed * 40.0 + uv.x * 2.0) * uv.y * uv.y * size * 0.07 * breeze * (0.3 + vGust) * (1.0 - step(0.5, part));
      w.xz += wind * reach(head.y);
      // Petals pointing away from the viewer turn their letters round, so the words are never upside down.
      vTurn = step(0.0, (mat3(modelViewMatrix) * (mat3(instanceMatrix) * vec3(axis.x, 0.0, axis.y))).y);
      vec3 n = mat3(instanceMatrix) * normal;
      n.xz += wind * 0.55 / max(breeze, 1.0) * n.y;
      vec4 mv = modelViewMatrix * vec4(w, 1.0);
      vN = normalize(mat3(modelViewMatrix) * n);
      vView = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    uniform float time, haze, closeUp, afar;
    uniform sampler2D wordsMap;
    varying vec2 vUv, vGround; varying vec3 vTint, vN, vView; varying float vPart, vSeed, vMosaic, vGust, vTurn;
    void main() {
      float t = vUv.y, s = abs(vUv.x);
      vec2 inkUv = vec2(0.5 - vUv.x * 0.5, 1.0 - t);
      if (vTurn > 0.5) inkUv = 1.0 - inkUv;
      if (gl_FrontFacing) inkUv.x = 1.0 - inkUv.x;
      // Portrait flowers are small, so their words are twice the size, or no one could get close enough to read them.
      if (vMosaic > 0.5) inkUv *= 0.5;
      // Far away a petal is solid colour; the gaps between its words open as you approach.
      float footprint = max(length(dFdx(inkUv)), length(dFdy(inkUv))) * 2048.0;
      float near = 1.0 - smoothstep(2.3, 6.9, footprint);
      float ink = smoothstep(0.3, 0.55, texture2D(wordsMap, inkUv).a);
      float gap = vPart < 0.5 ? near * (1.0 - ink) : 0.0;
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      float key = max(dot(n, normalize(vec3(-0.4, 0.7, 0.6))), 0.0);
      float rim = pow(1.0 - abs(dot(n, normalize(vView))), 2.0);
      // Stargazer petals: pale edges, a deep rib, freckles and a fresh green throat.
      vec3 petal = mix(vTint * vec3(1.0, 0.72, 0.84), vTint, smoothstep(0.1, 0.7, t));
      petal = mix(petal, vec3(1.0, 0.9, 0.94), smoothstep(0.5, 1.0, s) * 0.6);
      petal = mix(petal, vTint * vec3(0.85, 0.3, 0.5), (1.0 - smoothstep(0.0, 0.2, s)) * (1.0 - smoothstep(0.45, 0.95, t)) * 0.55);
      vec2 cell = vec2(vUv.x * 9.0, t * 20.0) + vSeed * 7.0;
      float freckle = step(0.72, fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453)) * (1.0 - smoothstep(0.16, 0.3, length(fract(cell) - 0.5)));
      petal = mix(petal, vTint * vec3(0.6, 0.06, 0.2), freckle * step(0.16, t) * step(t, 0.62) * step(s, 0.62) * (1.0 - near) * 0.8);
      petal = mix(petal, vec3(0.72, 0.84, 0.3), (1.0 - smoothstep(0.02, 0.24, t)) * 0.75);
      vec3 c = petal * (0.62 + 0.48 * key) + petal * petal * rim * 0.22;
      if (vPart > 1.5) c = vec3(0.62, 0.16, 0.02) * (0.5 + 0.7 * key);
      else if (vPart > 0.5) c = vec3(0.6, 0.76, 0.25) * (0.5 + 0.65 * key);
      float soft = 1.0 - step(0.5, vPart);
      vec3 halfLight = normalize(normalize(vView) + vec3(-0.30, 0.50, 0.81));
      float sheen = pow(max(dot(n, halfLight), 0.0), 18.0);
      float flash = pow(max(0.0, sin(vSeed * 95.0 + time * 1.7)), 20.0);
      vec3 planted = vTint * (0.76 + 0.42 * key + 0.2 * t) + sqrt(vTint) * sheen * 0.1;
      float depth = (0.5 + 0.62 * smoothstep(0.0, 0.6, t)) * (0.84 + 0.3 * vSeed) * (0.78 + 0.36 * key) + 0.2 * smoothstep(0.6, 1.0, s);
      planted *= mix(1.0, depth, closeUp);
      if (vPart > 0.5) planted = c;
      c = mix(c, planted, vMosaic) + vec3(1.0, 0.93, 0.85) * sheen * 0.1 * soft;
      // Shine: a ribbon of sunlight crossing the garden, and a glow on every gust.
      float ribbon = dot(vGround, vec2(0.8, -0.6)) - mix(-22.0, 22.0, fract(time * 0.12));
      ribbon = exp(-ribbon * ribbon * 0.22);
      c *= 1.0 + soft * (ribbon * 0.42 + vGust * 0.12);
      // Up close, deep letters on a pale petal.
      c *= mix(vec3(1.0), mix(vec3(0.86, 0.34, 0.52), vec3(0.5), step(0.5, vMosaic)), near * soft);
      c = mix(c, mix(vec3(1.0, 0.95, 0.965), vTint, 0.22) * (0.74 + 0.28 * key), smoothstep(0.0, 0.92, gap));
      // Seen from high up, the field glows a richer, sunlit pink.
      c = mix(c, max(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.28), 0.0) * 1.2, afar * soft * (1.0 - vMosaic * 0.55));
      vec3 over = max(c - 0.82, 0.0);
      c = min(c, vec3(0.82)) + over / (1.0 + over * 6.0);
      c += sqrt(vTint) * soft * flash * (1.0 - near) * mix(0.1, 0.5, step(0.5, vMosaic)) * (0.3 + 1.2 * ribbon + 0.4 * vGust);
      float fog = 1.0 - exp(-pow(length(vView) * haze, 2.0));
      gl_FragColor = vec4(mix(c, ${AIR}, fog), 1.0);
    }`,
});

const garden = new THREE.Group();
scene.add(garden);
const WHITE = ['#ffffff', '#fff3f8', '#ffe6f0'];
const PINK = ['#ff5fa2', '#ff7fb8', '#ff9cca', '#f43f8e', '#ffb6d8', '#ff6fb0', '#ea2f80', '#ffc9e2', '#ff8ac0', '#ffe3ef'];
const ROSE = ['#d81b6a', '#e0287a', '#c9145f', '#ec3c8b'];
const pick = (a) => a[Math.floor(R() * a.length)];

function lilies(list, geometry, cull = false) {
  const tint = new Float32Array(list.length * 3), seed = new Float32Array(list.length);
  const mosaic = new Float32Array(list.length), shown = new Float32Array(list.length).fill(1);
  const mesh = new THREE.InstancedMesh(geometry, lilyMaterial, list.length);
  const o = new THREE.Object3D();
  list.forEach((f, i) => {
    o.position.set(f.x, f.h, f.z);
    o.rotation.set((R() - 0.5) * 0.55, R() * Math.PI * 2, (R() - 0.5) * 0.55);
    if (f.study) o.rotation.set(0, f.yaw, 0);
    o.scale.setScalar(f.s);
    o.updateMatrix();
    f.tx = o.matrix.elements[4] / o.matrix.elements[5]; f.tz = o.matrix.elements[6] / o.matrix.elements[5];
    mesh.setMatrixAt(i, o.matrix);
    lin(f.c).toArray(tint, i * 3);
    mosaic[i] = f.mosaic ?? 0;
    seed[i] = R();
  });
  mesh.geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3));
  mesh.geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 1));
  mesh.geometry.setAttribute('mosaic', new THREE.InstancedBufferAttribute(mosaic, 1));
  mesh.geometry.setAttribute('shown', new THREE.InstancedBufferAttribute(shown, 1).setUsage(THREE.DynamicDrawUsage));
  mesh.frustumCulled = cull;
  garden.add(mesh);
  return mesh;
}

// The photograph supplies planting positions and colors only. Every visible
// bloom is a lily mesh in the ground from the first frame.
const face = await loadFace(import.meta.env.BASE_URL + 'portrait.json').catch((error) => {
  document.getElementById('loading').textContent = 'The portrait couldn’t load. Please reload the garden.';
  throw error;
});
const faceZ = -1.65;
const portraitBed = face.size.map((size, i) => {
  const [x, y] = face.pos.slice(i * 2, i * 2 + 2);
  const color = new THREE.Color().setRGB(...face.col.slice(i * 3, i * 3 + 3), THREE.SRGBColorSpace);
  // Keep the darkest flowers distinguishable from bare earth.
  color.r += 0.032; color.g += 0.009; color.b += 0.045;
  return { x, z: faceZ - y, h: 0.16 + R() * 0.035, s: size * (0.52 + R() * 0.06), c: color, mosaic: 1 };
});
const portraitMesh = lilies(portraitBed, lilyGeometry(4, 2, false));

const inscriptionZ = faceZ + face.height * 0.5 + 1.75;
const mask = document.createElement('canvas');
mask.width = 760; mask.height = 160;
const letters = mask.getContext('2d', { willReadFrequently: true });
letters.font = 'bold italic 91px Georgia';
// Longer words are planted smaller, so they always fit the bed.
letters.font = `bold italic ${Math.min(91, Math.floor(91 * 620 / letters.measureText(GARDEN.inscription).width))}px Georgia`;
letters.textAlign = 'center'; letters.textBaseline = 'middle';
letters.fillText(GARDEN.inscription, mask.width / 2, mask.height / 2);
const pixels = letters.getImageData(0, 0, mask.width, mask.height).data;
const inscription = [];
for (let y = 5; y < mask.height; y += 6) for (let x = 5; x < mask.width; x += 6) {
  if (pixels[(y * mask.width + x) * 4 + 3] < 155) continue;
  inscription.push({ x: (x - 380 + R() * 2) * 0.0178 - 0.1, z: inscriptionZ + (y - 80 + R() * 2) * 0.0178,
    h: 0.34 + R() * 0.05, s: 0.095 + R() * 0.019, c: pick(['#ffffff', '#fffaf0', '#fff1d8']), mosaic: 0.95 });
}
const inscriptionMesh = lilies(inscription, lilyGeometry(4, 2, false));

const border = [], front = [], bedding = [], field = [];
const halo = (a) => [8.3 * Math.cos(a), 1.4 + 10.4 * Math.sin(a)];
for (let i = 0; i < 460; i++) {
  const [x, z] = halo(i / 460 * Math.PI * 2);
  border.push({ x: x + (R() - 0.5) * 0.8, z: z + (R() - 0.5) * 0.8,
    h: 0.26 + R() * 0.26, s: 0.28 + R() * 0.22, c: pick(i % 6 === 0 ? ['#ffd34d', '#ffb13b'] : WHITE) });
}
// Pink lilies fill every gap between the portrait, the words and the white ring.
const taken = new Set(portraitBed.map((f) => `${Math.round(f.x * 5)},${Math.round(f.z * 5)}`));
for (let x = -8.6; x < 8.6; x += 0.23) for (let z = -9.3; z < 12.2; z += 0.23) {
  const px = x + (R() - 0.5) * 0.2, pz = z + (R() - 0.5) * 0.2;
  if ((px / 8.5) ** 2 + ((pz - 1.4) / 10.6) ** 2 > 1 || taken.has(`${Math.round(px * 5)},${Math.round(pz * 5)}`)) continue;
  const words = Math.abs(pz - inscriptionZ) < 1.25;
  // Smaller beside the portrait, so they never lie across its edge.
  const edge = [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => taken.has(`${Math.round(px * 5) + i},${Math.round(pz * 5) + j}`)));
  bedding.push({ x: px, z: pz, h: 0.1 + R() * 0.06, s: (0.2 + R() * 0.06) * (edge ? 0.6 : 1), c: pick(words ? ROSE : PINK) });
}
// The garden itself: dense around the portrait, and running on towards the horizon.
const reachOut = coarse ? 62 : 88;
const sow = (step, from, to) => {
  for (let x = -to; x < to; x += step) for (let z = -to; z < to; z += step) {
    const px = x + (R() - 0.5) * step * 1.5, pz = z + (R() - 0.5) * step * 1.5, away = Math.hypot(px, pz) + (R() - 0.5) * 9;
    if (away < from || away > to || (px / 8.8) ** 2 + ((pz - 1.4) / 10.9) ** 2 < 1) continue;
    // Drifts of lighter and deeper pink, so it reads as a planted landscape.
    const drift = Math.sin(px * 0.21 + Math.sin(pz * 0.13) * 2) + Math.sin(pz * 0.19 - px * 0.07) + (R() - 0.5) * 1.6;
    const c = drift > 1.3 ? pick(WHITE) : drift < -1.1 ? pick(ROSE) : pick(PINK), near = from === 0;
    const f = { x: px, z: pz, h: 0.26 + R() * 0.32, s: near ? 0.32 + R() * 0.18 : 0.6 + R() * 0.3, c };
    (near && pz > 7 && pz < 17 && Math.abs(px) < 10 ? front : field).push(f);
  }
};
sow(0.4, 0, 27);
sow(0.8, 27, reachOut);
// Three large blooms around the bed. The opening begins inside the first one.
const studies = [
  { x: -1.1, z: 10.3, h: 1.12, s: 1.02, c: '#ff5c9f', yaw: 0.24, study: true },
  { x: 7.7, z: 4.6, h: 1.0, s: 0.98, c: '#ff86bd', yaw: 0.64, study: true },
  { x: -7.9, z: -0.5, h: 1.0, s: 1.02, c: '#ff74b2', yaw: 0.4, study: true },
];
lilies(studies, lilyGeometry(24, 12));
lilies(border, lilyGeometry(7, 4));
lilies(front, lilyGeometry(7, 4));
const beddingMesh = lilies(bedding, lilyGeometry(3, 2, false));
// The field is planted in plots, so plots out of view cost nothing to draw.
const plots = new Map();
for (const f of field) {
  const key = `${Math.floor(f.x / 15)},${Math.floor(f.z / 15)}`;
  plots.has(key) ? plots.get(key).push(f) : plots.set(key, [f]);
}
const fieldMeshes = [...plots.values()].map((list) => [list, lilies(list, lilyGeometry(3, 2, false), true)]);

const plants = [...studies, ...border, ...front, ...portraitBed, ...inscription, ...bedding, ...field];
// A stem with four long leaves.
const stemGeometry = (() => {
  const g = new THREE.CylinderGeometry(0.5, 1, 1, 3, 2, true).translate(0, 0.5, 0);
  const at = [...g.attributes.position.array], index = [...g.index.array];
  for (let k = 0; k < 4; k++) {
    const a = k * 2.4, y = 0.12 + k * 0.17, n = at.length / 3, c = Math.cos(a), d = Math.sin(a);
    at.push(0, y, 0, c * 7 - d * 1.8, y + 0.2, d * 7 + c * 1.8, c * 7 + d * 1.8, y + 0.2, d * 7 - c * 1.8, c * 15, y + 0.12, d * 15);
    index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  out.setIndex(index);
  return out;
})();
const rooted = plants.filter((f) => Math.hypot(f.x, f.z) < 34);
const stems = new THREE.InstancedMesh(stemGeometry, new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: WIND + /* glsl */`
    varying float vUp, vDist;
    void main() {
      vec3 w = (instanceMatrix * vec4(position, 1.0)).xyz, root = instanceMatrix[3].xyz;
      vUp = position.y;
      w.xz += windAt(root.xz, gustAt(root.xz)) * reach(instanceMatrix[1].y) * vUp * vUp;
      vec4 mv = modelViewMatrix * vec4(w, 1.0);
      vDist = length(mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    uniform float haze; varying float vUp, vDist;
    void main() {
      float fog = 1.0 - exp(-pow(vDist * haze, 2.0));
      gl_FragColor = vec4(mix(mix(vec3(0.035, 0.13, 0.03), vec3(0.17, 0.4, 0.08), vUp), ${AIR}, fog), 1.0);
    }`,
}), rooted.length);
const dummy = new THREE.Object3D();
rooted.forEach((f, i) => {
  const girth = f.mosaic ? 0.006 : 0.008 + f.s * 0.022;
  dummy.position.set(f.x, 0, f.z); dummy.scale.set(girth, f.h, girth); dummy.updateMatrix(); stems.setMatrixAt(i, dummy.matrix);
});
stems.frustumCulled = false;
// Grass, with a painted hint of more lilies beyond the planted ones. Under the portrait the
// soil takes a blurred tint of the flowers above it, so no green shows through the portrait.
const soil = face.soil;
const soilMap = new THREE.CanvasTexture(soil); soilMap.colorSpace = THREE.SRGBColorSpace;
const ground = new THREE.Mesh(new THREE.CircleGeometry(480, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: { ...U, soilMap: { value: soilMap }, bed: { value: new THREE.Vector3(14, face.height, faceZ) } },
  vertexShader: `varying vec2 vP; varying float vDist; void main(){ vP = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: /* glsl */`
    uniform float haze, afar; uniform sampler2D soilMap; uniform vec3 bed; varying vec2 vP; varying float vDist;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      float fine = noise(vP * 5.0) * 0.5 + noise(vP * 19.0) * 0.5;
      vec3 c = mix(vec3(0.05, 0.17, 0.035), vec3(0.16, 0.38, 0.07), fine);
      float drift = noise(vP * 0.16), bloomy = smoothstep(0.28, 0.6, noise(vP * 1.1) * 0.5 + noise(vP * 2.3) * 0.5);
      vec3 pink = mix(vec3(0.92, 0.17, 0.42), vec3(1.0, 0.56, 0.74), drift);
      c = mix(c, pink, bloomy * smoothstep(${(reachOut * 0.7).toFixed(1)}, ${reachOut.toFixed(1)}, length(vP)) * 0.9);
      c = mix(c, pink * 0.85, (0.35 + 0.65 * bloomy) * afar * 0.75);
      vec2 uv = vec2(vP.x / bed.x + 0.5, 0.5 - (vP.y - bed.z) / bed.y);
      if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { vec4 t = texture2D(soilMap, uv); c = mix(c, t.rgb * 0.8, smoothstep(0.35, 0.9, t.a) * afar); }
      float fog = 1.0 - exp(-pow(vDist * haze, 2.0));
      gl_FragColor = vec4(mix(c, ${AIR}, fog), 1.0);
    }`,
}));
garden.add(stems, ground);

// The flowers nearest to the viewer are swapped for fuller lilies with stamens.
const small = [[portraitBed, portraitMesh], [inscription, inscriptionMesh], [bedding, beddingMesh], ...fieldMeshes]
  .flatMap(([list, mesh]) => list.map((f, i) => ({ x: f.x, z: f.z, mesh, i, away: 0 })));
const full = lilies(Array.from({ length: coarse ? 180 : 320 }, () => ({ x: 0, z: 0, h: 0, s: 1, c: '#fff' })), lilyGeometry(14, 6));
full.visible = false;
let swapped = [], swappedAt = null;
function showFull(x, z, D) {
  if (D > 3) {
    if (!swapped.length) return;
    for (const f of swapped) { f.mesh.geometry.attributes.shown.array[f.i] = 1; f.mesh.geometry.attributes.shown.needsUpdate = true; }
    swapped = []; swappedAt = null; full.visible = false;
    return;
  }
  if (swappedAt && Math.hypot(x - swappedAt.x, z - swappedAt.z) < Math.max(0.12, D * 0.2)) return;
  swappedAt = { x, z };
  for (const f of swapped) { f.mesh.geometry.attributes.shown.array[f.i] = 1; f.mesh.geometry.attributes.shown.needsUpdate = true; }
  for (const f of small) f.away = (f.x - x) ** 2 + (f.z - z) ** 2;
  swapped = small.filter((f) => f.away < 9).sort((a, b) => a.away - b.away).slice(0, full.instanceMatrix.count);
  swapped.forEach((f, n) => {
    const from = f.mesh.geometry.attributes, to = full.geometry.attributes;
    full.instanceMatrix.array.set(f.mesh.instanceMatrix.array.subarray(f.i * 16, f.i * 16 + 16), n * 16);
    to.tint.array.set(from.tint.array.subarray(f.i * 3, f.i * 3 + 3), n * 3);
    to.seed.array[n] = from.seed.array[f.i]; to.mosaic.array[n] = from.mosaic.array[f.i]; to.shown.array[n] = 2;
    from.shown.array[f.i] = 0; from.shown.needsUpdate = true;
  });
  for (const a of [full.instanceMatrix, full.geometry.attributes.tint, full.geometry.attributes.seed, full.geometry.attributes.mosaic, full.geometry.attributes.shown]) a.needsUpdate = true;
  full.count = swapped.length; full.visible = swapped.length > 0;
}

// ---------- sky ----------
const sky = new THREE.Mesh(new THREE.SphereGeometry(560, 48, 32), new THREE.ShaderMaterial({
  uniforms: U, side: THREE.BackSide, depthWrite: false,
  vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform float time; varying vec3 vD;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec3 d = normalize(vD), sun = normalize(vec3(-0.34, 0.36, -0.87));
      float up = max(d.y, 0.0);
      vec3 c = mix(${AIR}, vec3(0.13, 0.42, 0.86), smoothstep(0.0, 0.62, up));
      vec2 q = d.xz / (up + 0.14) * 1.5 + time * 0.012;
      float cloud = noise(q) * 0.5 + noise(q * 2.1) * 0.27 + noise(q * 4.3) * 0.15 + noise(q * 9.0) * 0.08;
      c = mix(c, vec3(0.97, 0.97, 0.96), smoothstep(0.5, 0.78, cloud) * smoothstep(0.02, 0.2, up) * 0.9);
      float s = max(dot(d, sun), 0.0);
      c += vec3(1.0, 0.82, 0.5) * (pow(s, 14.0) * 0.22 + pow(s, 160.0) * 0.5) + vec3(2.2, 2.0, 1.5) * smoothstep(0.9985, 0.9992, s);
      gl_FragColor = vec4(c, 1.0);
    }`,
}));
sky.renderOrder = -2; sky.frustumCulled = false;
scene.add(sky);

// ---------- petals on the wind ----------
const loose = new THREE.InstancedBufferGeometry();
{
  const q = new THREE.PlaneGeometry(1, 1, 1, 2), n = 130, a = new Float32Array(n * 4);
  loose.index = q.index; loose.setAttribute('position', q.attributes.position); loose.setAttribute('uv', q.attributes.uv);
  for (let i = 0; i < a.length; i++) a[i] = R();
  loose.setAttribute('r', new THREE.InstancedBufferAttribute(a, 4)); loose.instanceCount = n;
}
const drifting = new THREE.Mesh(loose, new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: /* glsl */`
    attribute vec4 r; uniform float time; varying vec2 vUv; varying float vShade;
    void main() {
      vUv = uv;
      float speed = 1.1 + r.w * 1.3;
      vec3 at = vec3(fract(r.x + time * 0.86 * speed / 48.0) * 48.0 - 24.0, 0.7 + r.y * 4.5 + sin(time * 0.9 + r.z * 20.0) * 0.5, fract(r.z + time * 0.51 * speed / 48.0) * 48.0 - 24.0);
      float a = time * (1.2 + r.w * 2.0) + r.x * 20.0, b = time * 0.9 + r.y * 20.0;
      vec3 p = vec3(position.xy * vec2(0.11, 0.2) * (0.7 + r.w * 0.6), position.y * position.y * 0.14);
      p.yz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.yz;
      p.xz = mat2(cos(b), -sin(b), sin(b), cos(b)) * p.xz;
      vShade = 0.8 + 0.2 * sin(a);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(at + p, 1.0);
    }`,
  fragmentShader: /* glsl */`
    varying vec2 vUv; varying float vShade;
    void main() {
      float w = 0.5 * pow(sin(3.1416 * clamp(vUv.y * 0.94 + 0.03, 0.0, 1.0)), 0.7);
      if (abs(vUv.x - 0.5) > w) discard;
      gl_FragColor = vec4(mix(vec3(1.0, 0.42, 0.66), vec3(1.0, 0.82, 0.9), vUv.y) * vShade, 1.0);
    }`,
}));
drifting.frustumCulled = false;
scene.add(drifting);

// ---------- butterflies ----------
const wing = new THREE.InstancedBufferGeometry();
{
  const q = new THREE.PlaneGeometry(1, 1, 2, 1);
  wing.index = q.index; wing.setAttribute('position', q.attributes.position); wing.setAttribute('uv', q.attributes.uv);
  const n = 60, a = new Float32Array(n * 4), c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a.set([R(), R(), R(), R()], i * 4);
    lin(pick(['#ff8a1f', '#ffc21f', '#2f8fff', '#7a4dff', '#ffe14a', '#ffffff'])).toArray(c, i * 3);
  }
  wing.setAttribute('r', new THREE.InstancedBufferAttribute(a, 4));
  wing.setAttribute('tint', new THREE.InstancedBufferAttribute(c, 3));
  wing.instanceCount = n;
}
const butterflies = new THREE.Mesh(wing, new THREE.ShaderMaterial({
  uniforms: { ...U, map: { value: butterflySprite() } },
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: /* glsl */`
    attribute vec4 r; attribute vec3 tint; uniform float time;
    varying vec2 vUv; varying vec3 vTint;
    void main() {
      vUv = uv; vTint = tint;
      float a = r.x * 6.283 + time * (0.15 + r.y * 0.25) * (r.w > 0.5 ? 1.0 : -1.0);
      float rad = 3.0 + r.y * 9.0;
      vec3 centre = vec3(cos(a) * rad, 0.9 + r.z * 2.8 + sin(time * 2.0 + r.w * 9.0) * 0.4, sin(a) * rad);
      float flap = abs(sin(time * (7.0 + r.w * 5.0) + r.x * 20.0));
      vec3 p = vec3(position.x * mix(0.25, 1.0, flap), position.y, abs(position.x) * (1.0 - flap) * 0.7);
      float turn = sin(a) * 0.7;
      p.xz = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p.xz;
      float tilt = -0.35 - r.y * 0.8;
      p.yz = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * p.yz;
      float s = 0.25 + r.z * r.z * 0.65;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(centre + p * s, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D map; varying vec2 vUv; varying vec3 vTint;
    void main() {
      vec4 t = texture2D(map, vUv);
      if (t.a < 0.05) discard;
      gl_FragColor = vec4(min(mix(vTint, vec3(1.0), smoothstep(0.75, 1.0, t.r) * 0.3) * (0.35 + 0.7 * t.r), vec3(0.96)), t.a);
    }`,
}));
butterflies.frustumCulled = false;
scene.add(butterflies);

// ---------- story ----------
const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, t) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };

// One rig drives both the opening and the exploring, so control passes over without a cut.
// x, y, z: the point we look at. d: log of the distance. p: lean from straight above. a: heading.
const CENTRE = { x: 0, y: 0.2, z: 1.45 };
const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
const homeDistance = () => Math.max(24, 18.8 / camera.aspect) / (2 * half);
const home = () => ({ ...CENTRE, d: Math.log(homeDistance()), p: 0, a: 0 });
function pose(cam, r) {
  const D = Math.exp(r.d), sp = Math.sin(r.p), cp = Math.cos(r.p), sa = Math.sin(r.a), ca = Math.cos(r.a);
  cam.position.set(r.x + D * sp * sa, r.y + D * cp, r.z + D * sp * ca);
  cam.up.set(-cp * sa, sp, -cp * ca);
  cam.lookAt(r.x, r.y, r.z);
}
const gentle = matchMedia('(prefers-reduced-motion: reduce)');
const L = Math.log;
const keys = () => gentle.matches
  ? [[0, { ...home(), d: home().d - 0.35 }], [6, home()]]
  : [
    [0, { x: -0.72, y: 1.56, z: 10.78, d: L(0.5), p: 0.5, a: 0.5 }],
    [2.2, { x: -0.8, y: 1.53, z: 10.7, d: L(0.78), p: 0.62, a: 0.4 }],
    [4.6, { x: -1.05, y: 1.4, z: 10.4, d: L(2.7), p: 0.92, a: 0.16 }],
    [8.6, { x: -1.9, y: 1.25, z: 7.0, d: L(6.6), p: 1.36, a: -0.34 }],
    [12.2, { x: -0.3, y: 0.3, z: 4.2, d: L(11), p: 1.0, a: -0.2 }],
    [17, { x: 0, y: 0.2, z: 1.7, d: home().d - 0.3, p: 0.3, a: -0.02 }],
    [END - 1, home()],
  ];
const PACE = 18.5 / (HYPE - BRIGHT);
const openingLength = () => (gentle.matches ? HYPE : BRIGHT + (END - 1) / PACE);
const filmAt = (t) => openingAt(gentle.matches ? t - (HYPE - 6) : (t - BRIGHT) * PACE);
function openingAt(t) {
  const k = keys();
  let i = 0;
  while (i < k.length - 2 && t > k[i + 1][0]) i++;
  const [t1, p1] = k[i], [t2, p2] = k[i + 1], before = k[i - 1], after = k[i + 2];
  const dt = t2 - t1, u = clamp((t - t1) / dt), u2 = u * u, u3 = u2 * u, out = {};
  // Hermite spline with time-aware tangents; it starts and ends at rest.
  for (const c of ['x', 'y', 'z', 'd', 'p', 'a']) {
    const m1 = before ? ((p2[c] - before[1][c]) / (t2 - before[0])) * dt : 0;
    const m2 = after ? ((after[1][c] - p1[c]) / (after[0] - t1)) * dt : 0;
    out[c] = (2 * u3 - 3 * u2 + 1) * p1[c] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2[c] + (u3 - u2) * m2;
  }
  return out;
}

let W = 0, H = 0, quality = 1;
function resize() {
  W = exporting ? 1080 : stage.clientWidth; H = exporting ? 1920 : stage.clientHeight;
  const dpr = exporting ? 1 : Math.min(devicePixelRatio, 2) * quality;
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
  composer.setPixelRatio(dpr); composer.setSize(W, H);
  camera.aspect = W / H; camera.updateProjectionMatrix();
  overlay.width = W * dpr; overlay.height = H * dpr;
  ink.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function words(text, y, size, alpha, glow = true) {
  if (alpha <= 0) return;
  ink.save();
  ink.globalAlpha = alpha;
  ink.font = `italic 500 ${size}px Georgia, serif`;
  ink.textAlign = 'center';
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (lines.at(-1) && ink.measureText(longer).width > Math.min(W * 0.84, size * 19)) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  ink.fillStyle = glow ? '#ffffff' : '#ffe3ef';
  lines.forEach((line, i) => {
    const at = y + (i - (lines.length - 1) / 2) * size * 1.45;
    if (glow) { ink.shadowColor = '#7d0f46'; ink.shadowBlur = size * 0.7; ink.fillText(line, W / 2, at); ink.shadowColor = '#a3185c'; ink.shadowBlur = size * 0.25; }
    ink.fillText(line, W / 2, at);
  });
  ink.restore();
}

const fade = (from, to, t, soft = 0.7) => smooth(from, from + soft, t) * (1 - smooth(to - soft, to, t));
function story(t) {
  const size = Math.min(W * 0.062, H * 0.05);
  const burst = gentle.matches ? 2 : 0.3, clear = BRIGHT + burst;
  if (t < clear + 1.3) {
    // Dark, then a sudden wash of light that melts into the garden.
    const lit = smooth(BRIGHT, clear, t), mix = (a, b) => Math.round(a + (b - a) * lit);
    ink.globalAlpha = 1 - smooth(clear, clear + 1.3, t);
    ink.fillStyle = `rgb(${mix(18, 255)},${mix(4, 240)},${mix(12, 246)})`;
    ink.fillRect(0, 0, W, H);
    ink.globalAlpha = 1;
  }
  for (const [from, to, text] of SCREENS) words(text, H / 2, size, fade(from, to, t), false);
  const small = Math.min(W * 0.044, H * 0.04), count = fade(HYPE - 2.6, HYPE + 8, t, 1);
  if (count > 0) {
    // A soft dusk along the bottom keeps the words clear of the petals.
    const dusk = ink.createLinearGradient(0, H * 0.78, 0, H);
    dusk.addColorStop(0, 'rgba(70,6,38,0)'); dusk.addColorStop(0.45, 'rgba(70,6,38,.62)'); dusk.addColorStop(1, 'rgba(70,6,38,.8)');
    ink.globalAlpha = count; ink.fillStyle = dusk; ink.fillRect(0, H * 0.78, W, H * 0.22); ink.globalAlpha = 1;
  }
  words(`Here are ${plants.length.toLocaleString('en-US')} lilies`, H * 0.9, small, count);
  words(GARDEN.closing, H * 0.9 + small * 1.6, small, fade(HYPE - 0.2, HYPE + 8, t, 1));
}

function draw(rig, clock, t) {
  const D = Math.exp(rig.d);
  pose(camera, rig);
  camera.near = Math.min(0.5, D * 0.05);
  camera.updateProjectionMatrix();
  U.time.value = clock;
  // Broad waves from above; calm up close, so a petal stays in view while it is being read.
  U.breeze.value = (Math.min(1, Math.max(0.04, D / 7)) + 1.1 * smooth(9, 24, D)) * (gentle.matches ? 0.35 : 1);
  U.snug.value = 0.62 + 0.38 * smooth(0.9, 4.5, D);
  U.closeUp.value = 1 - smooth(0.9, 2.6, D);
  showFull(rig.x, rig.z, D);
  stems.visible = D < 17;
  U.afar.value = smooth(2.5, 8, D);
  U.haze.value = Math.min(0.0085, 0.085 / D);
  composer.render();
  ink.clearRect(0, 0, W, H);
  story(t);
}

resize();
const loading = document.getElementById('loading');

if (exporting) {
  loading.hidden = true;
  const put = (name, body) => fetch(`/__save?name=${name}`, { method: 'POST', body });
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const g = out.getContext('2d'), fps = 30, total = (HYPE + 9) * fps;
  for (let i = 0; i < total; i++) {
    draw(filmAt(i / fps), i / fps, i / fps);
    g.drawImage(renderer.domElement, 0, 0); g.drawImage(overlay, 0, 0);
    await put(`f${String(i).padStart(4, '0')}.jpg`, await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.93)));
    document.title = `export ${i + 1}/${total}`;
  }
  document.title = 'export done';
} else if (params.has('t')) {
  loading.hidden = true;
  const t = Number(params.get('t'));
  draw(filmAt(t), t, t);
  document.title = `still ${face.count}`;
} else {
  explore();
}

function explore() {
  const canvas = renderer.domElement, hint = document.getElementById('hint');
  const probe = camera.clone(), ray = new THREE.Raycaster(), hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let opening = true, T = 0, clock = 0, rate = 7;
  let started = false, invited = false;
  let rig = filmAt(0), goal = { ...rig };

  const cells = new Map(), cell = (x, z) => `${Math.floor(x)},${Math.floor(z)}`;
  for (const f of plants) { const k = cell(f.x, f.z); cells.has(k) ? cells.get(k).push(f) : cells.set(k, [f]); }
  const around = (x, z) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => cells.get(cell(x + i, z + j)) ?? []));
  // Height of the petal (or soil) under a point, how close the camera may come, and the nearest flower.
  function surface(x, z) {
    let y = 0.1, size = 0.16, flower = null, best = Infinity;
    for (const f of around(x, z)) {
      const wide = f.mosaic > 0.5 ? f.s * U.snug.value : f.s, dx = x - f.x, dz = z - f.z, away = Math.hypot(dx, dz);
      if (away / wide < best) { best = away / wide; flower = { x: f.x, z: f.z, wide, away }; }
      if (away > wide) continue;
      const t = away / wide, top = f.h + wide * (0.62 * Math.sin(t * 2.25) - 0.08 * t * t) - dx * f.tx - dz * f.tz;
      if (top > y) { y = top; size = wide; }
    }
    return { y, closest: L(0.025 + size * 0.4), flower };
  }
  // Straight down for the portrait, leaning in among the flowers as the camera descends.
  const lean = (d) => 0.78 * (1 - smooth(L(2.2), home().d - 0.5, d));
  // The film plays untouched; the camera is the visitor’s once it ends.
  const release = () => { rate = 7; invited = true; hint.dataset.show = 'false'; };
  const film = (on) => { opening = on; stage.toggleAttribute('data-film', on); };
  film(true);

  function zoom(factor, px, py) {
    if (opening) return;
    release();
    const before = goal.d, top = home().d;
    goal.d = Math.min(top + L(3.4), before + L(factor));
    if (factor < 1) {
      goal.d = Math.max(goal.d, surface(goal.x, goal.z).closest);
      const k = 1 - Math.exp(goal.d - before), D = Math.exp(before);
      // Head for whatever is under the cursor or fingers.
      pose(probe, goal.d === before ? goal : { ...goal, d: before });
      probe.aspect = camera.aspect; probe.updateProjectionMatrix(); probe.updateMatrixWorld();
      ray.setFromCamera(new THREE.Vector2((px / W) * 2 - 1, 1 - (py / H) * 2), probe);
      plane.constant = -goal.y;
      if (ray.ray.intersectPlane(plane, hit)) {
        const dx = hit.x - goal.x, dz = hit.z - goal.z, far = Math.min(1, (D * 1.1) / (Math.hypot(dx, dz) || 1));
        goal.x += dx * far * k; goal.z += dz * far * k;
      }
    } else {
      // Pulling back always finds the portrait again, centred and upright.
      const left = top - before, k = left > 0.001 ? Math.max(0, (top - goal.d) / left) : 1 / factor;
      goal.x = CENTRE.x + (goal.x - CENTRE.x) * k; goal.z = CENTRE.z + (goal.z - CENTRE.z) * k;
      goal.a = Math.atan2(Math.sin(goal.a), Math.cos(goal.a)) * k;
    }
  }
  function pan(dx, dy) {
    if (opening) return;
    release();
    const unit = (Math.exp(goal.d) * 2 * half) / H, sa = Math.sin(goal.a), ca = Math.cos(goal.a);
    const right = -dx * unit, back = (-dy * unit) / Math.max(0.5, Math.cos(goal.p));
    goal.x += right * ca + back * sa; goal.z += -right * sa + back * ca;
    const ox = goal.x - CENTRE.x, oz = goal.z - CENTRE.z, k = Math.min(1, reachOut * 0.75 / (Math.hypot(ox, oz) || 1));
    goal.x = CENTRE.x + ox * k; goal.z = CENTRE.z + oz * k;
  }
  function flyHome() { if (opening) return; release(); goal = { ...home(), a: Math.round(goal.a / (Math.PI * 2)) * Math.PI * 2 }; rate = 1.7; }

  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const px = e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? H : 1);
    zoom(Math.exp(Math.max(-160, Math.min(160, px)) * (e.ctrlKey ? 0.011 : 0.0022)), e.clientX, e.clientY);
  }, { passive: false });
  // Safari reports trackpad pinches as gesture events; touch screens use the pointers below.
  let scale = 1;
  stage.addEventListener('gesturestart', (e) => { e.preventDefault(); scale = 1; });
  stage.addEventListener('gesturechange', (e) => {
    e.preventDefault();
    if (coarse) return;
    zoom(scale / e.scale, e.clientX, e.clientY); scale = e.scale;
  });

  const touches = new Map();
  let spread = null;
  const measure = () => {
    const [a, b] = [...touches.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, turn: Math.atan2(b.y - a.y, b.x - a.x) };
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, turning: e.button === 2 || e.shiftKey, moved: false });
    spread = touches.size === 2 ? measure() : null;
    stage.dataset.dragging = 'true';
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = touches.get(e.pointerId);
    if (!was) return;
    const dx = e.clientX - was.x, dy = e.clientY - was.y;
    if (touches.size === 1 && !was.moved) { if (Math.hypot(dx, dy) < 8) return; was.moved = true; }
    was.x = e.clientX; was.y = e.clientY;
    if (touches.size === 1) {
      if (was.turning) { if (!opening) { release(); goal.a -= dx * 0.006; } } else pan(dx, dy);
    } else if (touches.size === 2 && spread && !opening) {
      const is = measure();
      pan(is.x - spread.x, is.y - spread.y);
      const turn = Math.atan2(Math.sin(is.turn - spread.turn), Math.cos(is.turn - spread.turn));
      goal.a += turn;
      zoom(spread.d / is.d, is.x, is.y);
      spread = is;
    }
  });
  const lift = (e) => {
    touches.delete(e.pointerId);
    spread = touches.size === 2 ? measure() : null;
    if (!touches.size) delete stage.dataset.dragging;
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const act = {
      '+': () => zoom(0.86, W / 2, H / 2), '=': () => zoom(0.86, W / 2, H / 2), '-': () => zoom(1.16, W / 2, H / 2),
      ArrowLeft: () => pan(60, 0), ArrowRight: () => pan(-60, 0), ArrowUp: () => pan(0, 60), ArrowDown: () => pan(0, -60),
      Escape: flyHome, r: () => { if (opening) return; film(true); T = 0; invited = false; hint.dataset.show = 'false'; music.restart(); },
    }[e.key];
    if (act) { e.preventDefault(); act(); }
  });

  // Music is optional: see song in config.js. Without one the garden is silent.
  const FADE = 6;
  const SONGS = GARDEN.song ? [GARDEN.song] : [];
  const wander = coarse ? 'Pinch to wander into the garden' : 'Scroll to wander into the garden';
  const music = { play: async () => {}, restart() {}, pause() {}, resume() {}, time: () => null, swell() {}, settle() {} };
  async function findSong() {
    for (const { name, ...cues } of SONGS) {
      const url = import.meta.env.BASE_URL + name;
      const found = await fetch(url, { method: 'HEAD' }).catch(() => null);
      if (!found?.ok || found.headers.get('content-type')?.includes('html')) continue;
      // The host can't serve part of a file, so a song can only start midway from a full copy.
      const whole = await fetch(url).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
      return { url: whole ? URL.createObjectURL(whole) : url, ...cues };
    }
    return null;
  }
  function useSong({ url, from, until = Infinity, back = 0 }) {
    const song = new Audio(url), asked = parseFloat(params.get('song'));
    const wanted = asked >= 0 ? asked : from;
    let start = wanted, heard = false, returned = false;
    const cue = () => { returned = false; start = song.duration <= wanted ? 0 : wanted; song.currentTime = start; };
    const again = () => { returned = true; song.volume = 0; song.currentTime = back; song.play().catch(() => {}); };
    song.addEventListener('loadedmetadata', cue, { once: true });
    song.addEventListener('timeupdate', () => { if (song.currentTime >= until) again(); });
    song.addEventListener('ended', again);
    song.preload = 'auto'; song.volume = 0.08;
    music.play = async () => { await song.play(); heard = true; };
    music.restart = cue;
    music.pause = () => song.pause();
    music.resume = () => { if (heard) song.play().catch(() => {}); };
    music.time = () => (song.seeking || song.readyState < 1 ? null : song.currentTime - start);
    // Barely there in the dark, growing through the film, full when it lifts.
    music.swell = (t) => { song.volume = 0.08 + 0.37 * smooth(0, BRIGHT, t) + 0.5 * smooth(BRIGHT, HYPE, t); };
    // Each return to the song rises from silence to full.
    music.settle = () => { if (returned) song.volume = 0.95 * smooth(back, back + FADE, song.currentTime); };
  }
  // The opening waits in the dark for the music. Most browsers want one tap first.
  let asking = false;
  async function begin() {
    if (started || asking) return;
    asking = true;
    try {
      await music.play();
      started = true; hint.dataset.show = 'false';
      for (const e of ['pointerup', 'click', 'keydown']) removeEventListener(e, begin);
    } catch { hint.textContent = coarse ? 'Tap to begin' : 'Click to begin'; hint.dataset.show = 'true'; }
    asking = false;
  }
  const songWait = setTimeout(() => { hint.textContent = 'Bringing the music…'; hint.dataset.show = 'true'; }, 2000);
  findSong().then((found) => {
    clearTimeout(songWait);
    if (found) useSong(found);
    for (const e of ['pointerup', 'click', 'keydown']) addEventListener(e, begin);
    setTimeout(begin, 1400);
  });
  document.addEventListener('visibilitychange', () => (document.hidden ? music.pause() : music.resume()));

  let wasHome = home().d;
  addEventListener('resize', () => {
    resize();
    if (Math.abs(goal.d - wasHome) < 0.02) goal.d = home().d;
    wasHome = home().d;
  });
  loading.dataset.done = 'true';
  setTimeout(() => { loading.hidden = true; }, 1400);

  let last = performance.now(), slow = 0, frames = 0;
  renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000, dt = Math.min(0.1, Math.max(0, raw));
    last = now; clock += dt;
    // If the device can't keep up, trade a little sharpness for smooth motion.
    if (raw < 0.12 && clock > 2) { slow += raw; frames++; }
    if (frames === 90) {
      if (slow / frames > 1 / 38 && quality > 0.6) { quality *= 0.84; resize(); }
      slow = frames = 0;
    }
    if (started) T += dt;
    if (opening) {
      // Stay with the song, easing out small differences.
      const heard = started ? music.time() : null;
      if (heard !== null) T += (heard - T) * (Math.abs(heard - T) > 0.3 ? 1 : 0.06);
      music.swell(T);
      rig = filmAt(T);
      if (T >= openingLength()) { film(false); goal = home(); }
    } else {
      music.settle();
      const near = Math.exp(goal.d), { flower } = near < 6 ? surface(goal.x, goal.z) : {};
      // At the very end of a zoom, drift off the gaps and edges and into the nearest lily.
      if (flower && !touches.size && near < flower.wide * 5) {
        const rim = flower.wide * 0.5, pull = (1 - Math.exp(-dt * 4)) * (1 - smooth(flower.wide * 2, flower.wide * 5, near));
        if (flower.away > rim) {
          goal.x += (flower.x + (goal.x - flower.x) * rim / flower.away - goal.x) * pull;
          goal.z += (flower.z + (goal.z - flower.z) * rim / flower.away - goal.z) * pull;
        }
      }
      const ground = surface(goal.x, goal.z);
      goal.d = Math.max(goal.d, ground.closest);
      goal.y = THREE.MathUtils.lerp(ground.y, CENTRE.y, smooth(2, 9, Math.exp(goal.d)));
      goal.p = lean(goal.d);
      const k = 1 - Math.exp(-dt * (touches.size ? Math.max(rate, 16) : rate));
      for (const c in rig) rig[c] += (goal[c] - rig[c]) * k;
    }
    if (!opening && !invited && T > HYPE + 8.5) { invited = true; hint.textContent = wander; hint.dataset.show = 'true'; }
    draw(rig, clock, T);
  });
  if (import.meta.env.DEV) window.garden = { get rig() { return rig; }, get goal() { return goal; }, get opening() { return opening; }, get started() { return started; }, get T() { return T; }, get music() { return music; }, get quality() { return quality; }, count: plants.length, skip() { T = openingLength() - 0.01; } };
}
