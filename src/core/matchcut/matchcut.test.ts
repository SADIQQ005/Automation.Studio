import { describe, expect, it } from 'vitest';
import type { CanvasSettings, MatchCutContent, MatchCutRamp, MatchCutStyle } from '../types';
import { defaultMatchCutContent, MATCH_CUT_PRESETS } from './defaults';
import { anchorPoint, cutWindow, fitRect, matchCutFrameAt, rampAt, rampMidpoint, rampSpeed } from './transition';
import { validateMatchCut } from './validate';
import { cardAt, cardStarts, customMatches, cutBlurAt, focusMask, roughEdge, topicWords, wordCard } from './words';
import { parseProject } from '../schema';
import sample from '../../../samples/projects/sample-matchcut.json';

const canvas: CanvasSettings = { width: 1920, height: 1080, fps: 30, durationInFrames: 150 };
const media = { aWidth: 1920, aHeight: 1080, bWidth: 1600, bHeight: 1200 };
const RAMPS: MatchCutRamp[] = ['slow-fast', 'fast-slow', 'slow-fast-slow', 'even'];

function content(patch: Partial<MatchCutContent['transition']> = {}): MatchCutContent {
  const base = defaultMatchCutContent();
  base.shotA = { ...base.shotA, anchorX: 0.3, anchorY: 0.6, anchorSize: 0.2 };
  base.shotB = { ...base.shotB, anchorX: 0.7, anchorY: 0.35, anchorSize: 0.4 };
  base.transition = { ...base.transition, ...patch };
  return base;
}

/** Where a shot draws its matching point, and how big, for one frame. */
function drawn(state: ReturnType<typeof matchCutFrameAt>['a'], natural: number) {
  return { x: state.origin.x + state.translate.x, y: state.origin.y + state.translate.y, size: natural * state.scale };
}

describe('speed ramps', () => {
  it.each(RAMPS)('%s runs from 0 to 1 and is halfway at its midpoint', (ramp) => {
    expect(rampAt(ramp, 3, 0)).toBeCloseTo(0, 6);
    expect(rampAt(ramp, 3, 1)).toBeCloseTo(1, 6);
    expect(rampAt(ramp, 3, rampMidpoint(ramp, 3))).toBeCloseTo(0.5, 6);
  });

  it('slow → fast starts slow and ends fast; fast → slow is the reverse', () => {
    expect(rampSpeed('slow-fast', 3, 0.05)).toBeLessThan(rampSpeed('slow-fast', 3, 0.95));
    expect(rampSpeed('fast-slow', 3, 0.05)).toBeGreaterThan(rampSpeed('fast-slow', 3, 0.95));
    expect(rampSpeed('slow-fast-slow', 3, 0.5)).toBeGreaterThan(rampSpeed('slow-fast-slow', 3, 0.1));
  });
});

describe('cut window', () => {
  it.each(RAMPS)('places the cut exactly on cutAt for %s', (ramp) => {
    const win = cutWindow(content({ ramp, cutAt: 2.5, duration: 1.2 }));
    expect(win.cut).toBe(2.5);
    expect(win.end - win.start).toBeCloseTo(1.2, 6);
    expect(win.start).toBeLessThan(2.5);
    expect(win.end).toBeGreaterThan(2.5);
  });
});

