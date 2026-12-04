import React from 'react';
import type { AssetRef, CanvasSettings, MapBadge, MapConnector, MapContent } from '../../core/types';
import type { Point } from '../../core/map/geometry';
import { exitFactorAt } from '../../core/map/timing';
import { FLAG_EMBLEM_X, badgeAsset, badgeBottom, badgeFlag, badgeInitials, badgePerimeter, badgePoints, coverRect, framingFor } from '../../core/map/badges';
import type { FlagSource } from '../../core/map/badges';
import type { MapAssetFraming } from '../../core/types';
import { iconMarkup } from '../../core/motion/icons';
import { flagMarkup } from '../../core/infographic/flags';
import { shade } from '../../core/map/palettes';
import { measureText, PLATE_FONT_STACK } from './measure';
import { BadgeImage, type BadgeTint } from './BadgeImage';

/**
 * Hexagon badges on the map: a person's photo tinted in their side's colour,
 * an organisation's logo, a flag or an icon, each with a black label plate
 * underneath, and the solid or dashed lines that link them.
 */

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOutBack = (t: number) => {
  const c1 = 1.5;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};
/** A drop that lands, lifts a little and settles. */
const easeOutBounce = (t: number) => {
  if (t < 0.7) return easeOutCubic(t / 0.7) * 1.04;
  const s = (t - 0.7) / 0.3;
  return 1.04 - 0.04 * Math.sin(s * Math.PI * 0.5);
};

const safeId = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '-');

/** Left edge of a built-in 3:2 flag drawn into the badge's square so its emblem lands in the middle, never uncovering a side. */
function flagShift(iso2: string, width: number): number {
  const emblem = FLAG_EMBLEM_X[iso2.toUpperCase()] ?? 0.5;
  const x = -emblem * width * 1.5;
  return Math.min(-width / 2, Math.max(-width, x));
}

/** A picture covering the badge square at its framing, clipped to the badge outline. */
const Framed: React.FC<{ href: string; box: number; asset: AssetRef; framing: MapAssetFraming; clip: string; filter?: string; tint?: BadgeTint | null }> = ({ href, box, asset, framing, clip, filter, tint }) => {
  const rect = coverRect(box, asset.width, asset.height, framing);
  return (
    <g clipPath={`url(#${clip})`}>
      <BadgeImage href={href} x={rect.x} y={rect.y} width={rect.width} height={rect.height} preserveAspectRatio="none" filter={filter} tint={tint} />
    </g>
  );
};

/** A flag filling the badge: the uploaded one at its framing, or the built-in drawing with its emblem centred. */
const FlagFill: React.FC<{ flag: FlagSource; width: number; clip: string; content: Pick<MapContent, 'assetFraming'> }> = ({ flag, width, clip, content }) => {
  if (flag.asset?.dataUrl) return <Framed href={flag.asset.dataUrl} box={width} asset={flag.asset} framing={framingFor(flag.asset, 'flag', content)} clip={clip} />;
  const markup = flag.iso2 ? flagMarkup(flag.iso2) : null;
  if (!markup) return null;
  return (
    <g clipPath={`url(#${clip})`}>
      <svg x={flagShift(flag.iso2!, width)} y={-width / 2} width={width * 1.5} height={width} viewBox="0 0 60 40" preserveAspectRatio="none" dangerouslySetInnerHTML={{ __html: markup }} />
    </g>
  );
};

interface BadgeFrame {
  badge: MapBadge;
  x: number;
  y: number;
  /** Badge width on screen. */
  width: number;
  /** Entrance progress before easing, 0 to 1. */
  raw: number;
  exit: number;
  /** How much the camera pulling back has shrunk it, 0.45 to 1. */
  shrink: number;
  /** On a tilted map: the badge's place on the ground, below where it floats. */
  ground: Point | null;
  /** A moving badge: where it set off from and where it is now on the ground, for its dotted trail. */
  trail: [Point, Point] | null;
}

