import type { AssetRef, CanvasSettings, KeyframeTiming, MapAnimation, MapContent } from '../types';
import { countryById } from './data';
import { parseChoropleth } from './choropleth';
import { MAP_ZOOM_MAX, MAP_ZOOM_MIN } from './defaults';
import { itemEndFrame } from './timing';
import { findFlag } from '../infographic/flags';
import { assetReport, badgeFlag } from './badges';
import type { AssetRequest } from './badges';

/** A built-in flag or icon stands in for a flag or icon badge with no upload. */
function builtInFor(request: AssetRequest, content: MapContent): boolean {
  return (content.badges ?? []).some((badge) => badge.kind === request.kind && badge.slug === request.slug && Boolean(badge.builtIn));
}

export interface MapIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  hint?: string;
}

export interface MapValidationInput {
  content: MapContent;
  animation: MapAnimation;
  canvas: CanvasSettings;
  assets: AssetRef[];
}

const asError = (code: string, message: string, hint?: string): MapIssue => ({
  severity: 'error',
  code,
  message,
  hint,
});

const asWarning = (code: string, message: string, hint?: string): MapIssue => ({
  severity: 'warning',
  code,
  message,
  hint,
});

export function mapReliefAsset(content: MapContent, assets: AssetRef[]): AssetRef | null {
  if (!content.style.reliefAssetId) return null;
  return assets.find((asset) => asset.id === content.style.reliefAssetId) ?? null;
}

function timingProblem(timing: KeyframeTiming): string | null {
  if (!Number.isFinite(timing.startFrame) || timing.startFrame < 0) {
    return 'its start frame must be 0 or greater';
  }
  if (!Number.isFinite(timing.durationInFrames) || timing.durationInFrames < 0) {
    return 'its duration must be 0 or greater';
  }
  return null;
}

function checkTiming(
  issues: MapIssue[],
  what: string,
  timing: KeyframeTiming,
  canvas: CanvasSettings,
  endFrame: number,
) {
  const problem = timingProblem(timing);
  if (problem) {
    issues.push(asError('bad-timing', `${what}: ${problem}.`));
    return;
  }
  if (timing.startFrame >= canvas.durationInFrames) {
    issues.push(
      asWarning(
        'starts-after-end',
        `${what} starts on frame ${Math.round(timing.startFrame)}, after the ${canvas.durationInFrames} frame clip has ended, so it never appears.`,
        'Move its start frame earlier or lengthen the clip.',
      ),
    );
  } else if (endFrame > canvas.durationInFrames) {
    issues.push(
      asWarning(
        'runs-past-end',
        `${what} is still animating at the end of the clip (it finishes on frame ${Math.round(endFrame)} of ${canvas.durationInFrames}).`,
        'Shorten its duration or stagger, or lengthen the clip.',
      ),
    );
  }
}