describe('the match', () => {
  const styles: MatchCutStyle[] = ['zoom', 'spin', 'dissolve', 'iris'];
  it.each(styles)('%s draws both matching things in the same place and size at the cut', (style) => {
    const c = content({ style, ramp: 'slow-fast-slow' });
    const state = matchCutFrameAt(2.5, c, canvas, media);
    const a = drawn(state.a, c.shotA.anchorSize * canvas.height);
    const b = drawn(state.b, c.shotB.anchorSize * canvas.height);
    expect(a.x).toBeCloseTo(b.x, 3);
    expect(a.y).toBeCloseTo(b.y, 3);
    expect(a.size).toBeCloseTo(b.size, 3);
  });

  it('leaves shot A untouched at the start of the move and shot B untouched at its end', () => {
    const c = content({ style: 'zoom' });
    const win = cutWindow(c);
    const atStart = matchCutFrameAt(win.start + 1e-6, c, canvas, media);
    const rectA = fitRect(c.shotA.fit, canvas, media.aWidth, media.aHeight);
    const pa = anchorPoint(c.shotA, rectA);
    const startA = drawn(atStart.a, 1);
    expect(startA.x).toBeCloseTo(pa.x, 1);
    expect(startA.y).toBeCloseTo(pa.y, 1);
    // A has drifted to its full drift by the start of the move, so the move starts from there.
    expect(atStart.a.scale).toBeCloseTo(c.shotA.drift, 3);

    const atEnd = matchCutFrameAt(win.end - 1e-6, c, canvas, media);
    const rectB = fitRect(c.shotB.fit, canvas, media.bWidth, media.bHeight);
    const pb = anchorPoint(c.shotB, rectB);
    const endB = drawn(atEnd.b, 1);
    expect(endB.x).toBeCloseTo(pb.x, 1);
    expect(endB.y).toBeCloseTo(pb.y, 1);
    expect(atEnd.b.scale).toBeCloseTo(1, 3);
  });

  it('shows only A before the cut and only B after it for a zoom', () => {
    const c = content({ style: 'zoom' });
    expect(matchCutFrameAt(1, c, canvas, media).a.visible).toBe(true);
    expect(matchCutFrameAt(1, c, canvas, media).b.visible).toBe(false);
    expect(matchCutFrameAt(4, c, canvas, media).a.visible).toBe(false);
    expect(matchCutFrameAt(4, c, canvas, media).b.visible).toBe(true);
  });

  it('whips A off one side and B in from the other', () => {
    const c = content({ style: 'whip', direction: 'left' });
    const before = matchCutFrameAt(2.45, c, canvas, media);
    const after = matchCutFrameAt(2.55, c, canvas, media);
    expect(before.a.translate.x).toBeLessThan(0);
    expect(after.b.translate.x).toBeGreaterThan(0);
    expect(before.blur.x).toBeGreaterThan(before.blur.y);
    // The strip never leaves the frame empty: at the cut both shots share it.
    const atCut = matchCutFrameAt(2.5, c, canvas, media);
    expect(atCut.a.visible && atCut.b.visible).toBe(true);
    expect(Math.abs(atCut.a.translate.x - atCut.b.translate.x)).toBeCloseTo(canvas.width, 3);
  });

  it('only blurs while moving and flashes on the cut', () => {
    const c = content();
    c.finish = { ...c.finish, motionBlur: 1, flash: 1 };
    expect(matchCutFrameAt(0.5, c, canvas, media).blur.x).toBe(0);
    expect(matchCutFrameAt(2.5, c, canvas, media).blur.x).toBeGreaterThan(5);
    expect(matchCutFrameAt(2.5, c, canvas, media).flash).toBeCloseTo(1, 3);
    expect(matchCutFrameAt(0.5, c, canvas, media).flash).toBeLessThan(0.01);
  });
});

describe('validation and files', () => {
  it('warns about empty shots and errors on a cut outside the clip', () => {
    const c = content({ cutAt: 9 });
    const issues = validateMatchCut({ content: c, canvas, assets: [] });
    expect(issues.some((issue) => issue.code === 'shot-A-empty')).toBe(true);
    expect(issues.some((issue) => issue.code === 'cut-outside' && issue.severity === 'error')).toBe(true);
  });

  it('the sample project and every preset parse', () => {
    const parsed = parseProject((sample as { project: unknown }).project);
    expect(parsed.ok).toBe(true);
    for (const preset of MATCH_CUT_PRESETS) {
      const project = { ...(sample as { project: Record<string, unknown> }).project };
      const base = project.content as MatchCutContent;
      const next = { ...project, content: { ...base, transition: { ...base.transition, ...preset.transition, style: preset.style }, finish: preset.finish() } };
      expect(parseProject(next).ok).toBe(true);
    }
  });
});

