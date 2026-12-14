import { describe, expect, it } from 'vitest';
import type { AssetRef } from '../types';
import { buildMotionStory, readTransition, STORY_STYLE_PALETTES } from './story';
import { EDIT_SAMPLES } from './samples';
import { recolorForEdit } from './embeds';

const asset = (name: string): AssetRef => ({ id: `asset-${name}`, kind: 'image', name, relativePath: `embedded/${name}`, mimeType: 'image/png', width: 1920, height: 1080, dataUrl: 'data:image/png;base64,', bytes: 1 });
const canvas = { width: 1920, height: 1080 };
const defaults = { storyEnter: 'fade' as const, storyEnterSeconds: 0.6 };
const assets = [asset('Shenzhen 1980.jpg'), asset('Party official.png'), asset('Dock worker.png')];
const build = (script: string) => buildMotionStory(script, assets, canvas, defaults);

describe('the edit look', () => {
  it('is the default: charcoal, off-white and one green for every mark', () => {
    const built = build('0:00 text "Hello *world*"');
    expect(built.palette?.look).toBe('edit');
    expect(built.background?.color).toBe('#1B1C1E');
    const p = STORY_STYLE_PALETTES.edit;
    expect([p.highlight, p.marker, p.alarm, p.pen, p.accent]).toEqual(Array(5).fill('#00D45A'));
  });
});

describe('shots and cuts', () => {
  it('reads cut words', () => {
    expect(readTransition('dissolve')).toEqual({ kind: 'dissolve', seconds: 0.8, direction: 'left' });
    expect(readTransition('whip right 0.5s')).toEqual({ kind: 'whip', seconds: 0.5, direction: 'right' });
    expect(readTransition('dip to black')?.kind).toBe('dip');
    expect(readTransition('zoom through')?.kind).toBe('zoom');
    expect(readTransition('film burn')?.kind).toBe('burn');
    expect(readTransition('push in')).toBeNull();
  });

  it('hands each shot over to the next with its cut, and varies the moves', () => {
    const built = build('0:00 shot "Shenzhen 1980"\n0:04 shot "Dock worker" | dissolve\n0:08 shot "Party official" | whip left\n0:12 shot "Shenzhen 1980"');
    expect(built.problems).toEqual([]);
    const shots = built.elements.filter((element) => element.kind === 'parallax');
    expect(shots).toHaveLength(4);
    expect(shots[0].exitAt).toBeCloseTo(4.8);
    expect(shots[0].parallax!.outro?.kind).toBe('dissolve');
    expect(shots[1].parallax!.transition?.kind).toBe('dissolve');
    expect(shots[1].exitAt).toBeCloseTo(8.36);
    expect(shots[2].exitAt).toBe(12);
    expect(shots[3].exitAt).toBeNull();
    for (let i = 1; i < shots.length; i += 1) expect(shots[i].parallax!.move).not.toBe(shots[i - 1].parallax!.move);
    // The global texture layer does the grain, so shots carry none of their own.
    expect(shots.every((shot) => !shot.parallax!.grain)).toBe(true);
  });

  it('takes a named move, a focus point and a grade', () => {
    const shot = build('0:00 shot "Dock worker" | punch in | focus 30% 40% | archival').elements[0];
    expect(shot.parallax!.move).toBe('punch-in');
    expect(shot.parallax!.focusX).toBeCloseTo(0.3);
    expect(shot.parallax!.focusY).toBeCloseTo(0.4);
    expect(shot.parallax!.grade).toBe('archival');
  });

  it('clears the last shot\'s words when the next shot cuts in', () => {
    const built = build('0:00 shot "Shenzhen 1980"\n0:01 text "A fishing town"\n0:04 shot "Dock worker" | dissolve');
    const text = built.elements.find((element) => element.kind === 'text')!;
    expect(text.exitAt).toBeCloseTo(4.4);
  });
});

describe('lower thirds and datelines', () => {
  it('fixes them to the frame and lets them go after a few seconds', () => {
    const built = build('0:00 shot "Dock worker"\n0:01 lower "Chen Wei" "Dock worker"\n0:01 dateline "Shenzhen" "1980"');
    const lower = built.elements.find((element) => element.textStyle === 'lower')!;
    const dateline = built.elements.find((element) => element.textStyle === 'dateline')!;
    expect(lower.text).toBe('Chen Wei');
    expect(lower.subtext).toBe('Dock worker');
    expect(lower.pinned).toBe(true);
    expect(lower.exitAt).toBe(6);
    expect(lower.y).toBeGreaterThan(800);
    expect(dateline.subtext).toBe('1980');
    expect(dateline.y).toBeLessThan(200);
  });
});