/** How much a badge shrinks when the camera is wider than where it was placed: with the map, but never below 45%. */
export function zoomShrink(baseZoom: number | null | undefined, zoom: number): number {
  if (!baseZoom || baseZoom <= 0 || zoom >= baseZoom) return 1;
  return Math.max(0.45, Math.sqrt(zoom / baseZoom));
}

function badgeFrames(
  badges: MapBadge[],
  frame: number,
  scale: number,
  screen: (lon: number, lat: number) => Point | null,
  zoom: number,
  lift: number,
): BadgeFrame[] {
  const out: BadgeFrame[] = [];
  for (const badge of badges) {
    if (!badge.enabled) continue;
    // A moving badge (troops closing in) eases from its place to where it is going.
    const moving = badge.moveTo && badge.moveStart != null;
    const travel = moving ? (badge.moveFrames === 0 ? 1 : easeInOutCubic(clamp01((frame - badge.moveStart!) / Math.max(1, badge.moveFrames ?? 84)))) : 0;
    const lon = moving ? badge.place.lon + (badge.moveTo!.lon - badge.place.lon) * travel : badge.place.lon;
    const lat = moving ? badge.place.lat + (badge.moveTo!.lat - badge.place.lat) * travel : badge.place.lat;
    const at = screen(lon, lat);
    if (!at) continue;
    const origin = moving && travel > 0 ? screen(badge.place.lon, badge.place.lat) : null;
    // A badge with no entrance (a map that opens close) is simply there from its first frame.
    const duration = Math.max(1, badge.timing.durationInFrames);
    const raw = badge.timing.durationInFrames <= 0 ? (frame >= badge.timing.startFrame ? 1 : 0) : clamp01((frame - badge.timing.startFrame) / duration);
    const exit = exitFactorAt(frame, badge.exitFrame, badge.exitDuration, badge.timing);
    // Pulling back wider, the badge and its nudge shrink with the map, so badges kept from a closer
    // shot stay where they were and do not swallow the wider view.
    const shrink = zoomShrink(badge.baseZoom, zoom);
    const width = badge.size * scale * shrink;
    // On a tilted map the badge stands upright on the ground at its place, like a token on a table,
    // its foot on the spot and a soft shadow under it.
    const rise = lift > 0 ? lift * width * 0.5 : 0;
    out.push({
      badge,
      x: at[0] + badge.offsetX * scale * shrink,
      y: at[1] + badge.offsetY * scale * shrink - rise,
      width,
      raw,
      exit,
      shrink,
      ground: rise > 0 ? [at[0] + badge.offsetX * scale * shrink, at[1]] : null,
      trail: origin ? [origin, at] : null,
    });
  }
  return out;
}

/** How long a badge's bar takes to rise, its height before it rises, and its colour. */
const BAR_FRAMES = 24;
const BAR_LOW = 0.22;
const BAR_LEAD = 8;
/** Off-white, so the bar reads on a green country as well as on the dark map. */
const BAR_COLOR = '#F2EFE8';
/** The dark plate behind a bar's figure, like the map's other plates. */
const PLATE_FILL = 'rgba(14,15,16,0.86)';
/** Frames between one ring and the next going out from a badge with "waves". */
const WAVE_PERIOD = 54;
/** The rings' colour: the map's soft green, light enough to read on land and sea. */
const WAVE_COLOR = '#7FE3A6';

