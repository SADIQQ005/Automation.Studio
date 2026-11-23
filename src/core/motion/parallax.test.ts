import { describe, expect, it } from 'vitest';
import { SAMPLE_MOTION_PROJECT } from '../project';
import { parseProject } from '../schema';
import type { AssetRef, MotionProject } from '../types';
import { buildMotionStory } from './story';

const asset = (name: string): AssetRef => ({ id: `asset-${name}`, kind: 'image', name, relativePath: `embedded/${name}`, mimeType: 'image/png', width: 900, height: 1100, dataUrl: 'data:image/png;base64,', bytes: 1 });
const canvas = { width: 1920, height: 1080 };
const defaults = { storyEnter: 'fade' as const, storyEnterSeconds: 0.6 };
const assets = [asset('Shenzhen 1980.jpg'), asset('Party official.png'), asset('Dock worker.png')];
const build = (script: string, list: AssetRef[] = assets) => buildMotionStory(script, list, canvas, defaults);

describe('parallax shots', () => {
  it('reads a background and cut-outs, back to front', () => {
    const built = build('0:00-0:08 parallax "Shenzhen 1980" + "Dock worker" left small + "Party official" right near | push in');
    expect(built.problems).toEqual([]);
    const shot = built.elements[0];
    expect(shot.kind).toBe('parallax');
    expect(shot.exitAt).toBe(8);
    const layers = shot.parallax!.layers;
    expect(layers.map((layer) => layer.name)).toEqual(['Shenzhen 1980', 'Dock worker', 'Party official']);
    expect(layers[0].fill).toBe(true);
    expect(layers[1]).toMatchObject({ x: 0.3, height: 0.58, fill: false });
    expect(layers[2]).toMatchObject({ x: 0.7, depth: 2.2 });
    // Further back moves less.
    expect(layers[0].depth).toBeLessThan(layers[1].depth);
  });

  it('takes camera moves, grades, strength, title and caption', () => {
    const built = build('0:00 parallax "Shenzhen 1980" + "Party official" | orbit | grade bw | depth 1.5 | title "Shenzhen, 1980" | caption "A fishing town" | fog | leak | no grain');
    expect(built.problems).toEqual([]);
    expect(built.elements[0].parallax).toMatchObject({ move: 'orbit', grade: 'bw', strength: 1.5, title: 'Shenzhen, 1980', caption: 'A fishing town', fog: true, leak: true, grain: false, dust: true });
  });

  it('drifts a single photo, and pushes in when there are cut-outs', () => {
    expect(build('0:00 parallax "Shenzhen 1980"').elements[0].parallax!.move).toBe('drift');
    expect(build('0:00 parallax "Shenzhen 1980" + "Party official"').elements[0].parallax!.move).toBe('push-in');
  });

  it('keeps "push in" and "rise" working as before on other beats', () => {
    const built = build('0:00 image "Party official" | rise');
    expect(built.problems).toEqual([]);
    expect(built.elements[0].enter).toBe('rise');
  });

  it('names missing pictures and says a cut-out is needed', () => {
    const built = build('0:00 parallax "Beijing 1976" + "Mao Zedong"', []);
    expect(built.missingPictures).toEqual(['Beijing 1976', 'Mao Zedong']);
    expect(built.problems[1]).toContain('cut-out');
  });

  it('builds projects that pass the schema', () => {
    const built = build('0:00-0:06 parallax "Shenzhen 1980" + "Party official" right | pan left | grade warm | title "1980"\n0:06 clear\n0:06.5 parallax "Shenzhen 1980" | rise');
    const project = { ...SAMPLE_MOTION_PROJECT, content: { ...SAMPLE_MOTION_PROJECT.content, elements: built.elements, camera: built.camera } } as MotionProject;
    const parsed = parseProject(project);
    expect(parsed.ok).toBe(true);
    // The shot's layers must survive the schema, not be quietly dropped.
    if (parsed.ok && parsed.project.compositionType === 'motion') {
      const shot = parsed.project.content.elements.find((element) => element.kind === 'parallax');
      expect(shot?.parallax?.layers.length).toBe(2);
      expect(shot?.parallax?.title).toBe('1980');
    }
  });
});

describe('fonts in beats', () => {
  const plain = (script: string) => buildMotionStory(script, [], canvas, defaults);
  it('switches pair from a "fonts" beat onwards', () => {
    const built = plain('0:00 title "Before"\n0:02 fonts impact/poppins\n0:02 title "After"\n0:04 fonts project\n0:04 title "Back"');
    expect(built.problems).toEqual([]);
    const [before, after, back] = built.elements;
    expect(before.fontPair).toBeUndefined();
    expect(after.fontPair).toBe('impact-poppins');
    expect(back.fontPair).toBeUndefined();
  });

  it('sets one face or a pair on a single element', () => {
    const built = plain('0:00 title "One" | font bebas\n0:01 title "Two" | font helvetica/courier');
    expect(built.problems).toEqual([]);
    expect(built.elements[0].fontFace).toBe('bebas-neue');
    expect(built.elements[1].fontPair).toBe('helvetica-courier');
  });

  it('names the choices when a font is unknown', () => {
    const built = plain('0:00 fonts comic sans\n0:01 title "X" | font papyrus');
    expect(built.problems[0]).toContain('impact/poppins');
    expect(built.problems[1]).toContain('Bebas Neue');
  });
});
