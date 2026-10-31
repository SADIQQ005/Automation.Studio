import { describe, expect, it } from 'vitest';
import { applyMigrations, migrateProjectInput, type MigrationMap } from './migrate';
import { SCHEMA_VERSION } from './types';

const validProjectLike = { schemaVersion: 1, compositionType: 'chart', name: 'Test' };

describe('migrateProjectInput', () => {
  it('rejects non-object input', () => {
    for (const input of [null, undefined, 42, 'project', [1, 2]]) {
      const result = migrateProjectInput(input);
      expect(result.ok).toBe(false);
    }
  });

  it('rejects a missing or invalid schemaVersion', () => {
    for (const input of [{}, { schemaVersion: 0 }, { schemaVersion: 1.5 }, { schemaVersion: '1' }]) {
      const result = migrateProjectInput(input);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.problem).toContain('schemaVersion');
    }
  });

  it('passes a current-version file through unchanged with no migration', () => {
    const current = { ...validProjectLike, schemaVersion: SCHEMA_VERSION };
    const result = migrateProjectInput(current);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.raw).toBe(current);
      expect(result.migratedFrom).toBeNull();
    }
  });

  it('refuses a file from a newer schema version instead of downgrading it', () => {
    const result = migrateProjectInput({ ...validProjectLike, schemaVersion: SCHEMA_VERSION + 1 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problem).toContain('newer');
  });

  it('chains the default migrations up to the current schema version', () => {
    const result = migrateProjectInput(validProjectLike);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.migratedFrom).toBe(1);
      expect(result.raw.schemaVersion).toBe(SCHEMA_VERSION);
      expect(result.raw.background).toBeDefined();
    }
  });

  it('rewrites the removed animated-underline preset to fade-in', () => {
    const input = {
      schemaVersion: 2,
      compositionType: 'text-card',
      name: 'Legacy',
      animation: {
        preset: 'animated-underline',
        sections: {
          title: { preset: 'animated-underline' },
          body: { preset: 'slide-in' },
        },
      },
    };
    const result = migrateProjectInput(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.raw.schemaVersion).toBe(SCHEMA_VERSION);
      const animation = result.raw.animation as {
        preset: string;
        sections: Record<string, { preset: string }>;
      };
      expect(animation.preset).toBe('fade-in');
      expect(animation.sections.title.preset).toBe('fade-in');
      expect(animation.sections.body.preset).toBe('slide-in');
    }
  });
});

describe('the version 3 migration', () => {
  it('gives a chart project a bar orientation and an empty annotation list', () => {
    const input = {
      schemaVersion: 3,
      compositionType: 'chart',
      name: 'Legacy chart',
      content: { chartType: 'bar' },
    };
    const result = migrateProjectInput(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.raw.schemaVersion).toBe(SCHEMA_VERSION);
      const content = result.raw.content as {
        barOrientation: string;
        annotations: unknown[];
      };
      expect(content.barOrientation).toBe('vertical');
      expect(content.annotations).toEqual([]);
    }
  });

  it('keeps the bar orientation and the annotations a project already had', () => {
    const input = {
      schemaVersion: 3,
      compositionType: 'chart',
      name: 'Legacy chart',
      content: { barOrientation: 'horizontal', annotations: [{ id: 'a' }] },
    };
    const result = migrateProjectInput(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const content = result.raw.content as {
        barOrientation: string;
        annotations: unknown[];
      };
      expect(content.barOrientation).toBe('horizontal');
      expect(content.annotations).toHaveLength(1);
    }
  });

  it('leaves a project that is not a chart alone apart from the version stamp', () => {
    const input = {
      schemaVersion: 3,
      compositionType: 'picture',
      name: 'Legacy picture',
      content: { assetId: null },
    };
    const result = migrateProjectInput(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.raw.schemaVersion).toBe(SCHEMA_VERSION);
      expect(result.raw.content).toEqual({ assetId: null });
    }
  });
});

describe('the version 4 migration', () => {
  it('gives a timeline project a dwell ratio', () => {
    const input = {
      schemaVersion: 4,
      compositionType: 'timeline',
      name: 'Legacy timeline',
      animation: { startFrame: 12, durationInFrames: 108 },
    };
    const result = migrateProjectInput(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.raw.schemaVersion).toBe(SCHEMA_VERSION);
      const animation = result.raw.animation as { dwellRatio: number; startFrame: number };
      expect(animation.dwellRatio).toBeCloseTo(0.55, 5);
      expect(animation.startFrame).toBe(12);
    }
  });

  it('keeps a dwell ratio a project already had', () => {
    const input = {
      schemaVersion: 4,
      compositionType: 'timeline',
      name: 'Legacy timeline',
      animation: { dwellRatio: 0.2 },
    };
    const result = migrateProjectInput(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const animation = result.raw.animation as { dwellRatio: number };
      expect(animation.dwellRatio).toBeCloseTo(0.2, 5);
    }
  });

  it('leaves a project that is not a timeline alone apart from the version stamp', () => {
    const input = {
      schemaVersion: 4,
      compositionType: 'chart',
      name: 'Legacy chart',
      content: { chartType: 'bar' },
    };
    const result = migrateProjectInput(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.raw.schemaVersion).toBe(SCHEMA_VERSION);
      expect(result.raw.animation).toBeUndefined();
    }
  });
});

