import { describe, expect, it } from 'vitest';
import { SAMPLE_MOTION_PROJECT } from '../project';
import { parseProject } from '../schema';
import type { AssetRef, MotionProject } from '../types';
import { buildMotionStory } from './story';

const asset = (name: string): AssetRef => ({
  id: `asset-${name}`,
  kind: 'image',
  name,
  relativePath: `embedded/${name}`,
  mimeType: 'image/png',
  width: 300,
  height: 400,
  dataUrl: 'data:image/png;base64,',
  bytes: 1,
});
const canvas = { width: 1920, height: 1080 };
const defaults = { storyEnter: 'fade' as const, storyEnterSeconds: 0.6 };
const build = (script: string, assets: AssetRef[] = []) => buildMotionStory(script, assets, canvas, defaults);

describe('clean explainer style', () => {
  it('sets the clean palette and its paper page', () => {
    const built = build('0:00 style clean');
    expect(built.problems).toEqual([]);
    expect(built.palette?.look).toBe('clean');
    expect(built.background?.color).toBe('#F3EFE6');
    expect(built.background?.grid ?? 0).toBe(0);
    expect(build('0:00 style explainer').palette?.look).toBe('clean');
  });

  it('joins a label box to the drawing under it with a stem', () => {
    const built = build('0:00 style clean\n0:00 image bank | as pboc\n0:01 box "People\'s Bank of China" | above pboc');
    expect(built.problems).toEqual([]);
    const box = built.elements.find((element) => element.textStyle === 'box');
    expect(box?.text).toBe("PEOPLE'S BANK\nOF CHINA");
    const stem = built.elements.find((element) => element.kind === 'line');
    expect(stem?.from.elementId).toBe(box?.id);
    expect(stem?.to.elementId).toBe(built.elements[0].id);
  });

  it('draws a country shape with its name, and a rail that carries a document', () => {
    const built = build('0:00 style clean\n0:00 image bank | as pboc\n0:02 country China\n0:04 link pboc -> china | carry "Government bond"');
    expect(built.problems).toEqual([]);
    const country = built.elements.find((element) => element.kind === 'country');
    expect(country?.countryId).toBe('CHN');
    expect(country?.text).toBe('CHINA');
    const rail = built.elements.find((element) => element.arrowStyle === 'rail');
    expect(rail?.carry).toBe('Government bond');
  });

  it('builds a branch tree whose entries are filled in, ticked and struck through on their own beats', () => {
    const script = [
      '0:00 style clean',
      '0:00 image bank | as reforms',
      '0:01 conditions "Condition 1" "Condition 2" | right of reforms',
      '0:03 fill conditions 2 "Let farmers sell surplus crops"',
      '0:05 check conditions 1',
      '0:06 strike conditions 2',
    ].join('\n');
    const built = build(script);
    expect(built.problems).toEqual([]);
    const tree = built.elements.find((element) => element.kind === 'branches');
    expect(tree?.from.elementId).toBe(built.elements[0].id);
    expect(tree?.items?.[1]).toMatchObject({ placeholder: 'Condition 2', revealAt: 3, strikeAt: 6 });
    expect(tree?.items?.[0].checkAt).toBe(5);
  });

  it('asks for portrait pictures by name and lists the missing ones', () => {
    const built = build('0:00 person "Deng Xiaoping" "1978 – 1989"\n0:01 person "Hu Jintao" "2002 – 2012" | image hu-portrait', [asset('Deng Xiaoping.png')]);
    const cards = built.elements.filter((element) => element.kind === 'person');
    expect(cards[0].assetId).toBe('asset-Deng Xiaoping.png');
    expect(cards[1].assetId).toBeNull();
    expect(built.missingPictures).toEqual(['hu-portrait']);
    // Cards stand in a row across the middle.
    expect(cards[0].y).toBe(cards[1].y);
    expect(cards[0].x).toBeLessThan(cards[1].x);
    expect(cards[0].x + cards[1].x).toBeCloseTo(1920, -1);
  });

  it('crosses out and fades back things on their beats', () => {
    const built = build('0:00 person "Deng Xiaoping" "1978 – 1989"\n0:03 cross deng\n0:04 dim deng', [asset('Deng Xiaoping.png')]);
    expect(built.problems).toEqual([]);
    expect(built.elements[0]).toMatchObject({ crossAt: 3, dimAt: 4 });
  });

  it('types a chain of statements in turn, adding more on later beats, with even line breaks', () => {
    const built = build('0:00 chain "A country that cannot feed itself" "cannot save" | stagger 2\n0:06 add chain "cannot build factories"');
    expect(built.problems).toEqual([]);
    const chain = built.elements.find((element) => element.kind === 'chain');
    expect(chain?.items?.map((item) => item.revealAt)).toEqual([0, 2, 6]);
    expect(chain?.items?.[0].text).toBe('A country that\ncannot feed itself');
  });

  it('makes figures plain dark numbers and tags solid chips in the clean look', () => {
    const built = build('0:00 style clean\n0:00 figure "$156"\n0:01 chip "GDP per person, 1978" | below $156\n0:02 typed "Joined the WTO in 2001"');
    expect(built.problems).toEqual([]);
    expect(built.elements[0]).toMatchObject({ textStyle: 'number', color: '#1E2326' });
    expect(built.elements[1]).toMatchObject({ textStyle: 'tag', enter: 'wipe' });
    expect(built.elements[2]).toMatchObject({ textStyle: 'mono', font: 'mono', enter: 'type' });
  });

  it('keeps projects with the new pieces valid, and older projects unchanged', () => {
    const built = build('0:00 style clean\n0:00 image bank | as pboc\n0:01 conditions "A" "B" | right of pboc\n0:02 person "Deng Xiaoping" "1978 – 1989"\n0:03 chain "x" "y"\n0:04 country China');
    const project: MotionProject = { ...SAMPLE_MOTION_PROJECT, content: { ...SAMPLE_MOTION_PROJECT.content, palette: { ...SAMPLE_MOTION_PROJECT.content.palette, ...built.palette! }, elements: built.elements } };
    const parsed = parseProject(project);
    expect(parsed.ok).toBe(true);
    expect(parseProject(SAMPLE_MOTION_PROJECT).ok).toBe(true);
  });
});
