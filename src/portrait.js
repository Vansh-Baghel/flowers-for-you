// The portrait as planting data: where each flower stands, its colour and its size.
export async function loadFace(url) {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`portrait ${reply.status}`);
  const p = await reply.json();
  const soil = document.createElement('canvas');
  soil.width = p.soil.width; soil.height = p.soil.height;
  soil.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.soil.data), soil.width, soil.height), 0, 0);
  return { pos: p.pos.map((v) => v / 1000), col: p.col.map((v) => v / 255), size: p.size.map((i) => p.sizes[i]), height: p.height, count: p.size.length, soil };
}