export const BadgeLayer: React.FC<{
  content: MapContent;
  assets: AssetRef[];
  frame: number;
  canvas: CanvasSettings;
  screen: (lon: number, lat: number) => Point | null;
  idPrefix: string;
  /** The camera zoom on this frame. */
  zoom?: number;
  /** How far the map is tilted, 0 (flat) to 1: badges stand up and float above their places. */
  lift?: number;
}> = ({ content, assets, frame, canvas, screen, idPrefix, zoom = 1, lift = 0 }) => {
  const badges = content.badges ?? [];
  const connectors = content.connectors ?? [];
  if (badges.length === 0) return null;
  const scale = canvas.height / 1080;
  const frames = badgeFrames(badges, frame, scale, screen, zoom, lift);
  const byKey = new Map<string, BadgeFrame>();
  for (const entry of frames) {
    byKey.set(entry.badge.id, entry);
    // A connector may name a badge by its slug; the latest badge with that slug wins.
    if (entry.badge.slug) byKey.set(entry.badge.slug, entry);
  }
  const prefix = safeId(idPrefix);

  return (
    <svg
      width={canvas.width}
      height={canvas.height}
      viewBox={`0 0 ${canvas.width} ${canvas.height}`}
      // A layer of its own, so the map's moves under it never fold it in and out of other layers between frames.
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible', willChange: 'opacity' }}
    >
      {connectors.map((connector) => (
        <Connector
          key={connector.id}
          connector={connector}
          from={byKey.get(connector.from)}
          to={byKey.get(connector.to)}
          frame={frame}
          scale={scale}
          id={`${prefix}-cn-${safeId(connector.id)}`}
        />
      ))}
      {/* The dotted trail a moving badge leaves on the ground behind it. */}
      {frames.map((entry) =>
        !entry.trail || entry.raw <= 0 || entry.exit <= 0.001 ? null : (
          <line
            key={`${entry.badge.id}-trail`}
            x1={entry.trail[0][0]}
            y1={entry.trail[0][1]}
            x2={entry.trail[1][0]}
            y2={entry.trail[1][1]}
            stroke="#F2EFE8"
            strokeWidth={Math.max(1.5, 3 * scale)}
            strokeLinecap="round"
            strokeDasharray={`0.1 ${9 * scale}`}
            opacity={0.85 * entry.exit}
          />
        ),
      )}
      {/* A badge standing on a tilted map casts a soft shadow on the ground behind it: a token, its own
          hexagon laid down on the map; anything else, a soft oval. */}
      {frames.map((entry) =>
        !entry.ground || entry.raw <= 0 || entry.exit <= 0.001 ? null : entry.badge.kind === 'icon' && !entry.badge.bare ? (
          <polygon
            key={`${entry.badge.id}-shadow`}
            points={badgePoints(entry.width * 0.98, entry.badge.sides)}
            transform={`translate(${(entry.ground[0] + entry.width * 0.24).toFixed(2)} ${(entry.ground[1] - entry.width * 0.02).toFixed(2)}) scale(1 0.42)`}
            fill="rgba(0,0,0,0.5)"
            style={{ filter: `blur(${(3 * scale).toFixed(1)}px)` }}
            opacity={Math.min(clamp01(entry.raw * 2), entry.exit)}
          />
        ) : (
          <ellipse
            key={`${entry.badge.id}-shadow`}
            cx={entry.ground[0] + entry.width * 0.18}
            cy={entry.ground[1] - entry.width * 0.04}
            rx={entry.width * 0.55}
            ry={entry.width * 0.16}
            fill="rgba(0,0,0,0.42)"
            style={{ filter: `blur(${(4 * scale).toFixed(1)}px)` }}
            opacity={Math.min(clamp01(entry.raw * 2), entry.badge.exit === 'break' ? clamp01((entry.exit - 0.6) / 0.4) : entry.exit)}
          />
        ),
      )}
      {/* "waves": rings spread out on the ground from the badge's foot, one after another, like a signal going out. */}
      {frames.map((entry) => {
        if (!entry.badge.waves || entry.raw <= 0 || entry.exit <= 0.001) return null;
        const foot: Point = entry.ground ?? [entry.x, entry.y + entry.width * 0.5];
        const flatten = entry.ground ? 0.38 : 0.55;
        const since = frame - entry.badge.timing.startFrame;
        const shown = Math.min(clamp01(entry.raw * 1.5), entry.exit);
        return (
          <g key={`${entry.badge.id}-waves`} opacity={shown}>
            {[0, 1, 2].map((k) => {
              const offset = (k * WAVE_PERIOD) / 3;
              if (since < offset) return null;
              const t = ((since - offset) / WAVE_PERIOD) % 1;
              const rx = entry.width * (0.42 + t * 1.5);
              return (
                <ellipse
                  key={k}
                  cx={foot[0]}
                  cy={foot[1]}
                  rx={rx}
                  ry={rx * flatten}
                  fill="none"
                  stroke={WAVE_COLOR}
                  strokeWidth={Math.max(1.5, 3.2 * scale * (1 - t * 0.5))}
                  opacity={0.9 * (1 - t) * Math.min(1, t * 6)}
                />
              );
            })}
          </g>
        );
      })}
      {frames.map((entry) =>
        entry.raw <= 0 || entry.exit <= 0.001 ? null : (
          <Badge
            key={entry.badge.id}
            entry={entry}
            frame={frame}
            scale={scale}
            asset={badgeAsset(entry.badge, assets, content)}
            flag={badgeFlag(entry.badge, assets, content)}
            content={content}
            id={`${prefix}-bg-${safeId(entry.badge.id)}`}
            part="badge"
          />
        ),
      )}
      {/* "bar": a slim bar standing beside the badge rises from low to full, like a price going up. */}
      {frames.map((entry) => {
        const at = entry.badge.barFrame;
        if (at == null || entry.raw <= 0 || entry.exit <= 0.001 || frame < at - BAR_LEAD) return null;
        const grow = easeOutCubic(clamp01((frame - at) / BAR_FRAMES));
        const level = BAR_LOW + (1 - BAR_LOW) * grow;
        const w = entry.width;
        const bw = Math.max(10 * scale, w * 0.24);
        const full = w * 1.45;
        const x0 = entry.x + w * 0.6;
        const bottom = entry.y + w * 0.45;
        // It comes in (low) just before it rises, so a badge given a bar later shows none until then.
        const shown = Math.min(clamp01(entry.raw * 1.5), entry.exit, clamp01((frame - (at - BAR_LEAD)) / BAR_LEAD));
        const label = entry.badge.barLabel?.trim();
        const size = Math.max(16, 24 * scale);
        const top = bottom - full * level;
        return (
          <g key={`${entry.badge.id}-bar`} opacity={shown}>
            <rect x={x0} y={bottom - full} width={bw} height={full} rx={bw / 2} fill="rgba(14,15,16,0.86)" stroke="rgba(14,15,16,0.9)" strokeWidth={Math.max(1, 1.4 * scale)} />
            <rect x={x0} y={top} width={bw} height={full * level} rx={bw / 2} fill={BAR_COLOR} />
            {label ? (
              <g opacity={clamp01((grow - 0.55) / 0.3)}>
                <rect x={x0 + bw / 2 - (label.length * size * 0.36 + size * 0.5)} y={bottom - full - size * 1.9} width={label.length * size * 0.72 + size} height={size * 1.45} rx={3 * scale} fill={PLATE_FILL} />
                <text x={x0 + bw / 2} y={bottom - full - size * 0.85} textAnchor="middle" fontFamily="var(--font-display, Montserrat, sans-serif)" fontWeight={700} fontSize={size} fill="#F2EFE8">{label}</text>
              </g>
            ) : null}
          </g>
        );
      })}
      {/* Plates go on top of every badge, so a neighbour never hides a name. */}
      {frames.map((entry) =>
        entry.raw <= 0 || entry.exit <= 0.001 || !entry.badge.label.trim() ? null : (
          <Badge key={`${entry.badge.id}-plate`} entry={entry} frame={frame} scale={scale} asset={null} flag={null} content={content} id={`${prefix}-pl-${safeId(entry.badge.id)}`} part="plate" />
        ),
      )}
    </svg>
  );
};

