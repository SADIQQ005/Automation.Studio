import React, { useLayoutEffect, useRef, useState } from 'react';
import { continueRender, delayRender, getInputProps, getRemotionEnvironment } from 'remotion';
import type { GeoProjection } from 'd3';

/**
 * Terrain on the land: Natural Earth's shaded relief, cut into map tiles by scripts/terrain_tiles.py and
 * served from the project's terrain/ folder. Each tile is a grey picture (middle grey is flat ground and the
 * sea), blended over the map's own colours (see TerrainLayer).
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

const TerrainTile: React.FC<{ url: string; x: number; y: number; width: number; height: number }> = ({ url, x, y, width, height }) => {
  const rendering = getRemotionEnvironment().isRendering;
  // In a render, hold the frame until the picture is drawn on the page, every time it is put there.
  const waiting = useRef<number | null>(null);
  const release = () => {
    if (waiting.current !== null) {
      continueRender(waiting.current);
      waiting.current = null;
    }
  };
  useLayoutEffect(() => {
    if (!rendering) return;
    waiting.current = delayRender('Drawing a terrain tile', { timeoutInMilliseconds: 60000 });
    const fallback = window.setTimeout(release, 8000);
    return () => {
      window.clearTimeout(fallback);
      release();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, rendering]);
  // A hair larger than the tile, so no seam shows between neighbours.
  return <image href={url} x={x - 0.02} y={y - 0.02} width={width + 0.04} height={height + 0.04} preserveAspectRatio="none" onLoad={release} onError={release} />;
};

const tileLon = (x: number, n: number) => (x / n) * 360 - 180;
const tileLat = (y: number, n: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
const tileX = (lon: number, n: number) => Math.floor(((lon + 180) / 360) * n);
const tileY = (lat: number, n: number) => {
  const clamped = Math.max(-85, Math.min(85, lat));
  const r = (clamped * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
};

/** The most tiles drawn at once, at each of the two levels. */
const MAX_TILES = 400;

/**
 * The tiles in view, drawn in the map's own coordinates (inside the camera's transform): `k` is the camera's
 * scale, `box` the part of the world in view (west, south, east, north).
 *
 * The tiles are grey pictures (middle grey is flat ground and the sea) laid over the land with a soft-light
 * blend: lighter grey lifts the colour beneath where a slope faces the light, darker grey deepens it where
 * one faces away, and middle grey changes nothing, so the charcoal land and a green country keep their own
 * colours. Two levels are drawn in one group: a coarse one (a quarter of the detail) that is always there,
 * and over it the level whose pixels are about one on screen. The group is blended as one, so where a sharp
 * tile has not loaded yet (in the preview, while the camera zooms) the coarse one shows through and the
 * terrain never drops out or doubles. A render waits for every tile before the frame is taken.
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

  const base = terrainBase();
  const worldOnScreen = 2 * Math.PI * projection.scale() * k;
  const sharp = Math.max(0, Math.min(index.maxZoom, Math.round(Math.log2(worldOnScreen / 256) + 0.3)));
  const coarse = Math.max(0, sharp - 2);
  const level = (zoom: number) => {
    const n = 2 ** zoom;
    const have = index.tiles[String(zoom)];
    if (!have) return [] as React.ReactNode[];
    const x0 = Math.max(0, tileX(box[0], n));
    const x1 = Math.min(n - 1, tileX(box[2], n));
    const y0 = Math.max(0, tileY(box[3], n));
    const y1 = Math.min(n - 1, tileY(box[1], n));
    // Nearest the middle of the view first, so a cap on the count never leaves the middle bare.
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const all: { x: number; y: number; d: number }[] = [];
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) if (have.has(x * n + y)) all.push({ x, y, d: (x - cx) ** 2 + (y - cy) ** 2 });
    }
    all.sort((a, b) => a.d - b.d);
    const out: React.ReactNode[] = [];
    for (const { x, y } of all.slice(0, MAX_TILES)) {
      const nw = projection([tileLon(x, n), tileLat(y, n)]);
      const se = projection([tileLon(x + 1, n), tileLat(y + 1, n)]);
      if (!nw || !se) continue;
      const url = `${base}${zoom}/${x}/${y}.jpg`;
      out.push(<TerrainTile key={url} url={url} x={nw[0]} y={nw[1]} width={se[0] - nw[0]} height={se[1] - nw[1]} />);
    }
    return out;
  };
  return (
    <g opacity={opacity} style={{ mixBlendMode: 'soft-light' }}>
      {coarse !== sharp ? level(coarse) : null}
      {level(sharp)}
    </g>
  );
};
