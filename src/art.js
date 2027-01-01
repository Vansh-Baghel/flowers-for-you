import * as THREE from 'three';

// A lily: six recurved tepals (three wide, three narrow) plus stamens.
export function lilyGeometry(segments = 8, across = 4, stamens = true) {
  const pos = [], uv = [], part = [], axis = [], idx = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2, wide = k % 2 ? 0.24 : 0.34;
    const base = pos.length / 3;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const r = 0.05 + t * 0.98 - 0.1 * t * t * t;
      const y = 0.62 * Math.sin(t * 2.25) - 0.08 * t * t + (k % 2 ? 0 : 0.03);
      const w = wide * Math.pow(Math.sin(Math.PI * Math.min(t * 0.97 + 0.03, 1)), 0.8);
      for (let j = 0; j <= across; j++) {
        const s = (j / across) * 2 - 1;
        const fold = (Math.abs(s) - 0.35) * w * 0.55 + Math.sin(t * 14 + s * 3) * 0.012 * Math.abs(s);
        pos.push(Math.cos(a) * r - Math.sin(a) * s * w, y + fold, Math.sin(a) * r + Math.cos(a) * s * w);
        uv.push(s, t);
        part.push(0); axis.push(Math.cos(a), Math.sin(a));
      }
    }
    for (let i = 0; i < segments; i++) for (let j = 0; j < across; j++) {
      const p = base + i * (across + 1) + j, q = p + across + 1;
      idx.push(p, q, p + 1, p + 1, q, q + 1);
    }
  }
  const add = (g, kind) => {
    const base = pos.length / 3, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(0, 1); part.push(kind); axis.push(0, 0); }
    for (const i of g.index.array) idx.push(base + i);
  };
  if (stamens) add(new THREE.SphereGeometry(0.085, 7, 5).translate(0, 0.0, 0), 1);
  for (let k = 0; stamens && k < 5; k++) {
    const a = k * 1.256 + 0.3;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0.05, 0),
      new THREE.Vector3(Math.cos(a) * 0.1, 0.7, Math.sin(a) * 0.1),
      new THREE.Vector3(Math.cos(a) * 0.38, 0.9, Math.sin(a) * 0.38));
    add(new THREE.TubeGeometry(curve, 6, 0.012, 4), 1);
    const tip = new THREE.SphereGeometry(0.045, 5, 4);
    tip.scale(1.7, 0.7, 0.7); tip.rotateY(-a + 1.57);
    tip.translate(Math.cos(a) * 0.38, 0.91, Math.sin(a) * 0.38);
    add(tip, 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute('axis', new THREE.Float32BufferAttribute(axis, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const texture = (size, draw) => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.translate(size / 2, size / 2);
  draw(g, size / 2);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
};

export const butterflySprite = () => texture(128, (g, R) => {
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1);
    const grad = g.createRadialGradient(0, 0, 4, 0, 0, R);
    grad.addColorStop(0, '#fff'); grad.addColorStop(0.35, '#aaa'); grad.addColorStop(0.8, '#ddd'); grad.addColorStop(1, '#fff');
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(2, -4);
    g.bezierCurveTo(R * 0.3, -R, R * 1.1, -R * 0.9, R * 0.85, -R * 0.25);
    g.bezierCurveTo(R * 0.75, 0, R * 0.3, 0, 2, 2);
    g.bezierCurveTo(R * 0.8, 0, R * 0.85, R * 0.75, R * 0.4, R * 0.7);
    g.bezierCurveTo(R * 0.2, R * 0.6, 4, R * 0.25, 2, 8);
    g.fill();
    g.restore();
  }
  g.fillStyle = '#fff'; g.fillRect(-2, -R * 0.35, 4, R * 0.75);
});

// The ink is the petal: about a thousand tiny copies of the words on each one.
// Letters are drawn wide because a petal is narrower than it is long.
export const wordPetals = (text) => {
  const map = texture(2048, (g, R) => {
    g.translate(-R, -R);
    g.scale(1.55, 1);
    g.fillStyle = '#fff';
    g.font = 'bold 31px Georgia';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const wide = g.measureText(text).width + 18, tall = 2048 / 64;
    for (let row = 0; row < 64; row++) {
      for (let x = (row % 2) * wide * 0.5; x < 2048 / 1.55 + wide; x += wide) g.fillText(text, x, (row + 0.5) * tall);
    }
  });
  map.anisotropy = 8;
  return map;
};