/* ------------------------------------------------------------------ */
/* One badge                                                           */
/* ------------------------------------------------------------------ */

const Badge: React.FC<{
  entry: BadgeFrame;
  frame: number;
  scale: number;
  asset: AssetRef | null;
  flag: FlagSource | null;
  content: MapContent;
  id: string;
  part: 'badge' | 'plate';
}> = ({ entry, frame, scale, asset, flag, content, id, part }) => {
  const { badge, x, y, width, raw, exit } = entry;
  const points = badgePoints(width, badge.sides);
  const rim = Math.max(0, badge.rimWidth * scale);
  const perimeter = badgePerimeter(width, badge.sides);

  // Entrance.
  let scaleAll = 1;
  let scaleX = 1;
  let lift = 0;
  let opacity = 1;
  let rimDraw = 1;
  let inner = 1;
  switch (badge.entrance) {
    case 'pop':
      scaleAll = 0.3 + 0.7 * easeOutBack(raw);
      opacity = clamp01(raw * 3);
      break;
    case 'drop':
      lift = -(1 - easeOutBounce(raw)) * 70 * scale;
      opacity = clamp01(raw * 2.5);
      break;
    case 'flip':
      scaleX = Math.max(0.02, Math.sin((easeOutCubic(raw) * Math.PI) / 2));
      opacity = clamp01(raw * 4);
      break;
    case 'draw':
      rimDraw = easeInOutCubic(clamp01(raw / 0.65));
      inner = easeOutCubic(clamp01((raw - 0.35) / 0.65));
      opacity = 1;
      break;
  }
  // Exit.
  if (exit < 1) {
    if (badge.exit === 'shrink') {
      scaleAll *= 0.2 + 0.8 * exit;
      opacity *= clamp01(exit * 1.6);
    } else if (badge.exit === 'flip') {
      scaleX *= Math.max(0.02, exit);
      opacity *= clamp01(exit * 2);
    } else if (badge.exit === 'break') {
      // The halves stay solid while they split, then fade as they fall.
      opacity *= clamp01(exit * 1.8);
    } else opacity *= exit;
  }

  const clipId = `${id}-clip`;
  const haloId = `${id}-halo`;
  const tintId = `${id}-tone`;
  const side = badge.fillColor;
  const image = asset?.dataUrl ?? null;
  const half = width / 2;

  let body: React.ReactNode;
  const bakedTone = badge.tint > 0 && /^#[0-9a-f]{6}$/i.test(side);
  if (badge.kind === 'portrait' && image && asset) {
    body = (
      <>
        <polygon points={points} fill={shade(side, -0.2)} />
        {/* The tone toward the side's colour is baked into the picture once (see BadgeImage): drawn live, with a
            filter and a blended layer over a full-size photo, it sometimes dropped out of single render frames. */}
        <Framed
          href={image}
          box={width}
          asset={asset}
          framing={framingFor(asset, 'portrait', content)}
          clip={clipId}
          filter={badge.tint > 0 ? `url(#${tintId})` : undefined}
          tint={bakedTone ? { color: side, amount: badge.tint } : null}
        />
        {badge.tint > 0 && !bakedTone ? <polygon points={points} fill={side} opacity={Math.min(0.7, badge.tint)} style={{ mixBlendMode: 'multiply' }} /> : null}
      </>
    );
  } else if (badge.kind === 'org' && image && asset) {
    // A logo sits whole on the side colour; framing zooms it, but it is never cropped to fill.
    const framing = framingFor(asset, 'org', content);
    const inner = width * 0.7 * framing.zoom;
    body = (
      <>
        <polygon points={points} fill={side} />
        <g clipPath={`url(#${clipId})`}>
          <BadgeImage href={image} x={-inner / 2 + (0.5 - framing.x) * inner} y={-inner / 2 + (0.5 - framing.y) * inner} width={inner} height={inner} preserveAspectRatio="xMidYMid meet" />
        </g>
      </>
    );
  } else if (flag && (flag.asset?.dataUrl || flag.iso2)) {
    // A flag badge, or the country's flag standing in for a person or organisation with no picture yet.
    body = <FlagFill flag={flag} width={width} clip={clipId} content={content} />;
  } else if (badge.kind === 'icon' && badge.bare && (image || (badge.builtIn && iconMarkup(badge.builtIn)))) {
    // Weapons and vehicles stand on the map on their own, in their side's colour, with a soft shadow.
    const markup = badge.builtIn
      ? iconMarkup(badge.builtIn, { ink: '#262624', light: '#EEECE4', mid: shade(badge.fillColor, 0.3), accent: badge.fillColor })
      : null;
    body = (
      <g style={{ filter: 'drop-shadow(0px 3px 3px rgba(0,0,0,0.35))' }}>
        {image ? (
          <BadgeImage href={image} x={-width * 0.5} y={-width * 0.5} width={width} height={width} preserveAspectRatio="xMidYMid meet" />
        ) : (
          <svg x={-width * 0.55} y={-width * 0.55} width={width * 1.1} height={width * 1.1} viewBox="0 0 200 200" dangerouslySetInnerHTML={{ __html: markup ?? '' }} />
        )}
      </g>
    );
  } else if (badge.kind === 'icon' && (image || (badge.builtIn && iconMarkup(badge.builtIn)))) {
    // A token: the symbol as one solid silhouette in the token's symbol colour (an opening, like a pipe's
    // mouth, cut out in the token's colour), like a counter on a war-game board.
    const sym = badge.iconColor;
    const markup = badge.builtIn
      ? iconMarkup(badge.builtIn, { ink: sym, light: sym, mid: sym, accent: sym, alternate: sym, hole: badge.fillColor, line: 6 })
      : null;
    body = (
      <>
        <polygon points={points} fill={badge.fillColor} />
        {image ? (
          <BadgeImage href={image} x={-width * 0.32} y={-width * 0.32} width={width * 0.64} height={width * 0.64} preserveAspectRatio="xMidYMid meet" />
        ) : (
          <svg x={-width * 0.34} y={-width * 0.34} width={width * 0.68} height={width * 0.68} viewBox="0 0 200 200" dangerouslySetInnerHTML={{ __html: markup ?? '' }} />
        )}
      </>
    );
  } else {
    // Placeholder until the picture is uploaded: the side colour and the initials.
    // Darker than the side colour, so a placeholder still stands out on a country filled in that colour.
    const placeholderFill = badge.kind === 'icon' ? badge.fillColor : badge.kind === 'flag' ? '#7A7A7A' : shade(side, -0.28);
    body = (
      <>
        <polygon points={points} fill={placeholderFill} />
        <polygon points={badgePoints(width * 0.78, badge.sides)} fill="none" stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={Math.max(1, scale * 1.5)} strokeDasharray={`${6 * scale} ${5 * scale}`} />
        <text
          x={0}
          y={0}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#FFFFFF"
          fontFamily={PLATE_FONT_STACK}
          fontWeight={700}
          fontSize={width * 0.3}
          style={{ letterSpacing: '0.04em' }}
        >
          {badgeInitials(badge)}
        </text>
      </>
    );
  }

  // The label plate slides out from under the badge once the badge is mostly in.
  const plateStart = badge.timing.startFrame + badge.timing.durationInFrames * 0.45;
  const plateRaw = badge.timing.durationInFrames <= 0 ? 1 : clamp01((frame - plateStart) / Math.max(4, badge.timing.durationInFrames * 0.8));
  const label = badge.label.trim().toLocaleUpperCase();
  // A red X drawing itself over the badge from the beat that crosses it out, over about 0.7 s.
  const crossDraw = badge.crossFrame != null && frame >= badge.crossFrame ? clamp01((frame - badge.crossFrame) / 21) : 0;

  if (part === 'plate') {
    return (
      <g transform={`translate(${x.toFixed(2)} ${(y + lift).toFixed(2)})`} opacity={opacity}>
        <Plate text={label} top={badgeBottom(width * scaleAll, badge.sides) - 8 * scale * entry.shrink} scale={scale * Math.max(0.7, entry.shrink)} progress={plateRaw} style={badge.plateEntrance} />
      </g>
    );
  }

  return (
    <g transform={`translate(${x.toFixed(2)} ${(y + lift).toFixed(2)})`} opacity={opacity}>
      <defs>
        <clipPath id={clipId}>
          <polygon points={points} />
        </clipPath>
        {badge.halo ? (
          <radialGradient id={haloId}>
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.6} />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity={0.25} />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
          </radialGradient>
        ) : null}
        {badge.kind === 'portrait' ? (
          <filter id={tintId}>
            <feColorMatrix type="saturate" values={(1 - badge.tint * 0.8).toFixed(3)} />
          </filter>
        ) : null}
      </defs>
      {badge.halo ? <circle r={width * 1.05} fill={`url(#${haloId})`} opacity={inner} /> : null}
      {breakPieces(
        badge.exit === 'break' && exit < 1 ? 1 - exit : 0,
        width,
        id,
        <g transform={`scale(${(scaleAll * scaleX).toFixed(4)} ${scaleAll.toFixed(4)})`}>
          <g opacity={inner}>{body}</g>
          {rim > 0 && !(badge.kind === 'icon' && badge.bare) ? (
            <polygon
              points={points}
              fill="none"
              stroke={badge.rimColor}
              strokeWidth={rim}
              strokeLinejoin="round"
              strokeDasharray={rimDraw < 1 ? `${perimeter * rimDraw} ${perimeter}` : undefined}
            />
          ) : null}
          {crossDraw > 0 ? <RedCross size={width} progress={crossDraw} /> : null}
        </g>,
      )}
    </g>
  );
};