describe('phase 2: panels, insets, bars, reveals and grades', () => {
  it('reads split screens and collages as shots that hand over like any other', () => {
    const built = build('0:00 shot "Shenzhen 1980"\n0:04 split "Dock worker" "Party official" | wipe left\n0:08 grid "Shenzhen 1980" "Dock worker" "Party official" | iris');
    expect(built.problems).toEqual([]);
    const [first, split, grid] = built.elements;
    expect(split.parallax!.layout).toBe('split');
    expect(split.parallax!.layers).toHaveLength(2);
    expect(split.parallax!.layers.every((layer) => layer.fill)).toBe(true);
    expect(first.exitAt).toBeCloseTo(4.7);
    expect(grid.parallax!.layout).toBe('grid');
    expect(grid.parallax!.layers).toHaveLength(3);
    expect(split.exitAt).toBeCloseTo(8.9);
    expect(readTransition('iris')?.kind).toBe('iris');
    expect(readTransition('blinds')?.kind).toBe('blinds');
  });

  it('keeps the older split and grid drawings when no pictures are quoted', () => {
    const built = build('0:00 grid 6 bank');
    expect(built.elements.some((element) => element.parallax?.layout === 'grid')).toBe(false);
  });

  it('puts an inset over the shot and takes it away at the next cut', () => {
    const built = build('0:00 shot "Shenzhen 1980"\n0:01 inset "Party official" | left\n0:05 shot "Dock worker"');
    const inset = built.elements.find((element) => element.parallax?.layout === 'inset')!;
    expect(inset.parallax!.side).toBe('left');
    expect(inset.pinned).toBe(true);
    expect(inset.exitAt).toBe(5);
    // The second shot hands over from the first shot, not from the inset.
    expect(built.elements[0].exitAt).toBe(5);
  });

  it('closes letterbox bars until they are taken off, through shot cuts, and keeps lower thirds inside them', () => {
    const built = build('0:00 letterbox\n0:00 shot "Shenzhen 1980"\n0:02 lower "Chen Wei" "Dock worker"\n0:04 shot "Dock worker"\n0:09 letterbox off');
    const bars = built.elements.find((element) => element.parallax?.layout === 'letterbox')!;
    expect(bars.parallax!.bars).toBeCloseTo(2.39);
    expect(bars.exitAt).toBe(9);
    const lower = built.elements.find((element) => element.textStyle === 'lower')!;
    expect(lower.y).toBeLessThan(1080 - 170 - 100);
  });

  it('sets the grade for later shots, and reads focus pulls and sweeps', () => {
    const built = build('0:00 grade bleach bypass\n0:00 shot "Shenzhen 1980" | focus pull | sweep\n0:04 shot "Dock worker" | night | defocus');
    const [a, b] = built.elements;
    expect(a.parallax!.grade).toBe('bleach');
    expect(a.parallax!.pull).toBe(true);
    expect(a.parallax!.sweep).toBe(true);
    expect(b.parallax!.grade).toBe('night');
    expect(b.parallax!.defocus).toBe(true);
  });
});