describe('the version 5 migration', () => {
  const timelineInput = {
    schemaVersion: 5,
    compositionType: 'timeline',
    name: 'Legacy timeline',
    content: {
      title: 'A timeline',
      subtitle: 'A subtitle',
      entries: [
        { id: 'year-1969', label: '1969' },
        { id: 'year-1981', label: '1981' },
        { id: 'year-2005', label: '2005' },
      ],
      focusEntryId: 'year-1969',
      direction: 'forward',
    },
    animation: { startFrame: 12, durationInFrames: 108 },
  };

  it('turns the focus and the direction into a start and a stop year', () => {
    const result = migrateProjectInput(timelineInput);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.raw.schemaVersion).toBe(SCHEMA_VERSION);
      const content = result.raw.content as Record<string, unknown>;
      expect(content.startEntryId).toBe('year-1969');
      expect(content.stopEntryId).toBe('year-2005');
      expect(content.focusEntryId).toBeUndefined();
      expect(content.direction).toBeUndefined();
    }
  });

  it('stops on the first year when the old project scrolled backwards', () => {
    const result = migrateProjectInput({
      ...timelineInput,
      content: { ...timelineInput.content, focusEntryId: 'year-1981', direction: 'backward' },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      const content = result.raw.content as Record<string, unknown>;
      expect(content.startEntryId).toBe('year-1981');
      expect(content.stopEntryId).toBe('year-1969');
    }
  });

  it('gives a timeline the normal scroll speed', () => {
    const result = migrateProjectInput(timelineInput);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const animation = result.raw.animation as { speed: number; startFrame: number };
      expect(animation.speed).toBe(1);
      expect(animation.startFrame).toBe(12);
    }
  });

  it('keeps a speed a project already had', () => {
    const result = migrateProjectInput({
      ...timelineInput,
      animation: { ...timelineInput.animation, speed: 2 },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      const animation = result.raw.animation as { speed: number };
      expect(animation.speed).toBe(2);
    }
  });

  it('leaves a project that is not a timeline alone apart from the version stamp', () => {
    const input = {
      schemaVersion: 5,
      compositionType: 'chart',
      name: 'Legacy chart',
      content: { chartType: 'bar' },
    };
    const result = migrateProjectInput(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.raw.schemaVersion).toBe(SCHEMA_VERSION);
      expect(result.raw.content).toEqual({ chartType: 'bar' });
    }
  });
});

describe('the version 6 migration', () => {
  const articleInput = {
    schemaVersion: 6,
    compositionType: 'article',
    name: 'Legacy article',
    background: { texture: 20, particles: 12 },
  };

  it('turns the moving background on for an article', () => {
    const result = migrateProjectInput(articleInput);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.raw.schemaVersion).toBe(SCHEMA_VERSION);
      const background = result.raw.background as Record<string, unknown>;
      expect(background.movingTexture).toBe(true);
    }
  });

  it('keeps a moving background the project had already chosen', () => {
    const result = migrateProjectInput({
      ...articleInput,
      background: { texture: 20, movingTexture: false },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      const background = result.raw.background as Record<string, unknown>;
      expect(background.movingTexture).toBe(false);
    }
  });

  it('leaves a project that is not an article alone apart from the version stamp', () => {
    const result = migrateProjectInput({
      schemaVersion: 6,
      compositionType: 'chart',
      name: 'Legacy chart',
      content: { chartType: 'bar' },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.raw.schemaVersion).toBe(SCHEMA_VERSION);
      expect(result.raw.background).toBeUndefined();
    }
  });
});

describe('applyMigrations', () => {
  it('reports a clear error when an old file has no registered migration', () => {
    const result = applyMigrations(validProjectLike, {}, 2);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problem).toContain('version 1');
      expect(result.problem).toContain('no migration');
    }
  });

  it('applies chained migrations in order and stamps the migratedFrom version', () => {
    const migrations: MigrationMap = {
      1: (raw) => ({ ...raw, schemaVersion: 2, step1: true }),
      2: (raw) => ({ ...raw, schemaVersion: 3, step2: true }),
    };
    const result = applyMigrations(validProjectLike, migrations, 3);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.migratedFrom).toBe(1);
      expect(result.raw.schemaVersion).toBe(3);
      expect(result.raw.step1).toBe(true);
      expect(result.raw.step2).toBe(true);
    }
  });

  it('stops with an error when the chain is incomplete partway through', () => {
    const migrations: MigrationMap = { 1: (raw) => ({ ...raw, schemaVersion: 2 }) };
    const result = applyMigrations(validProjectLike, migrations, 3);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problem).toContain('version 2');
  });

  it('leaves the input object untouched when migrations run', () => {
    const input = { ...validProjectLike };
    const migrations: MigrationMap = { 1: (raw) => ({ ...raw, schemaVersion: 2 }) };
    applyMigrations(input, migrations, 2);
    expect(input.schemaVersion).toBe(1);
  });
});
