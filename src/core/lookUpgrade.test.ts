import { describe, expect, it } from 'vitest';
import { SAMPLE_MOTION_PROJECT } from './project';
import type { MotionProject } from './types';
import { needsLookUpgrade, upgradeLook } from './lookUpgrade';
import { defaultMotionPalette } from './motion/defaults';

const oldMotion = (): MotionProject => {
  const project = structuredClone(SAMPLE_MOTION_PROJECT) as MotionProject;
  const { ruled: _ruled, margin: _margin, ...background } = project.background;
  return {
    ...project,
    theme: { ...project.theme, id: 'documentary-warm' },
    background: { ...background, color: '#F4F3F0', texture: 10 },
    content: {
      ...project.content,
      palette: { ...project.content.palette, accent: '#D0764B', ink: '#2A2724' },
      echo: { ...project.content.echo, enabled: true },
      story: '0:00 image factory\n0:01 tag "German industry" | below factory',
      elements: [],
      camera: [],
    },
  };
};

describe('moving older work onto the Marginal Notes look', () => {
  it('gives an older motion project the ruled page, new colours and a fresh build of its beats', () => {
    const before = oldMotion();
    expect(needsLookUpgrade(before)).toBe(true);
    const after = upgradeLook(before) as MotionProject;
    expect(after.background.ruled).toBeGreaterThan(0);
    expect(after.background.margin).toBe(false);
    expect(after.background.color).toBe('#FCFBF8');
    expect(after.background.texture).toBe(10);
    expect(after.theme.id).toBe('marginal-notes');
    // The current default motion colours, whatever they are (the flat infographic look since schema 10).
    expect(after.content.palette).toEqual(defaultMotionPalette());
    expect(after.content.echo.enabled).toBe(false);
    expect(after.content.elements.find((element) => element.text === 'German industry')?.textStyle).toBe('highlight');
    expect(needsLookUpgrade(after)).toBe(false);
    expect(upgradeLook(after)).toBe(after);
  });

  it('keeps colours the user chose', () => {
    const before = oldMotion();
    before.background.color = '#101010';
    before.content.palette.accent = '#00FF00';
    const after = upgradeLook(before) as MotionProject;
    expect(after.background.color).toBe('#101010');
    expect(after.content.palette.accent).toBe('#00FF00');
  });
});

describe('the old map sample', () => {
  it('opens cleared, ready for a story', async () => {
    const { SAMPLE_MAP_PROJECT } = await import('./project');
    const { clearMapSample } = await import('./lookUpgrade');
    const cleared = clearMapSample(SAMPLE_MAP_PROJECT) as import('./types').MapProject;
    expect(cleared.content.text.title).toBe('');
    expect(cleared.content.routes).toHaveLength(0);
    expect(cleared.content.camera.keyframes).toHaveLength(0);
  });
});
