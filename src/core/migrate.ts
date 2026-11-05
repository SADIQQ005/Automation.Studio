import { DEFAULT_BACKGROUND, SCHEMA_VERSION } from './types';
import { defaultMotionPalette } from './motion/defaults';
import {
  TIMELINE_DWELL_RATIO as DEFAULT_DWELL_RATIO,
  TIMELINE_SPEED_DEFAULT as DEFAULT_SPEED,
} from './timeline/timeline';

export type ProjectMigration = (raw: Record<string, unknown>) => Record<string, unknown>;

export type MigrationMap = Record<number, ProjectMigration>;

export type MigrateResult =
  | { ok: true; raw: Record<string, unknown>; migratedFrom: number | null }
  | { ok: false; problem: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const LEGACY_UNDERLINE_PRESET = 'animated-underline';

const upgradePreset = (value: unknown): unknown =>
  value === LEGACY_UNDERLINE_PRESET ? 'fade-in' : value;

export const MIGRATIONS: MigrationMap = {
  1: (raw) => ({
    ...raw,
    schemaVersion: 2,
    background:
      raw.background === undefined || raw.background === null
        ? { ...DEFAULT_BACKGROUND }
        : raw.background,
  }),
  2: (raw) => {
    if (raw.compositionType !== 'text-card' || !isRecord(raw.animation)) {
      return { ...raw, schemaVersion: 3 };
    }
    const animation = raw.animation;
    const nextAnimation: Record<string, unknown> = {
      ...animation,
      preset: upgradePreset(animation.preset),
    };
    if (isRecord(animation.sections)) {
      nextAnimation.sections = Object.fromEntries(
        Object.entries(animation.sections).map(([kind, section]) => [
          kind,
          isRecord(section) ? { ...section, preset: upgradePreset(section.preset) } : section,
        ]),
      );
    }
    return { ...raw, schemaVersion: 3, animation: nextAnimation };
  },
  3: (raw) => {
    if (raw.compositionType !== 'chart' || !isRecord(raw.content)) {
      return { ...raw, schemaVersion: 4 };
    }
    const content = raw.content;
    return {
      ...raw,
      schemaVersion: 4,
      content: {
        ...content,
        barOrientation: content.barOrientation === undefined ? 'vertical' : content.barOrientation,
        annotations: Array.isArray(content.annotations) ? content.annotations : [],
      },
    };
  },
  4: (raw) => {
    if (raw.compositionType !== 'timeline' || !isRecord(raw.animation)) {
      return { ...raw, schemaVersion: 5 };
    }
    const animation = raw.animation;
    return {
      ...raw,
      schemaVersion: 5,
      animation: {
        ...animation,
        dwellRatio:
          typeof animation.dwellRatio === 'number' ? animation.dwellRatio : DEFAULT_DWELL_RATIO,
      },
    };
  },
  5: (raw) => {
    if (raw.compositionType !== 'timeline') {
      return { ...raw, schemaVersion: 6 };
    }
    const content = isRecord(raw.content) ? raw.content : undefined;
    const animation = isRecord(raw.animation) ? raw.animation : undefined;
    const entryIds = content && Array.isArray(content.entries)
      ? content.entries
          .filter(isRecord)
          .map((entry) => entry.id)
          .filter((id): id is string => typeof id === 'string')
      : [];

    const focusEntryId =
      content && typeof content.focusEntryId === 'string' ? content.focusEntryId : null;
    const startEntryId = focusEntryId ?? entryIds[0] ?? null;
    const stopEntryId =
      content && content.direction === 'backward'
        ? (entryIds[0] ?? null)
        : (entryIds[entryIds.length - 1] ?? null);

    const nextContent: Record<string, unknown> | undefined = content
      ? { ...content, startEntryId, stopEntryId }
      : undefined;
    if (nextContent) {
      delete nextContent.focusEntryId;
      delete nextContent.direction;
    }

    const nextAnimation: Record<string, unknown> | undefined = animation
      ? { ...animation }
      : undefined;
    if (nextAnimation && typeof nextAnimation.speed !== 'number') {
      nextAnimation.speed = DEFAULT_SPEED;
    }

    return {
      ...raw,
      schemaVersion: 6,
      ...(nextContent ? { content: nextContent } : {}),
      ...(nextAnimation ? { animation: nextAnimation } : {}),
    };
  },
  6: (raw) => {
    if (raw.compositionType !== 'article') {
      return { ...raw, schemaVersion: 7 };
    }
    const background = isRecord(raw.background) ? raw.background : {};
    return {
      ...raw,
      schemaVersion: 7,
      background: {
        ...background,
        movingTexture: background.movingTexture === undefined ? true : background.movingTexture,
      },
    };
  },
  // Version 8 adds the map composition. Existing projects are unchanged.
  7: (raw) => ({ ...raw, schemaVersion: 8 }),
  // Version 9 adds the vintage composition and video assets. Existing projects are unchanged.
  8: (raw) => ({ ...raw, schemaVersion: 9 }),
  // Version 10 moves untouched motion defaults to the flat infographic look.
  9: (raw) => {
    if (raw.compositionType !== 'motion') return { ...raw, schemaVersion: 10 };
    const content = isRecord(raw.content) ? raw.content : {};
    const palette = isRecord(content.palette) ? content.palette : {};
    const background = isRecord(raw.background) ? raw.background : {};
    const oldDefaultPalette =
      palette.accent === '#C8402B' && palette.ink === '#1E2840' && palette.muted === '#5C6478' &&
      palette.onAccent === '#FFFFFF' && palette.card === '#FFFFFF' && palette.highlight === '#FFDF5E' && palette.pen === '#C8402B';
    const oldDefaultBackground =
      String(background.color ?? '').toUpperCase() === '#FCFBF8' && background.texture === 4 && background.textureStyle === 'film' &&
      background.particles === 0 && background.vignette === 5 && background.glow === 40 && background.ruled === 11 &&
      background.movingTextureOpacity === 30 && background.movingTextureSpeed === 30;
    return {
      ...raw,
      schemaVersion: 10,
      ...(oldDefaultBackground ? {
        background: { ...background, color: '#F1F1EB', texture: 0, particles: 0, vignette: 0, glow: 0, ruled: 0, movingTexture: false, movingTextureOpacity: 0 },
      } : {}),
      ...(oldDefaultPalette ? {
        content: { ...content, palette: defaultMotionPalette() },
      } : {}),
    };
  },
};

export function applyMigrations(
  input: unknown,
  migrations: MigrationMap,
  targetVersion: number,
): MigrateResult {
  if (!isRecord(input)) {
    return { ok: false, problem: 'The file does not contain a project object.' };
  }
  const version = input.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return {
      ok: false,
      problem: 'The file does not declare a valid schemaVersion (an integer of 1 or more).',
    };
  }
  if (version > targetVersion) {
    return {
      ok: false,
      problem: `This project uses schema version ${version}, but this build of the editor reads up to version ${targetVersion}. Open it in a newer version of the editor.`,
    };
  }
  if (version === targetVersion) {
    return { ok: true, raw: input, migratedFrom: null };
  }

  let raw = input;
  let from = version;
  while (from < targetVersion) {
    const migrate = migrations[from];
    if (migrate === undefined) {
      return {
        ok: false,
        problem: `This project uses schema version ${version}, and no migration from version ${from} exists in this build. The file was not changed.`,
      };
    }
    raw = migrate(raw);
    from += 1;
  }
  return { ok: true, raw, migratedFrom: version };
}

export function migrateProjectInput(
  input: unknown,
  migrations: MigrationMap = MIGRATIONS,
): MigrateResult {
  return applyMigrations(input, migrations, SCHEMA_VERSION);
}