export function validateMap(input: MapValidationInput): MapIssue[] {
  const { content, animation, canvas, assets } = input;
  const issues: MapIssue[] = [];
  const { style, camera, choropleth } = content;

  if (style.mode === 'relief') {
    const asset = mapReliefAsset(content, assets);
    if (!style.reliefAssetId) {
      issues.push(
        asError(
          'no-relief-image',
          'The relief style is selected, but no relief image has been imported.',
          'Import a world relief image (a 2:1 equirectangular PNG or JPEG, such as Natural Earth NE1/NE2 or NASA Blue Marble), or switch the style back to Clean vector.',
        ),
      );
    } else if (!asset) {
      issues.push(
        asError(
          'relief-image-missing',
          'The relief image this map points to is not in the project.',
          'Import the relief image again.',
        ),
      );
    } else if (!asset.dataUrl) {
      issues.push(
        asError(
          'relief-image-data-missing',
          `The relief image ${asset.name} is referenced but its pixels are not embedded.`,
          'Import the relief image again so it is embedded into the project.',
        ),
      );
    } else if (asset.width && asset.height && Math.abs(asset.width / asset.height - 2) > 0.05) {
      issues.push(
        asWarning(
          'relief-not-equirectangular',
          `The relief image is ${asset.width}×${asset.height}. A world relief image should be twice as wide as it is tall (equirectangular), otherwise it will not line up with the borders.`,
        ),
      );
    }
  }

  if (style.shape === 'fill' && style.projection !== 'mercator' && style.projection !== 'equirectangular') {
    issues.push(
      asWarning(
        'fill-needs-rectangle',
        'Filling the screen needs a rectangular map, so Equirectangular is used instead of the chosen projection.',
        'Pick Mercator or Equirectangular, or switch the shape to Whole world to use this projection.',
      ),
    );
  }

  if (style.landColorMode !== 'single' && style.colors.landPalette.length === 0) {
    issues.push(
      asWarning(
        'empty-land-palette',
        'Multi-colour land is selected but the land palette has no colours, so every country uses the single land colour.',
        'Add at least two colours to the land palette.',
      ),
    );
  }

  if (camera.enabled) {
    if (camera.keyframes.length === 0) {
      issues.push(
        asWarning('no-camera-keyframes', 'The camera has no keyframes, so the map stays on the world view.'),
      );
    }
    const frames = new Set<number>();
    camera.keyframes.forEach((keyframe, index) => {
      const name = `Camera keyframe ${index + 1}`;
      if (!Number.isFinite(keyframe.frame) || keyframe.frame < 0) {
        issues.push(asError('camera-frame', `${name} needs a frame of 0 or greater.`));
      } else if (keyframe.frame >= canvas.durationInFrames) {
        issues.push(
          asWarning(
            'camera-after-end',
            `${name} is on frame ${keyframe.frame}, after the clip ends on frame ${canvas.durationInFrames - 1}, so the move never finishes.`,
          ),
        );
      }
      if (!Number.isFinite(keyframe.lon) || keyframe.lon < -180 || keyframe.lon > 180) {
        issues.push(asError('camera-lon', `${name} needs a longitude between -180 and 180.`));
      }
      if (!Number.isFinite(keyframe.lat) || keyframe.lat < -90 || keyframe.lat > 90) {
        issues.push(asError('camera-lat', `${name} needs a latitude between -90 and 90.`));
      }
      if (!Number.isFinite(keyframe.zoom) || keyframe.zoom < MAP_ZOOM_MIN || keyframe.zoom > MAP_ZOOM_MAX) {
        issues.push(
          asError('camera-zoom', `${name} needs a zoom between ${MAP_ZOOM_MIN} and ${MAP_ZOOM_MAX}.`),
        );
      }
      if (frames.has(keyframe.frame)) {
        issues.push(
          asWarning(
            'camera-duplicate-frame',
            `Two camera keyframes sit on frame ${keyframe.frame}; the camera jumps between them.`,
          ),
        );
      }
      frames.add(keyframe.frame);
    });
  }

  content.highlights.forEach((highlight, index) => {
    if (!highlight.enabled) return;
    const name = highlight.name.trim() || `Highlight ${index + 1}`;
    if (!highlight.fill && !highlight.outline && highlight.labelMode === 'none') {
      issues.push(
        asWarning('highlight-invisible', `${name} has fill, outline and labels all off, so it shows nothing.`),
      );
    }
    if (highlight.countryIds.length === 0) {
      issues.push(asWarning('highlight-empty', `${name} has no countries yet, so it shows nothing.`));
    }
    const unknown = highlight.countryIds.filter((id) => !countryById(id));
    if (unknown.length > 0) {
      issues.push(
        asWarning(
          'highlight-unknown-country',
          `${name} lists ${unknown.join(', ')}, which ${unknown.length === 1 ? 'is not a country' : 'are not countries'} in the map data.`,
        ),
      );
    }
    checkTiming(
      issues,
      name,
      highlight.timing,
      canvas,
      itemEndFrame(
        highlight.timing,
        highlight.countryIds.length,
        highlight.staggerFrames,
        null,
        highlight.exitDuration,
      ),
    );
  });

  content.markers.forEach((marker, index) => {
    if (!marker.enabled) return;
    const name = `Marker ${marker.place.label.trim() || index + 1}`;
    if (!Number.isFinite(marker.place.lat) || marker.place.lat < -90 || marker.place.lat > 90) {
      issues.push(asError('marker-lat', `${name} needs a latitude between -90 and 90.`));
    }
    if (!Number.isFinite(marker.place.lon) || marker.place.lon < -180 || marker.place.lon > 180) {
      issues.push(asError('marker-lon', `${name} needs a longitude between -180 and 180.`));
    }
    checkTiming(issues, name, marker.timing, canvas, marker.timing.startFrame + marker.timing.durationInFrames);
  });

  content.routes.forEach((route, index) => {
    if (!route.enabled) return;
    const name = route.name.trim() || `Route ${index + 1}`;
    for (const [end, place] of [
      ['start', route.from],
      ['end', route.to],
    ] as const) {
      if (
        !Number.isFinite(place.lat) ||
        !Number.isFinite(place.lon) ||
        place.lat < -90 ||
        place.lat > 90 ||
        place.lon < -180 ||
        place.lon > 180
      ) {
        issues.push(asError('route-place', `${name} needs a valid ${end} point (longitude -180 to 180, latitude -90 to 90).`));
      }
    }
    if (route.from.lon === route.to.lon && route.from.lat === route.to.lat) {
      issues.push(asWarning('route-zero-length', `${name} starts and ends at the same place, so no line is drawn.`));
    }
    checkTiming(issues, name, route.timing, canvas, route.timing.startFrame + route.timing.durationInFrames);
  });

  (content.callouts ?? []).forEach((callout, index) => {
    const name = `Callout ${index + 1}${callout.text ? ` (${callout.text})` : ''}`;
    const place = callout.place;
    if (!Number.isFinite(place.lon) || place.lat < -90 || place.lat > 90 || place.lon < -180 || place.lon > 180) {
      issues.push(asError('callout-place', `${name} needs a valid point (longitude -180 to 180, latitude -90 to 90).`));
    }
    if (callout.style === 'flag' && callout.flag && !findFlag(callout.flag)) {
      issues.push(asWarning('callout-flag', `${name} uses "${callout.flag}", which is not in the built-in flag set.`));
    }
    if (callout.style === 'meter' && callout.max <= 0) {
      issues.push(asError('callout-max', `${name} needs a maximum above zero.`));
    }
    checkTiming(issues, name, callout.timing, canvas, callout.timing.startFrame + callout.timing.durationInFrames);
  });

  content.markers.forEach((marker, index) => {
    if (marker.flag && !findFlag(marker.flag)) {
      issues.push(asWarning('marker-flag', `Marker ${index + 1} uses "${marker.flag}", which is not in the built-in flag set.`));
    }
  });

  if (choropleth.enabled) {
    const parsed = parseChoropleth(choropleth.rawInput);
    if (parsed.rows.length === 0) {
      issues.push(
        asWarning(
          'choropleth-empty',
          'The data map is on, but no row matched a country with a number, so nothing is shaded.',
          'Paste two columns: a country name or code, and a value.',
        ),
      );
    }
    if (parsed.unmatched.length > 0) {
      const names = parsed.unmatched.slice(0, 5).map((row) => `"${row.label}" (row ${row.line})`);
      issues.push(
        asWarning(
          'choropleth-unmatched',
          `${parsed.unmatched.length} ${parsed.unmatched.length === 1 ? 'row does' : 'rows do'} not match a country: ${names.join(', ')}${parsed.unmatched.length > 5 ? '…' : ''}.`,
          'Use the country name, or its two- or three-letter ISO code.',
        ),
      );
    }
    if (parsed.invalid.length > 0) {
      const rows = parsed.invalid.slice(0, 5).map((row) => `${row.label} = "${row.value}"`);
      issues.push(
        asWarning(
          'choropleth-invalid-value',
          `${parsed.invalid.length} ${parsed.invalid.length === 1 ? 'value is' : 'values are'} not a number and ${parsed.invalid.length === 1 ? 'is' : 'are'} left unshaded: ${rows.join(', ')}.`,
        ),
      );
    }
    if (parsed.duplicates.length > 0) {
      issues.push(
        asWarning(
          'choropleth-duplicate',
          `${parsed.duplicates.join(', ')} ${parsed.duplicates.length === 1 ? 'appears' : 'appear'} more than once; the last value is used.`,
        ),
      );
    }
    if (choropleth.scale === 'log' && parsed.rows.some((row) => row.value <= 0)) {
      issues.push(
        asWarning(
          'choropleth-log-nonpositive',
          'A log scale needs values above zero, but the table has zero or negative values. Those countries are placed at the bottom of the scale.',
          'Use the linear or quantile scale for data with zero or negative values.',
        ),
      );
    }
    if (
      choropleth.domainMin !== null &&
      choropleth.domainMax !== null &&
      choropleth.domainMin >= choropleth.domainMax
    ) {
      issues.push(asError('choropleth-domain', 'The data map minimum must be lower than its maximum.'));
    }
    checkTiming(
      issues,
      'The data map reveal',
      choropleth.timing,
      canvas,
      itemEndFrame(
        choropleth.timing,
        choropleth.order === 'together' ? 1 : parsed.rows.length,
        choropleth.staggerFrames,
        null,
        0,
      ),
    );
  }

  // Badges render a placeholder until their picture arrives, so a missing upload is a warning, not a block.
  const missing = assetReport(input.assets, content).filter(
    (entry) => !entry.asset && !(entry.request.kind === 'flag' || entry.request.kind === 'icon' ? builtInFor(entry.request, content) : false),
  );
  if (missing.length > 0) {
    const names = missing.slice(0, 6).map((entry) => `${entry.request.kind}__${entry.request.slug}`);
    const flagged = missing.filter((entry) =>
      (content.badges ?? []).some((badge) => badge.kind === entry.request.kind && badge.slug === entry.request.slug && badgeFlag(badge, input.assets, content)),
    ).length;
    issues.push(
      asWarning(
        'missing-badge-assets',
        `${missing.length} badge ${missing.length === 1 ? 'picture is' : 'pictures are'} still missing: ${names.join(', ')}${missing.length > 6 ? '…' : ''}.`,
        `Upload files with those names (e.g. portrait__kim-il-sung.jpg) under Badge pictures. Until then ${
          flagged > 0 ? `${flagged === missing.length ? 'each shows' : `${flagged} show`} their country's flag${flagged < missing.length ? ' and the rest their initials' : ''}` : 'each shows its initials'
        }.`,
      ),
    );
  }
  for (const connector of content.connectors ?? []) {
    const ends = (content.badges ?? []).filter((badge) => [connector.from, connector.to].includes(badge.id) || [connector.from, connector.to].includes(badge.slug));
    if (connector.enabled && ends.length < 2) {
      issues.push(asWarning('connector-ends', `A link between "${connector.from}" and "${connector.to}" is missing a badge at one end, so it is not drawn.`));
    }
  }

  const introProblem = timingProblem(animation.intro);
  if (introProblem) issues.push(asError('bad-timing', `The map fade-in: ${introProblem}.`));
  const textProblem = timingProblem(animation.text);
  if (textProblem) issues.push(asError('bad-timing', `The title fade-in: ${textProblem}.`));

  return issues;
}

/** Animation-panel problems shown next to the export controls, like the other modules. */
export function validateMapAnimation(animation: MapAnimation, canvas: CanvasSettings): string[] {
  const problems: string[] = [];
  for (const [label, timing] of [
    ['The map fade-in', animation.intro],
    ['The title fade-in', animation.text],
  ] as const) {
    const problem = timingProblem(timing);
    if (problem) problems.push(`${label}: ${problem}.`);
    else if (timing.startFrame + timing.durationInFrames > canvas.durationInFrames) {
      problems.push(
        `${label} ends on frame ${timing.startFrame + timing.durationInFrames}, past the ${canvas.durationInFrames} frame clip.`,
      );
    }
  }
  return problems;
}
