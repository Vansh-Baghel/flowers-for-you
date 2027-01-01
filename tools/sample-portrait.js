// Writes public/portrait.json: a heart, so the project runs without anyone's photo.
import { writeFileSync } from 'node:fs';
import { rng } from '../src/random.js';

const rand = rng(21), width = 14, height = 13.6, scale = 5.6, step = 0.14;
const inside = (x, y) => { const a = x / scale, b = y / scale + 0.1; return (a * a + b * b - 1) ** 3 - a * a * b ** 3 < 0; };
const colour = (x, y) => {
  const light = Math.min(1, Math.max(0, 0.5 + y * 0.055 - x * 0.045));
  return [[176, 255], [18, 150], [78, 190]].map(([dark, pale]) => Math.round(dark + (pale - dark) * light));
};
const pos = [], col = [], size = [];
for (let row = 0, y = -height / 2; y < height / 2; y += step * 0.87, row++) {
  for (let x = -width / 2 + (row % 2) * step / 2; x < width / 2; x += step) {
    const px = x + (rand() - 0.5) * step * 0.35, py = y + (rand() - 0.5) * step * 0.35;
    if (!inside(px, py)) continue;
    pos.push(Math.round(px * 1000), Math.round(py * 1000)); col.push(...colour(px, py)); size.push(0);
  }
}
const soil = { width: 44, height: Math.round(44 * height / width), data: [] };
for (let j = 0; j < soil.height; j++) for (let i = 0; i < soil.width; i++) {
  const x = ((i + 0.5) / soil.width - 0.5) * width, y = (0.5 - (j + 0.5) / soil.height) * height;
  soil.data.push(...colour(x, y), inside(x, y) ? 255 : 0);
}
writeFileSync(new URL('../public/portrait.json', import.meta.url), JSON.stringify({ height, sizes: [step * 1.75], pos, col, size, soil }));
console.log(`${size.length} lilies`);