describe('phase 3: maps, charts and timelines as shots', () => {
  const script = [
    '0:00 shot "Shenzhen 1980"',
    '0:04 map | dissolve',
    '0:04.5 > China | names',
    '0:07 > Shenzhen',
    '0:10 chart line "China\'s economy" "trillion US$" 1980=0.19 1990=0.36 2000=1.21 | source "World Bank"',
    '0:16 timeline 1978 "Reform" 1980 "Shenzhen zone" 1992 | stop 1980',
    '0:22 chart bar "Two" "%" "New York"=3/4 Tokyo=5/6 | series "Then" "Now"',
    '0:26 shot "Dock worker"',
  ].join('\n');
  const built = build(script);
  const by = (layout: string) => built.elements.filter((element) => element.parallax?.layout === layout);

  it('reads them without problems and cuts between them like shots', () => {
    expect(built.problems).toEqual([]);
    const [map] = by('map');
    expect(map.parallax!.transition?.kind).toBe('dissolve');
    expect(map.exitAt).toBe(10);
    expect(built.elements[0].exitAt).toBeCloseTo(4.8);
  });

  it('builds the map from its > beats, timed from the map shot, in the edit colours', () => {
    const map = by('map')[0].parallax!.scene as import('../types').MapProject;
    expect(map.content.style.paletteId).toBe('edit-charcoal');
    expect(map.content.style.colors.ocean).toBe('#161718');
    expect(map.content.story!.steps.map((step) => step.at)).toEqual([0.5, 3]);
    expect(map.content.highlights.length).toBeGreaterThan(0);
    expect(map.canvas.durationInFrames).toBe(180);
  });

  it('builds charts from label=value pairs in green', () => {
    const [line, bar] = by('chart').map((element) => element.parallax!.scene as import('../types').ChartProject);
    expect(line.content.chartType).toBe('line');
    expect(line.content.dataset.categories).toEqual(['1980', '1990', '2000']);
    expect(line.content.dataset.series[0].values).toEqual([0.19, 0.36, 1.21]);
    expect(line.content.dataset.unit).toBe('trillion US$');
    expect(line.content.sourceText).toBe('World Bank');
    expect(line.content.look!.colors[0]).toBe('#00D45A');
    expect(line.background.color).toBe('#1B1C1E');
    expect(bar.content.dataset.categories).toEqual(['New York', 'Tokyo']);
    expect(bar.content.dataset.series.map((series) => series.name)).toEqual(['Then', 'Now']);
    expect(bar.content.dataset.series[1].values).toEqual([4, 6]);
  });

  it('builds a timeline of green cards that stops where asked', () => {
    const timeline = by('timeline')[0].parallax!.scene as import('../types').TimelineProject;
    expect(timeline.content.entries.map((entry) => entry.label)).toEqual(['1978', '1980', '1992']);
    expect(timeline.content.entries[0].caption).toBe('Reform');
    expect(timeline.content.stopEntryId).toBe('year-1980');
    expect(timeline.content.poster.card).toBe('#00D45A');
  });

  it('says when a > beat has no map to go to', () => {
    expect(build('0:00 > China').problems[0]).toMatch(/map shot/);
  });
});

describe('phase 4: samples, end and polish', () => {
  const pictures = ['Shenzhen 1980', 'Shekou port', 'Deng Xiaoping', 'Factory floor', 'Shenzhen today', 'Korean border 1950', 'Soldiers advancing', 'Syngman Rhee', 'Kim Il Sung', 'Refugees', 'Harry Truman', 'Photo A', 'Photo B', 'Photo C'].map((name) => asset(`${name}.jpg`));

  it('builds every sample without a problem', () => {
    for (const sample of EDIT_SAMPLES) {
      const built = buildMotionStory(sample.script, pictures, canvas, defaults);
      expect(built.problems).toEqual([]);
      expect(built.endSecond).toBeGreaterThan(40);
    }
  });

  it('cuts the edit at an end beat and dips the last shot to black there', () => {
    const built = build('0:00 shot "Shenzhen 1980"\n0:01 text "Words"\n0:03 end | dip');
    expect(built.endSecond).toBe(3);
    expect(built.lastSecond).toBe(3);
    const [shot, text] = built.elements;
    expect(shot.parallax!.outro?.kind).toBe('dip');
    // Black halfway through the dip lands exactly on the end, and the dip never starts before the shot.
    expect(shot.exitAt! - shot.parallax!.outro!.seconds / 2).toBeCloseTo(3);
    expect(shot.exitAt! - shot.parallax!.outro!.seconds).toBeGreaterThanOrEqual(0);
    expect(text.exitAt).toBeLessThan(3);
  });

  it('centres words placed in the middle of the frame', () => {
    const built = build('0:00 title "Middle" | at 50% 45%\n0:01 title "Side" | at 20% 45%');
    expect(built.elements[0].align).toBe('center');
    expect(built.elements[1].align).not.toBe('center');
  });

  it('turns the map beats\' gold and brown into the atlas colours, and keeps dark labels dark', () => {
    expect(recolorForEdit({ rim: '#D9B44A', fill: '#5a463c', label: { color: '#1A1A1A' }, strike: '#B3261E', keep: '#123456' })).toEqual({ rim: '#5C9A49', fill: '#232427', label: { color: '#1A1A1A' }, strike: '#D8615C', keep: '#123456' });
  });

  it('keeps words out of letterbox bars', () => {
    const built = build('0:00 letterbox\n0:00 shot "Shenzhen 1980"\n0:01 text "Low words" | at 50% 96%');
    const text = built.elements.find((element) => element.kind === 'text')!;
    const bar = (1080 - 1920 / 2.39) / 2;
    expect(text.y).toBeLessThan(1080 - bar);
  });

  it('lets an inset on the left take the place of a lower third', () => {
    const built = build('0:00 shot "Shenzhen 1980"\n0:01 lower "Name" "Role"\n0:03 inset "Dock worker" | left');
    expect(built.elements.find((element) => element.textStyle === 'lower')!.exitAt).toBe(3);
  });
});

