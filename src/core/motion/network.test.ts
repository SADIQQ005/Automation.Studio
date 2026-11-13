import { describe, expect, it } from 'vitest';
import { SAMPLE_MOTION_PROJECT } from '../project';
import { parseProject } from '../schema';
import type { AssetRef, MotionProject } from '../types';
import { buildMotionStory, currencySign, iconForWords } from './story';

const asset = (name: string): AssetRef => ({ id: `asset-${name}`, kind: 'image', name, relativePath: `embedded/${name}`, mimeType: 'image/png', width: 300, height: 400, dataUrl: 'data:image/png;base64,', bytes: 1 });
const canvas = { width: 1920, height: 1080 };
const defaults = { storyEnter: 'fade' as const, storyEnterSeconds: 0.6 };
const build = (script: string, assets: AssetRef[] = []) => buildMotionStory(script, assets, canvas, defaults);

describe('networks and money beats', () => {
  it('picks a drawing for a badge from its words, or asks for a picture', () => {
    expect(iconForWords('Commercial Bank')).toBe('icon:bank');
    expect(iconForWords('Central Bank of Thailand')).toBe('icon:bank');
    const built = build('0:00 style clean\n0:01 node "George Soros"');
    expect(built.missingPictures).toEqual(['George Soros']);
    const withPhoto = build('0:00 node "George Soros"', [asset('George Soros')]);
    expect(withPhoto.problems).toEqual([]);
    expect(withPhoto.elements[0].grayscale).toBe(1);
  });

  it('reads currency signs from amounts', () => {
    expect(currencySign('¥7 billion')).toBe('¥');
    expect(currencySign('25 billion baht')).toBe('฿');
    expect(currencySign('$1 billion USD')).toBe('$');
    expect(currencySign('Reserves')).toBe('');
  });

  it('puts spokes round a hub, clear of the space below it', () => {
    const built = build('0:00 style clean\n0:00 node "Central bank" | as hub\n0:01 spokes hub 6 | icon bank');
    expect(built.problems).toEqual([]);
    const hub = built.elements.find((element) => element.name === 'hub')!;
    const spokes = built.elements.filter((element) => element.kind === 'node' && element !== hub);
    const wires = built.elements.filter((element) => element.kind === 'wire');
    expect(spokes).toHaveLength(6);
    expect(wires).toHaveLength(6);
    for (const spoke of spokes) {
      const below = spoke.y > hub.y && Math.abs(spoke.x - hub.x) < hub.width;
      expect(below).toBe(false);
    }
  });

  it('sends coins one way, both ways, and from every spoke', () => {
    const one = build('0:00 node "Commercial bank" | as bank\n0:00 node "Central bank" | as cb\n0:02 send bank -> cb "¥7 billion"');
    const wire = one.elements.find((element) => element.kind === 'wire')!;
    expect(wire.token).toBe('¥');
    expect(wire.items?.[0].text).toBe('¥7 billion');
    expect(wire.sends?.[0].back).toBe(false);
    const both = build('0:00 node "Commercial bank" | as bank\n0:00 node "Central bank" | as cb\n0:02 exchange bank <-> cb "¥7 billion" "$1 billion"');
    const lanes = both.elements.filter((element) => element.kind === 'wire');
    expect(lanes).toHaveLength(2);
    expect(lanes[1].token).toBe('$');
    const all = build('0:00 node "Central bank" | as hub\n0:01 spokes hub 4 | icon bank\n0:04 send all -> hub | token $');
    expect(all.problems).toEqual([]);
    const spokeWires = all.elements.filter((element) => element.kind === 'wire');
    expect(spokeWires).toHaveLength(4);
    expect(spokeWires.every((element) => element.sends?.[0].back === true)).toBe(true);
  });

  it('fills a tray with coins and grows it', () => {
    const built = build('0:00 node "Central bank" | as cb\n0:01 tray | below cb | token $ | as reserves\n0:02 deposit reserves 3\n0:03 deposit reserves 4');
    expect(built.problems).toEqual([]);
    const tray = built.elements.find((element) => element.kind === 'tray')!;
    expect(tray.items).toHaveLength(7);
    expect(tray.height).toBeGreaterThan(80);
    expect(built.elements.some((element) => element.kind === 'line' && element.name.includes('stem'))).toBe(true);
  });

  it('builds grids with badges that come off again', () => {
    const built = build('0:00 grid 19 bank | as banks\n0:02-0:05 stamp banks');
    const grid = built.elements[0];
    expect(grid.count).toBe(19);
    expect(grid.stampAt).toBe(2);
    expect(grid.stampUntil).toBe(5);
    expect(grid.stampIcon).toBe('document');
  });

  it('stacks notes behind a building and lifts layers off', () => {
    const built = build('0:00 image government | at 30% 50% | size 400 | as eu\n0:01 stack 9 | behind eu | as fund\n0:03 take fund 4 | at 60% 60% | as loan');
    expect(built.problems).toEqual([]);
    const ids = built.elements.map((element) => element.name);
    // Drawn before the building it stands behind.
    expect(ids.indexOf('fund')).toBeLessThan(ids.indexOf('eu'));
    const fund = built.elements.find((element) => element.name === 'fund')!;
    const loan = built.elements.find((element) => element.name === 'loan')!;
    expect(fund.taken).toBe(4);
    expect(loan.fromId).toBe(fund.id);
    expect(loan.count).toBe(4);
  });

  it('plants a flag on a roof and keeps the corner note through clears', () => {
    const built = build('0:00 corner "Simplified explanation"\n0:00 image bank | at 70% 50% | size 380 | as treasury\n0:01 flag France on treasury\n0:05 clear');
    expect(built.problems).toEqual([]);
    const flag = built.elements.find((element) => element.kind === 'flag')!;
    const treasury = built.elements.find((element) => element.name === 'treasury')!;
    expect(flag.y).toBeLessThan(treasury.y - treasury.height / 3);
    const corner = built.elements.find((element) => element.name === 'corner')!;
    expect(corner.exitAt).toBeNull();
  });

  it('builds projects that pass the schema', () => {
    const built = build('0:00 style clean\n0:00 node "Central bank" | as hub\n0:01 spokes hub 6 | icon bank\n0:02 tray | below hub | as r\n0:03 send all -> hub | token $\n0:04 deposit r 5\n0:05 spotlight hub\n0:06 clear\n0:07 grid 12 bank | as banks\n0:08 stamp banks\n0:09 image government | at 30% 50% | as eu\n0:10 stack 8 | behind eu | as fund\n0:11 take fund 3 | right of fund');
    expect(built.problems).toEqual([]);
    const project = { ...SAMPLE_MOTION_PROJECT, content: { ...SAMPLE_MOTION_PROJECT.content, elements: built.elements, camera: built.camera } } as MotionProject;
    const parsed = parseProject(project);
    expect(parsed.ok).toBe(true);
  });
});
