import type { GeoProjection } from 'd3';

/**
 * Reprojects an equirectangular (plate carrée) world image into the map's
 * projection: output pixel (x, y) shows the world-view point
 * (originX + x / scale, originY + y / scale). The inverse projection is
 * evaluated on a coarse grid and interpolated, falling back to an exact
 * inverse wherever the grid straddles the antimeridian. Pixels outside the
 * world outline are left transparent.
 */
export function reprojectEquirectangular(
  source: ImageData,
  projection: GeoProjection,
  width: number,
  height: number,
  scale: number,
  originX = 0,
  originY = 0,
): ImageData {
  const out = new ImageData(width, height);
  const invert = projection.invert;
  if (!invert) return out;
  const step = 4;
  const gridW = Math.ceil(width / step) + 1;
  const gridH = Math.ceil(height / step) + 1;
  const lons = new Float64Array(gridW * gridH);
  const lats = new Float64Array(gridW * gridH);
  for (let gy = 0; gy < gridH; gy += 1) {
    for (let gx = 0; gx < gridW; gx += 1) {
      const ll = invert([originX + (gx * step) / scale, originY + (gy * step) / scale]);
      const index = gy * gridW + gx;
      lons[index] = ll ? ll[0] : Number.NaN;
      lats[index] = ll ? ll[1] : Number.NaN;
    }
  }
  const sw = source.width;
  const sh = source.height;
  const src = source.data;
  const dst = out.data;
  for (let y = 0; y < height; y += 1) {
    const gy = Math.floor(y / step);
    const fy = (y - gy * step) / step;
    for (let x = 0; x < width; x += 1) {
      const gx = Math.floor(x / step);
      const fx = (x - gx * step) / step;
      const i00 = gy * gridW + gx;
      const i10 = i00 + 1;
      const i01 = i00 + gridW;
      const i11 = i01 + 1;
      let lon: number;
      let lat: number;
      const a = lons[i00];
      const b = lons[i10];
      const c = lons[i01];
      const d = lons[i11];
      const seam =
        !Number.isFinite(a + b + c + d) ||
        Math.max(a, b, c, d) - Math.min(a, b, c, d) > 90;
      if (seam) {
        const ll = invert([originX + x / scale, originY + y / scale]);
        if (!ll) continue;
        lon = ll[0];
        lat = ll[1];
      } else {
        lon = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
        lat =
          (lats[i00] * (1 - fx) + lats[i10] * fx) * (1 - fy) +
          (lats[i01] * (1 - fx) + lats[i11] * fx) * fy;
      }
      if (!Number.isFinite(lon) || !Number.isFinite(lat) || lat < -90 || lat > 90) continue;
      if (lon < -180) lon += 360;
      if (lon > 180) lon -= 360;
      const u = ((lon + 180) / 360) * sw - 0.5;
      const v = ((90 - lat) / 180) * sh - 0.5;
      let u0 = Math.floor(u);
      const v0 = Math.max(0, Math.min(sh - 1, Math.floor(v)));
      const v1 = Math.min(sh - 1, v0 + 1);
      const tu = u - u0;
      const tv = Math.max(0, Math.min(1, v - Math.floor(v)));
      u0 = ((u0 % sw) + sw) % sw;
      const u1 = (u0 + 1) % sw;
      const p00 = (v0 * sw + u0) * 4;
      const p10 = (v0 * sw + u1) * 4;
      const p01 = (v1 * sw + u0) * 4;
      const p11 = (v1 * sw + u1) * 4;
      const o = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        dst[o + channel] =
          (src[p00 + channel] * (1 - tu) + src[p10 + channel] * tu) * (1 - tv) +
          (src[p01 + channel] * (1 - tu) + src[p11 + channel] * tu) * tv;
      }
      dst[o + 3] = 255;
    }
  }
  return out;
}
