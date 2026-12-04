import React, { useLayoutEffect, useRef, useState } from 'react';
import { continueRender, delayRender, getInputProps, getRemotionEnvironment } from 'remotion';
import type { GeoProjection } from 'd3';

/**
 * Terrain on the land: Natural Earth's shaded relief, cut into map tiles by scripts/terrain_tiles.py and
 * served from the project's terrain/ folder. Each tile is a grey picture (middle grey is flat ground and the
 * sea); here it is turned once into light and shadow that is see-through where the ground is flat, so it
 * lies over the map's own colours (the charcoal land, a green country) without changing them.
 */

interface TerrainIndex {
  maxZoom: number;
  tiles: Record<string, Set<number>>;
}

/**
 * Where the tiles are: on the app's own server, which a render names in its input props (the render's page
 * is served from elsewhere); the preview runs on that server already.
 */
const terrainBase = () => {
  if (!getRemotionEnvironment().isRendering) return '/terrain/';
  try {
    const props = getInputProps() as { mediaOrigin?: string };
    if (props?.mediaOrigin) return `${props.mediaOrigin.replace(/\/+$/, '')}/terrain/`;
  } catch {
    // No input props: the page's own server.
  }
  return '/terrain/';
};

let indexJob: Promise<TerrainIndex | null> | null = null;
let indexDone: TerrainIndex | null | undefined;
function loadIndex(): Promise<TerrainIndex | null> {
  indexJob ??= fetch(`${terrainBase()}index.json`)
    .then((response) => (response.ok ? response.json() : null))
    .then((data: { maxZoom: number; tiles: Record<string, number[]> } | null) => {
      if (!data) return null;
      const tiles: Record<string, Set<number>> = {};
      for (const [zoom, list] of Object.entries(data.tiles)) tiles[zoom] = new Set(list);
      return { maxZoom: data.maxZoom, tiles };
    })
    .catch(() => null)
    .then((index) => {
      indexDone = index;
      return index;
    });
  return indexJob;
}

/** The tile pictures once turned into light and shadow, by address. */
const baked = new Map<string, string>();
const baking = new Map<string, Promise<string | null>>();
function bakeTile(url: string): Promise<string | null> {
  const done = baked.get(url);
  if (done) return Promise.resolve(done);
  const pending = baking.get(url);
  if (pending) return pending;
  const work = new Promise<string | null>((resolve) => {
    const picture = new Image();
    picture.crossOrigin = 'anonymous';
    picture.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = picture.naturalWidth;
        canvas.height = picture.naturalHeight;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return resolve(null);
        context.drawImage(picture, 0, 0);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        const data = pixels.data;
        for (let i = 0; i < data.length; i += 4) {
          const step = data[i] - 128;
          // Light where a slope faces the light, shadow where it faces away; nothing where it is flat.
          const tone = step > 0 ? 255 : 0;
          data[i] = tone;
          data[i + 1] = tone;
          data[i + 2] = tone;
          data[i + 3] = Math.min(255, Math.abs(step) * 2);
        }
        context.putImageData(pixels, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    picture.onerror = () => resolve(null);
    picture.src = url;
  }).then((result) => {
    if (result) baked.set(url, result);
    baking.delete(url);
    return result;
  });
  baking.set(url, work);
  return work;
}

const TerrainTile: React.FC<{ url: string; x: number; y: number; width: number; height: number }> = ({ url, x, y, width, height }) => {
  const rendering = getRemotionEnvironment().isRendering;
  const [ready, setReady] = useState<string | null>(() => baked.get(url) ?? null);
  useLayoutEffect(() => {
    if (baked.get(url)) {
      setReady(baked.get(url)!);
      return;
    }
    let live = true;
    const handle = rendering ? delayRender('Preparing a terrain tile', { timeoutInMilliseconds: 60000 }) : null;
    bakeTile(url).then((result) => {
      if (live && result) setReady(result);
      if (handle !== null) continueRender(handle);
    });
    return () => {
      live = false;
    };
  }, [url, rendering]);
  // In a render, hold the frame until the picture is drawn on the page, every time it is put there.
  const waiting = useRef<number | null>(null);
  const release = () => {
    if (waiting.current !== null) {
      continueRender(waiting.current);
      waiting.current = null;
    }
  };
  useLayoutEffect(() => {
    if (!rendering || !ready) return;
    waiting.current = delayRender('Drawing a terrain tile', { timeoutInMilliseconds: 60000 });
    const fallback = window.setTimeout(release, 8000);
    return () => {
      window.clearTimeout(fallback);
      release();
    };
  }, [ready, rendering]);
  if (!ready) return null;
  // A hair larger than the tile, so no seam shows between neighbours.
  return <image href={ready} x={x - 0.02} y={y - 0.02} width={width + 0.04} height={height + 0.04} preserveAspectRatio="none" onLoad={release} onError={release} />;
};

const tileLon = (x: number, n: number) => (x / n) * 360 - 180;
const tileLat = (y: number, n: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
const tileX = (lon: number, n: number) => Math.floor(((lon + 180) / 360) * n);
const tileY = (lat: number, n: number) => {
  const clamped = Math.max(-85, Math.min(85, lat));
  const r = (clamped * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
};

/**
 * The tiles in view, drawn in the map's own coordinates (inside the camera's transform): `k` is the camera's
 * scale, `box` the part of the world in view (west, south, east, north). Tiles are picked so each of their
 * pixels is about one pixel on screen.
 */
export const TerrainLayer: React.FC<{ projection: GeoProjection; k: number; box: [number, number, number, number]; opacity: number }> = ({ projection, k, box, opacity }) => {
  const rendering = getRemotionEnvironment().isRendering;
  const [index, setIndex] = useState<TerrainIndex | null | undefined>(indexDone);
  useLayoutEffect(() => {
    if (indexDone !== undefined) {
      setIndex(indexDone);
      return;
    }
    const handle = rendering ? delayRender('Loading the terrain list', { timeoutInMilliseconds: 60000 }) : null;
    loadIndex().then((result) => {
      setIndex(result);
      if (handle !== null) continueRender(handle);
    });
  }, [rendering]);
  if (!index || opacity <= 0.001) return null;
  const worldOnScreen = 2 * Math.PI * projection.scale() * k;
  const zoom = Math.max(0, Math.min(index.maxZoom, Math.round(Math.log2(worldOnScreen / 256) + 0.3)));
  const n = 2 ** zoom;
  const have = index.tiles[String(zoom)];
  if (!have) return null;
  const x0 = Math.max(0, tileX(box[0], n));
  const x1 = Math.min(n - 1, tileX(box[2], n));
  const y0 = Math.max(0, tileY(box[3], n));
  const y1 = Math.min(n - 1, tileY(box[1], n));
  const base = terrainBase();
  const tiles: React.ReactNode[] = [];
  for (let x = x0; x <= x1 && tiles.length < 160; x += 1) {
    for (let y = y0; y <= y1 && tiles.length < 160; y += 1) {
      if (!have.has(x * n + y)) continue;
      const nw = projection([tileLon(x, n), tileLat(y, n)]);
      const se = projection([tileLon(x + 1, n), tileLat(y + 1, n)]);
      if (!nw || !se) continue;
      tiles.push(<TerrainTile key={`${zoom}/${x}/${y}`} url={`${base}${zoom}/${x}/${y}.jpg`} x={nw[0]} y={nw[1]} width={se[0] - nw[0]} height={se[1] - nw[1]} />);
    }
  }
  return <g opacity={opacity}>{tiles}</g>;
};