describe('article shots', () => {
  const script = [
    '0:00 shot "Shenzhen 1980"',
    '0:04 article "The New York Times" "Russian Says Kremlin Faked \'Terror Attacks\'" | by "Patrick E. Tyler" | date "Feb. 1, 2002" | section "World" | tilt left | dissolve',
    '0:04.5 > Boris A. Berezovsky said he had evidence about the *apartment-house explosions* of 1999.',
    '0:06 > More than 300 people were killed.',
    '0:08 highlight "300 people"',
    '0:12 shot "Dock worker"',
  ].join('\n');
  const built = build(script);
  const article = built.elements.find((element) => element.parallax?.layout === 'article')!;
  const page = article.parallax!.article!;

  it('reads the source, headline, byline, date, section and tilt', () => {
    expect(built.problems).toEqual([]);
    expect(page.source).toBe('The New York Times');
    expect(page.headline).toBe("Russian Says Kremlin Faked 'Terror Attacks'");
    expect(page.byline).toBe('Patrick E. Tyler');
    expect(page.date).toBe('Feb. 1, 2002');
    expect(page.section).toBe('World');
    expect(page.tilt).toBe('left');
    expect(page.paper).toBe(false);
  });

  it('adds > lines as paragraphs and turns *marks* and highlight beats into timed highlights', () => {
    expect(page.paragraphs.map((paragraph) => paragraph.at)).toEqual([0.5, 2]);
    expect(page.paragraphs[0].text).not.toContain('*');
    expect(page.highlights).toEqual([
      { at: 1.7, phrase: 'apartment-house explosions' },
      { at: 4, phrase: '300 people' },
    ]);
  });

  it('cuts like a shot and varies the tilt when none is named', () => {
    expect(article.parallax!.transition?.kind).toBe('dissolve');
    expect(article.exitAt).toBe(12);
    const two = build('0:00 article "A" "One"\n0:04 article "B" "Two"\n0:08 article "C" "Three" | paper').elements;
    expect(new Set(two.map((element) => element.parallax!.article!.tilt)).size).toBe(3);
    expect(two[2].parallax!.article!.paper).toBe(true);
  });

  it('says when a highlight is not in the text', () => {
    expect(build('0:00 article "A" "Headline" "Some words."\n0:02 highlight "missing words"').problems[0]).toMatch(/not in the article/);
  });

  it('still makes a plain highlight text beat when no article is on screen', () => {
    expect(build('0:00 highlight "Words"').elements[0].kind).toBe('text');
  });
});

describe('typed text', () => {
  it('takes serif, bold and one line', () => {
    const typed = build('0:08.3 typed "AROUND FIFTY VEHICLES" | serif | bold | one line | at 50% 84%').elements[0];
    expect(typed.text).toBe('AROUND FIFTY VEHICLES');
    expect(typed.font).toBe('serif');
    expect(typed.fontWeight).toBe(800);
    expect(typed.width).toBeLessThan(1920 * 0.95);
    expect(typed.width).toBeGreaterThan(typed.fontSize * 21 * 0.7);
  });

  it('shrinks a long one-line phrase to fit the frame', () => {
    const typed = build('0:00 typed "A VERY LONG LINE OF WORDS THAT WOULD NEVER FIT ACROSS THE FRAME AT FULL SIZE" | bold | one line').elements[0];
    expect(typed.text).not.toContain('\n');
    expect(typed.width).toBeLessThanOrEqual(1920 * 0.92 + typed.fontSize);
  });
});

describe('map shots with historical borders', () => {
  const geo = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { NAME: 'German Reich' }, geometry: { type: 'Polygon', coordinates: [[[6, 47], [15, 47], [15, 55], [6, 55], [6, 47]]] } }] });

  it('says the borders are missing until they are loaded, then builds the era into the map', async () => {
    const { eraFromGeoJson } = await import('../map/shapes');
    const { editMapSteps, editMapEras } = await import('./story');
    const script = '0:00 map\n0:00.5 > Germany | era 1938';
    const first = build(script);
    expect(first.problems.join(' ')).toMatch(/No borders found/);
    expect(editMapSteps(first.elements).some((step) => step.era === '1938')).toBe(true);
    const era = eraFromGeoJson('world_1938.geojson', geo).era!;
    const second = buildMotionStory(script, assets, canvas, defaults, { eras: [era] });
    expect(second.problems).toEqual([]);
    expect(editMapEras(second.elements).map((entry) => entry.name)).toContain('world_1938');
  });
});

