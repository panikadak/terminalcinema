const BASE_PALETTE = [
  [0, 0, 0],
  [255, 255, 255],
  [136, 57, 50],
  [103, 182, 189],
  [139, 63, 150],
  [85, 160, 73],
  [64, 49, 141],
  [191, 206, 114],
  [139, 84, 41],
  [87, 66, 0],
  [184, 105, 98],
  [80, 80, 80],
  [120, 120, 120],
  [148, 224, 137],
  [120, 105, 196],
  [159, 159, 159]
];

const quantizeCache = new Map();

function squaredDistance(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return (dr * dr) + (dg * dg) + (db * db);
}

export function getPaletteColor(index) {
  return BASE_PALETTE[index];
}

export function getPaletteDistance(indexA, indexB) {
  return squaredDistance(BASE_PALETTE[indexA], BASE_PALETTE[indexB]);
}

export function quantizeToPalette(r, g, b) {
  const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  const cached = quantizeCache.get(key);

  if (cached !== undefined) {
    return cached;
  }

  const color = [r, g, b];
  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (let index = 0; index < BASE_PALETTE.length; index += 1) {
    const distance = squaredDistance(color, BASE_PALETTE[index]);

    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  }

  quantizeCache.set(key, bestIndex);
  return bestIndex;
}