const SUBJECT_PAIRS = ['The rise of', 'The story of', 'Officials say', 'Many now believe'];
const SUBJECT_ENDS = ['is ', 'has ', 'now ', 'remains ', 'will ', 'grew ', 'faces ', 'became ', 'matters ', 'moved ', 'shows ', 'transformed ', 'divides ', 'could ', 'reached ', 'was ', 'tells ', 'sits '];

describe('word match cut', () => {
  const words = () => {
    const c = defaultMatchCutContent();
    c.mode = 'words';
    c.words = { ...c.words, word: 'China', cards: 8, sequenceSeconds: 4 };
    return c;
  };

  it('spaces the cuts by the ramp: slow → fast gets quicker, fast → slow slower', () => {
    const c = words();
    const gaps = (ramp: MatchCutRamp) => {
      const starts = cardStarts(c.words, ramp, 3);
      return starts.slice(1).map((start, index) => start - starts[index]);
    };
    const speedUp = gaps('slow-fast');
    expect(speedUp[0]).toBeGreaterThan(speedUp[speedUp.length - 1]);
    const slowDown = gaps('fast-slow');
    expect(slowDown[0]).toBeLessThan(slowDown[slowDown.length - 1]);
    const even = gaps('even');
    expect(even[0]).toBeCloseTo(even[even.length - 1], 3);
    expect(cardStarts(c.words, 'even', 3).length).toBe(8);
  });

  it('holds the last card to the end of the clip', () => {
    const c = words();
    const moment = cardAt(4.9, c, 5);
    expect(moment.index).toBe(7);
  });

  it('gives each card its own text but is the same every time for a seed', () => {
    const c = words();
    const first = wordCard(c.words, 0, canvas);
    const second = wordCard(c.words, 1, canvas);
    expect(first.before === second.before && first.after === second.after).toBe(false);
    expect(wordCard(c.words, 3, canvas).before).toBe(wordCard(c.words, 3, canvas).before);
    const reshuffled = wordCard({ ...c.words, seed: 2 }, 3, canvas);
    expect(reshuffled.before === wordCard(c.words, 3, canvas).before).toBe(false);
  });

  it('uses your own lines around the word when they contain it', () => {
    const c = words();
    c.words = { ...c.words, source: 'custom', customText: 'Exports from China doubled.\nNo match here.\nWhy China became the factory.' };
    expect(customMatches(c.words).length).toBe(2);
    const card = wordCard(c.words, 0, canvas);
    expect(card.before.endsWith('Exports from') || card.before.endsWith('Why')).toBe(true);
  });

  it('keeps a dark word readable on a dark page', () => {
    const c = words();
    c.words = { ...c.words, pageTone: 'dark', highlightStyle: 'underline', wordColor: '#111111' };
    expect(wordCard(c.words, 2, canvas).wordColor).toBe('#F4F1EA');
  });

  it('flags an empty word and text that never uses it', () => {
    const c = words();
    c.words = { ...c.words, word: '' };
    expect(validateMatchCut({ content: c, canvas, assets: [] }).some((issue) => issue.code === 'word-empty')).toBe(true);
    const d = words();
    d.words = { ...d.words, source: 'custom', customText: 'nothing relevant at all' };
    expect(validateMatchCut({ content: d, canvas, assets: [] }).some((issue) => issue.code === 'word-not-in-text')).toBe(true);
  });

  it('writes the text around the word as sentences that lead into it and carry on from it', () => {
    const c = words();
    for (let index = 0; index < 6; index += 1) {
      const card = wordCard(c.words, index, canvas);
      // Left of the word: complete sentences, then a capitalised lead-in that runs straight into the word.
      expect(/[.!?] [A-Z][a-z]*( [a-z]+)*,?$/.test(card.before)).toBe(true);
      // The two halves are a matching pair, so the sentence is grammatical.
      const lead = card.before.slice(card.before.search(/[.!?] [A-Z][a-z]*( [a-z]+)*,?$/) + 2);
      expect(SUBJECT_PAIRS.includes(lead) ? SUBJECT_ENDS.some((end) => card.after.startsWith(end)) : true).toBe(true);
      // Right of the word: a lower-case continuation that finishes its sentence.
      expect(/^[a-z][^.]*\./.test(card.after)).toBe(true);
      // The lines around it are sentences on the subject, some naming the word itself.
      expect(card.above.every((line) => /\./.test(line.text))).toBe(true);
    }
    const mentions = Array.from({ length: 6 }, (_, index) => wordCard(c.words, index, canvas))
      .flatMap((card) => [...card.above, ...card.below])
      .filter((line) => line.text.includes('China')).length;
    expect(mentions).toBeGreaterThan(0);
  });

  it('talks about your related words when you give them', () => {
    const c = words();
    c.words = { ...c.words, relatedWords: 'Shenzhen, yuan, factories' };
    expect(topicWords(c.words)).toEqual(['Shenzhen', 'yuan', 'factories']);
    const text = [0, 1, 2].map((index) => wordCard(c.words, index, canvas)).flatMap((card) => card.above.map((line) => line.text)).join(' ');
    expect(/Shenzhen|yuan|factories/.test(text)).toBe(true);
    expect(/supply chains|productivity|infrastructure/.test(text)).toBe(false);
  });

  it('keeps the word sharp inside a focus area and blurs around it', () => {
    const c = words();
    c.words = { ...c.words, blur: 8, focusShape: 'spot', focusSize: 0, focusSoftness: 0 };
    const spot = focusMask(c.words, canvas) ?? '';
    expect(spot.startsWith('radial-gradient(')).toBe(true);
    // Even at size 0 the sharp ellipse is at least as wide as the word.
    const width = Number(/radial-gradient\(([\d.]+)px/.exec(spot)?.[1]);
    expect(width * 2).toBeGreaterThan(c.words.wordSize * 0.62 * 'China'.length);
    const line = focusMask({ ...c.words, focusShape: 'line' }, canvas) ?? '';
    expect(line.startsWith('linear-gradient(to bottom')).toBe(true);
    expect(focusMask({ ...c.words, blur: 0 }, canvas)).toBe(null);
    // A bigger sharp area grows the ellipse.
    const big = focusMask({ ...c.words, focusSize: 0.8 }, canvas) ?? '';
    expect(Number(/radial-gradient\(([\d.]+)px/.exec(big)?.[1])).toBeGreaterThan(width);
  });

  it('bursts blur on each cut and settles quickly', () => {
    const c = words();
    c.words = { ...c.words, cutBlur: 1 };
    expect(cutBlurAt(c.words, { index: 0, since: 0, length: 1 })).toBe(0);
    expect(cutBlurAt(c.words, { index: 2, since: 0, length: 1 })).toBeGreaterThan(10);
    expect(cutBlurAt(c.words, { index: 2, since: 0.3, length: 1 })).toBeLessThan(0.2);
  });

  it('roughens the highlight edge, and boils it every few frames', () => {
    const c = words();
    c.words = { ...c.words, roughness: 0.8, boil: true };
    const a = roughEdge(c.words, 2, 0);
    expect(a.scale).toBeGreaterThan(5);
    expect(roughEdge(c.words, 2, 1).seed).toBe(a.seed);
    expect(roughEdge(c.words, 2, 3).seed === a.seed).toBe(false);
    expect(roughEdge({ ...c.words, boil: false }, 2, 9).seed).toBe(roughEdge({ ...c.words, boil: false }, 2, 0).seed);
    expect(roughEdge({ ...c.words, roughness: 0 }, 2, 0).scale).toBe(0);
  });
});