/** A red pen X drawn over a badge ("cross" on a beat): two bowed strokes, one after the other. */
const RedCross: React.FC<{ size: number; progress: number }> = ({ size, progress }) => {
  const first = Math.max(0, Math.min(1, progress * 2));
  const second = Math.max(0, Math.min(1, progress * 2 - 1));
  const r = size * 0.78;
  const stroke = Math.max(4, size * 0.13);
  const a = `M ${-r} ${-r} Q ${-r * 0.05} ${-r * 0.1} ${r} ${r}`;
  const b = `M ${r} ${-r * 0.95} Q ${r * 0.08} ${r * 0.05} ${-r * 0.95} ${r}`;
  return (
    <g>
      <path d={a} fill="none" stroke="#E5322D" strokeWidth={stroke} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - first} />
      <path d={b} fill="none" stroke="#E5322D" strokeWidth={stroke} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - second} />
    </g>
  );
};

/**
 * A badge hit by a strike: a jagged crack runs down it and the two halves tip apart and fall.
 * At 0 the badge is drawn whole.
 */
const breakPieces = (amount: number, width: number, id: string, whole: React.ReactElement): React.ReactNode => {
  if (amount <= 0) return whole;
  const w = width;
  const crack = [[0.08, -0.7], [-0.07, -0.3], [0.06, -0.02], [-0.05, 0.3], [0.05, 0.7]].map(([cx, cy]) => `${(cx * w).toFixed(1)},${(cy * w).toFixed(1)}`);
  const left = [`${-w},${-w}`, ...crack, `${-w},${w}`].join(' ');
  const right = [`${w},${-w}`, ...crack, `${w},${w}`].join(' ');
  const e = 1 - (1 - Math.min(1, amount)) ** 3;
  // A short jolt as the bomb lands, then the halves part and drop.
  const jolt = amount < 0.12 ? Math.sin(amount * 120) * w * 0.03 : 0;
  const pieces = [
    { key: 'l', clip: left, dx: -0.34 * w * e + jolt, dy: 0.28 * w * e * e, turn: -16 * e },
    { key: 'r', clip: right, dx: 0.34 * w * e + jolt, dy: 0.36 * w * e * e, turn: 13 * e },
  ];
  return (
    <>
      <defs>
        {pieces.map((piece) => (
          <clipPath key={piece.key} id={`${id}-half-${piece.key}`}>
            <polygon points={piece.clip} />
          </clipPath>
        ))}
      </defs>
      {pieces.map((piece) => (
        <g key={piece.key} transform={`translate(${piece.dx.toFixed(2)} ${piece.dy.toFixed(2)}) rotate(${piece.turn.toFixed(2)})`}>
          <g clipPath={`url(#${id}-half-${piece.key})`}>{whole}</g>
        </g>
      ))}
    </>
  );
};

