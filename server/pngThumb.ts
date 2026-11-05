import zlib from 'node:zlib';

/**
 * A small grey thumbnail of a PNG, decoded with Node's own zlib. Used to
 * compare rendered frames with their neighbours; no image library needed.
 * Handles the 8-bit, non-interlaced PNGs Chrome writes (grey, RGB, RGBA).
 */
export function pngThumbnail(png: Buffer, thumbWidth = 64, thumbHeight = 36): Uint8Array {
  if (png.readUInt32BE(0) !== 0x89504e47) throw new Error('Not a PNG file.');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const data: Buffer[] = [];
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString('latin1', offset + 4, offset + 8);
    const body = png.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      bitDepth = body[8];
      colorType = body[9];
      interlace = body[12];
    } else if (type === 'IDAT') {
      data.push(body);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  const channels = colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 6 ? 4 : 0;
  if (bitDepth !== 8 || channels === 0 || interlace !== 0 || width === 0 || height === 0) {
    throw new Error(`Unsupported PNG (depth ${bitDepth}, colour type ${colorType}, interlace ${interlace}).`);
  }
  const raw = zlib.inflateSync(Buffer.concat(data));
  const stride = width * channels;
  let previous = new Uint8Array(stride);
  let current = new Uint8Array(stride);
  const sums = new Float64Array(thumbWidth * thumbHeight);
  const counts = new Float64Array(thumbWidth * thumbHeight);
  const columnCell = new Int32Array(width);
  for (let x = 0; x < width; x += 1) columnCell[x] = Math.min(thumbWidth - 1, Math.floor((x * thumbWidth) / width));
  let position = 0;
  const rgb = channels >= 3;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[position];
    position += 1;
    // One loop per filter type keeps the per-byte work small.
    const row = raw.subarray(position, position + stride);
    if (filter === 0) {
      current.set(row);
    } else if (filter === 1) {
      for (let i = 0; i < channels; i += 1) current[i] = row[i];
      for (let i = channels; i < stride; i += 1) current[i] = (row[i] + current[i - channels]) & 255;
    } else if (filter === 2) {
      for (let i = 0; i < stride; i += 1) current[i] = (row[i] + previous[i]) & 255;
    } else if (filter === 3) {
      for (let i = 0; i < channels; i += 1) current[i] = (row[i] + (previous[i] >> 1)) & 255;
      for (let i = channels; i < stride; i += 1) current[i] = (row[i] + ((current[i - channels] + previous[i]) >> 1)) & 255;
    } else {
      for (let i = 0; i < channels; i += 1) current[i] = (row[i] + previous[i]) & 255;
      for (let i = channels; i < stride; i += 1) {
        const left = current[i - channels];
        const up = previous[i];
        const upLeft = previous[i - channels];
        const p = left + up - upLeft;
        const pa = p > left ? p - left : left - p;
        const pb = p > up ? p - up : up - p;
        const pc = p > upLeft ? p - upLeft : upLeft - p;
        current[i] = (row[i] + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft)) & 255;
      }
    }
    position += stride;
    // Average every source pixel into its thumbnail pixel. Striding through
    // the image aliases thin glyph strokes and narrow bar segments, which can
    // make a one-frame blink disappear from the repair check.
    const rowCell = Math.min(thumbHeight - 1, Math.floor((y * thumbHeight) / height)) * thumbWidth;
    for (let x = 0; x < width; x += 1) {
      const i = x * channels;
      const grey = rgb ? current[i] * 0.2126 + current[i + 1] * 0.7152 + current[i + 2] * 0.0722 : current[i];
      const cell = rowCell + columnCell[x];
      sums[cell] += grey;
      counts[cell] += 1;
    }
    const swap = previous;
    previous = current;
    current = swap;
  }
  const thumb = new Uint8Array(thumbWidth * thumbHeight);
  for (let i = 0; i < thumb.length; i += 1) thumb[i] = counts[i] > 0 ? Math.round(sums[i] / counts[i]) : 0;
  return thumb;
}
