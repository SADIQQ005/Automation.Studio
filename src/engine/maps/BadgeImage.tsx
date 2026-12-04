import React, { useLayoutEffect, useRef, useState } from 'react';
import { continueRender, delayRender, getRemotionEnvironment } from 'remotion';

/**
 * A picture inside a map badge (a portrait, a logo, an uploaded flag or icon).
 *
 * Badge pictures arrive as full-size uploads, often several thousand pixels wide, and are shown at about a
 * hundred. In a render, a picture that has only just been put on the page can still be loading when the
 * frame is captured, so the hexagon came out empty for a frame (seen as the portraits blinking, and those
 * frames could not be fixed by drawing them again). So each picture is first shrunk once to the size a
 * badge needs, and a render waits until that picture has loaded on the page before the frame is taken.
 */

/** Longest side, in pixels, a badge picture is kept at: sharp at the largest badge size on a 4K frame. */
const BADGE_IMAGE_SIDE = 640;

/** How a portrait is toned toward its side's colour (see the tint in Badges). */
export interface BadgeTint {
  /** The side's colour, as #RRGGBB. */
  color: string;
  /** 0–1: how far the photo is drained of colour and washed with the side's colour. */
  amount: number;
}

const shrunk = new Map<string, string>();
const shrinking = new Map<string, Promise<string>>();
const keyFor = (url: string, tint?: BadgeTint | null) => (tint && tint.amount > 0 ? `${tint.color}|${tint.amount}|${url}` : url);

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/**
 * The same tone the badge used to get from an SVG filter and a blended layer, baked into the pixels: the photo
 * is drained of colour (the SVG "saturate" matrix, worked in linear light as the filter was), then washed with
 * the side's colour by multiplying at the tint's strength.
 */
function bakeTint(context: CanvasRenderingContext2D, width: number, height: number, tint: BadgeTint) {
  const pixels = context.getImageData(0, 0, width, height);
  const data = pixels.data;
  const s = 1 - tint.amount * 0.8;
  const m = [
    0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s,
  ];
  const hex = tint.color.replace('#', '');
  const side = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const wash = Math.min(0.7, tint.amount);
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) lut[i] = toLinear(i / 255);
  for (let i = 0; i < data.length; i += 4) {
    const r = lut[data[i]];
    const g = lut[data[i + 1]];
    const b = lut[data[i + 2]];
    const out = [
      toSrgb(Math.min(1, Math.max(0, m[0] * r + m[1] * g + m[2] * b))),
      toSrgb(Math.min(1, Math.max(0, m[3] * r + m[4] * g + m[5] * b))),
      toSrgb(Math.min(1, Math.max(0, m[6] * r + m[7] * g + m[8] * b))),
    ];
    for (let c = 0; c < 3; c += 1) data[i + c] = Math.round(255 * (out[c] * (1 - wash) + out[c] * side[c] * wash));
  }
  context.putImageData(pixels, 0, 0);
}

function shrinkPicture(url: string, tint?: BadgeTint | null): Promise<string> {
  const key = keyFor(url, tint);
  const done = shrunk.get(key);
  if (done) return Promise.resolve(done);
  const pending = shrinking.get(key);
  if (pending) return pending;
  const work = new Promise<string>((resolve) => {
    const picture = new Image();
    picture.onload = async () => {
      try {
        await picture.decode().catch(() => undefined);
        const longest = Math.max(picture.naturalWidth, picture.naturalHeight);
        const toned = !!tint && tint.amount > 0;
        if (!longest || url.startsWith('data:image/svg') || (!toned && longest <= BADGE_IMAGE_SIDE)) {
          resolve(url);
          return;
        }
        const scale = Math.min(1, BADGE_IMAGE_SIDE / longest);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
        const context = canvas.getContext('2d', { willReadFrequently: toned });
        if (!context) {
          resolve(url);
          return;
        }
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.drawImage(picture, 0, 0, canvas.width, canvas.height);
        if (toned) bakeTint(context, canvas.width, canvas.height, tint!);
        // Photos stay JPEG; anything that may be see-through (logos, icons, PNG flags) stays PNG.
        const photo = toned || url.startsWith('data:image/jpeg') || url.startsWith('data:image/jpg') || url.startsWith('data:image/webp');
        resolve(canvas.toDataURL(photo ? 'image/jpeg' : 'image/png', 0.92));
      } catch {
        resolve(url);
      }
    };
    picture.onerror = () => resolve(url);
    picture.src = url;
  }).then((small) => {
    shrunk.set(key, small);
    shrinking.delete(key);
    return small;
  });
  shrinking.set(key, work);
  return work;
}

type ImageProps = Omit<React.SVGProps<SVGImageElement>, 'href'> & { href: string; tint?: BadgeTint | null };

export const BadgeImage: React.FC<ImageProps> = ({ href, tint, ...rest }) => {
  const rendering = getRemotionEnvironment().isRendering;
  const key = keyFor(href, tint);
  const [small, setSmall] = useState<{ from: string; url: string } | null>(() => {
    const done = shrunk.get(key);
    return done ? { from: key, url: done } : null;
  });

  // Shrink the picture once; a render holds the frame until it is ready.
  useLayoutEffect(() => {
    const done = shrunk.get(key);
    if (done) {
      setSmall((current) => (current?.from === key && current.url === done ? current : { from: key, url: done }));
      return;
    }
    let live = true;
    const handle = rendering ? delayRender('Preparing a badge picture', { timeoutInMilliseconds: 60000 }) : null;
    shrinkPicture(href, tint).then((url) => {
      if (live) setSmall({ from: key, url });
      if (handle !== null) continueRender(handle);
    });
    return () => {
      live = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, rendering]);

  const ready = small?.from === key ? small.url : shrunk.get(key) ?? null;
  // The preview shows the full picture (with the tone drawn live) for the moment the small one takes to make.
  const shown = ready ?? (rendering ? null : href);
  const live = !ready && !!tint && tint.amount > 0;

  // In a render, hold the frame until this picture has loaded on the page, every time one is put there.
  const waiting = useRef<number | null>(null);
  const release = () => {
    if (waiting.current !== null) {
      continueRender(waiting.current);
      waiting.current = null;
    }
  };
  useLayoutEffect(() => {
    if (!rendering || !shown) return;
    waiting.current = delayRender('Loading a badge picture', { timeoutInMilliseconds: 60000 });
    // Never hold a render for long if the browser does not report the load.
    const fallback = window.setTimeout(release, 8000);
    return () => {
      window.clearTimeout(fallback);
      release();
    };
  }, [shown, rendering]);

  if (!shown) return null;
  return <image {...rest} href={shown} filter={live ? rest.filter : undefined} onLoad={release} onError={release} />;
};