/** The black caption plate under a badge: slides out, wipes on, or types on letter by letter. */
const Plate: React.FC<{ text: string; top: number; scale: number; progress: number; style: MapBadge['plateEntrance'] }> = ({
  text,
  top,
  scale,
  progress,
  style,
}) => {
  if (progress <= 0) return null;
  const size = 19 * scale;
  const spacing = 0.12;
  const textWidth = measureText(text, size, 700, PLATE_FONT_STACK, spacing);
  const padX = 9 * scale;
  const height = size * 1.5;
  const width = textWidth + padX * 2;
  const eased = easeOutCubic(progress);
  let dy = 0;
  let clipWidth = width;
  let shown = text;
  let opacity = 1;
  if (style === 'slide') {
    dy = -(1 - eased) * height;
    opacity = clamp01(progress * 2.5);
  } else if (style === 'wipe') {
    clipWidth = width * eased;
  } else {
    shown = text.slice(0, Math.max(1, Math.ceil(text.length * clamp01(progress * 1.3))));
    opacity = clamp01(progress * 4);
  }
  return (
    <g transform={`translate(0 ${(top + dy).toFixed(2)})`} opacity={opacity}>
      <svg x={-width / 2} y={0} width={clipWidth} height={height} overflow="hidden">
        <rect x={0} y={0} width={width} height={height} fill="#0E0E0E" fillOpacity={0.92} />
        <text
          x={style === 'type' ? padX : width / 2}
          y={height / 2}
          textAnchor={style === 'type' ? 'start' : 'middle'}
          dominantBaseline="central"
          fill="#FFFFFF"
          fontFamily={PLATE_FONT_STACK}
          fontWeight={700}
          fontSize={size}
          style={{ letterSpacing: `${spacing}em` }}
        >
          {shown}
        </text>
      </svg>
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Links between badges                                                */
/* ------------------------------------------------------------------ */

const Connector: React.FC<{
  connector: MapConnector;
  from: BadgeFrame | undefined;
  to: BadgeFrame | undefined;
  frame: number;
  scale: number;
  id: string;
}> = ({ connector, from, to, frame, scale, id }) => {
  if (!connector.enabled || !from || !to) return null;
  const progress = easeInOutCubic(clamp01((frame - connector.timing.startFrame) / Math.max(1, connector.timing.durationInFrames)));
  const exit = exitFactorAt(frame, connector.exitFrame, connector.exitDuration, connector.timing);
  if (progress <= 0 || exit <= 0.001) return null;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return null;
  const ux = dx / length;
  const uy = dy / length;
  // Start and end at the badges' edges, not their centres.
  const r0 = from.width * 0.46;
  const r1 = to.width * 0.46;
  if (length <= r0 + r1 + 4) return null;
  const p0: Point = [from.x + ux * r0, from.y + uy * r0];
  const p2: Point = [to.x - ux * r1, to.y - uy * r1];
  const span = length - r0 - r1;
  const control: Point = [(p0[0] + p2[0]) / 2 - uy * span * connector.bend, (p0[1] + p2[1]) / 2 + ux * span * connector.bend];
  const d = `M${p0[0].toFixed(1)},${p0[1].toFixed(1)} Q${control[0].toFixed(1)},${control[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  // A line drawing on while it leaves retracts back towards where it started.
  const drawn = exit < 1 ? progress * exit : progress;
  const width = Math.max(1, connector.width * scale);
  const maskId = `${id}-mask`;
  const at = (t: number): Point => [
    (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * control[0] + t * t * p2[0],
    (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * control[1] + t * t * p2[1],
  ];
  const dot = connector.dot && progress < 1 && exit >= 1 ? at(progress) : null;
  return (
    <g>
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse">
          <path d={d} pathLength={1} fill="none" stroke="#FFFFFF" strokeWidth={width * 3} strokeDasharray={`${drawn} 1`} />
        </mask>
      </defs>
      <path
        d={d}
        fill="none"
        stroke={connector.color}
        strokeWidth={width}
        strokeLinecap={connector.dash === 'dashed' ? 'butt' : 'round'}
        strokeDasharray={connector.dash === 'dashed' ? `${10 * scale} ${7 * scale}` : undefined}
        mask={`url(#${maskId})`}
      />
      {dot ? <circle cx={dot[0]} cy={dot[1]} r={width * 1.8} fill={connector.color} stroke="#FFFFFF" strokeWidth={Math.max(1, width * 0.5)} /> : null}
    </g>
  );
};
