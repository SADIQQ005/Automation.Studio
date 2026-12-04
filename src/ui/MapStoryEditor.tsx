import React, { useState } from 'react';
import { Play, Trash2 } from 'lucide-react';
import { useWorkspace } from '../core/store';
import type { MapProject, MapStory, MapStoryStep } from '../core/types';
import { clearedMapContent, defaultMapStory } from '../core/map/defaults';
import {
  buildMapStory,
  parseStoryScript,
  storyScriptFromSteps,
  storyStepTarget,
  withoutStoryItems,
} from '../core/map/story';
import { mapAccentsFor } from '../core/map/palettes';
import { loadStoryEras } from '../core/map/eraFiles';
import { cn } from '../core/utils';
import { Notice, NumberField, SegmentedControl, SliderField, TextAreaField, ToggleRow } from './primitives';

const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);

const button =
  'flex items-center justify-center gap-1.5 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)] disabled:opacity-50';

const SubHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="mb-2 mt-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--studio-ink-muted)] first:mt-0">
    {children}
  </div>
);

const EXAMPLE = `0:00 Shenzhen
0:03.2 China
0:06.4 world
0:07.2 Shanghai -> Hamburg
0:08 Shenzhen -> Lagos
0:08.8 Shenzhen -> Sydney`;

const formatTime = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${Number.isInteger(rest) ? rest : rest.toFixed(1)}`;
};

/**
 * Story mode: type the beats of the narration with their times, then build.
 * The build writes camera keyframes and highlights, markers and routes into
 * the sections below, where every one stays editable.
 */
export const MapStoryPanel: React.FC<{ project: MapProject }> = ({ project }) => {
  const { updateMapContent, applyMapStory } = useWorkspace();
  const story: MapStory = project.content.story ?? defaultMapStory();
  const [script, setScript] = useState(() => storyScriptFromSteps(story.steps, story.headlines ?? []));
  const [problems, setProblems] = useState<string[]>([]);
  const [result, setResult] = useState<string[] | null>(null);
  const fps = project.canvas.fps;
  const accents = mapAccentsFor(project.content.style.paletteId, project.content.style.colors);

  const setStory = (patch: Partial<MapStory>) => updateMapContent({ story: { ...story, ...patch } });
  const setStep = (id: string, patch: Partial<MapStoryStep>) =>
    setStory({ steps: story.steps.map((step) => (step.id === id ? { ...step, ...patch } : step)) });

  const build = async (current: MapStory) => {
    // Eras the beats name come straight from the geojson folder the first time they are asked for.
    const eraLoad = await loadStoryEras(current.steps, project.content.eras ?? []);
    const content = eraLoad.eras === (project.content.eras ?? []) ? project.content : { ...project.content, eras: eraLoad.eras };
    const built = buildMapStory(content, project.canvas, current);
    // The clip always follows the story: the length typed in, or one fitted to the beats.
    applyMapStory({ ...built.content, story: current }, built.suggestedDuration);
    const made = [
      built.content.highlights.filter((item) => item.id.startsWith('story-')).length + ' highlights',
      built.content.routes.filter((item) => item.id.startsWith('story-')).length + ' routes',
      built.content.markers.filter((item) => item.id.startsWith('story-')).length + ' markers',
      (built.content.callouts ?? []).filter((item) => item.id.startsWith('story-')).length + ' callouts',
    ].join(', ');
    setResult([
      `Built ${made}; the clip runs ${(built.suggestedDuration / fps).toFixed(1)}s.`,
      ...eraLoad.notes,
      ...built.warnings.filter((warning) => !warning.startsWith('The last step')),
    ]);
  };

  /** Reads the beats and builds in one go. */
  const readAndBuild = () => {
    const parsed = parseStoryScript(script);
    setProblems(parsed.problems);
    const next = { ...story, steps: parsed.steps, headlines: parsed.headlines };
    if (parsed.steps.length > 0 || parsed.headlines.length > 0) void build(next);
    else updateMapContent({ story: next });
  };

  const clearMap = () => {
    const cleared = clearedMapContent(project.content);
    applyMapStory({ ...cleared, story: { ...story, steps: [], headlines: [] } }, null);
    setProblems([]);
    setResult(['The map is clear: no title, highlights, routes, markers or camera moves. Your beats are still in the box.']);
  };

  return (
    <div>
      <p className="mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        Paste the beats: the time it is said, then a country, region, city, a route (<span className="font-mono">Shanghai -&gt; Hamburg</span>) or{' '}
        <span className="font-mono">world</span>. Building clears the map and animates it; the camera, fades and timing are worked out for you.
      </p>
      <details className="mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        <summary className="cursor-pointer font-semibold text-[var(--studio-ink)]">Optional settings after a bar</summary>
        <div className="mt-1.5">
          <span className="font-mono">label: text</span>, <span className="font-mono">zoom 4</span>, <span className="font-mono">spread</span> (fills like an invasion),{' '}
          <span className="font-mono">keep camera</span>, <span className="font-mono">follow</span> (a route the camera flies along),{' '}
          <span className="font-mono">no highlight</span>, <span className="font-mono">names</span> (show country or city names), <span className="font-mono">icon factory</span> (a drawing on a card under a city, or moving along a route; any built-in icon from Motion Graphics), <span className="font-mono">colour 2</span>, <span className="font-mono">flag DE</span> (a 41-country flag card), <span className="font-mono">callout "4.2M" "GDP" "2025"</span> (a figure card), <span className="font-mono">meter 72% "Renewables" | max 100</span> or <span className="font-mono">gauge 63% "Debt"</span> (a bar or ring gauge). A big raised title on its own line:{' '}
          <span className="font-mono">0:08 headline "an entire" "industrial system"</span> (one text for a single heavy line, two for a small coloured line on top; add{' '}
          <span className="font-mono">| until 0:12</span> or <span className="font-mono">| at 50% 30%</span>).
          <span className="mt-1.5 block">
            Badges and links:{' '}
            <span className="font-mono">[PORTRAIT:kim-il-sung] "KIM IL SUNG"</span> (a hexagon photo with a name plate; also{' '}
            <span className="font-mono">[ORG:united-nations]</span>, <span className="font-mono">[FLAG:north-korea]</span>,{' '}
            <span className="font-mono">[ICON:uranium-ore]</span>), followed by <span className="font-mono">at Pyongyang</span> or{' '}
            <span className="font-mono">at 39.8, 125.75</span>, <span className="font-mono">side b</span> (the second side's colour) and{' '}
            <span className="font-mono">pop</span>, <span className="font-mono">draw</span>, <span className="font-mono">drop</span> or{' '}
            <span className="font-mono">flip</span>, and <span className="font-mono">small</span>, <span className="font-mono">large</span> or{' '}
            <span className="font-mono">size 80%</span>; <span className="font-mono">link kim-il-sung -&gt; bill-clinton</span> (solid, documented) or{' '}
            <span className="font-mono">dashed a -&gt; b</span> (reported); <span className="font-mono">site "YONGBYON" at 39.8, 125.75</span> (a star and
            a plain label); <span className="font-mono">pulse</span> or <span className="font-mono">burst</span> (a dashed ring at the place, or <span className="font-mono">burst at 28.8, 64.95</span>);{' '}
            <span className="font-mono">plate "CHINA"</span> (a large black plate). Pictures are found by name under Badge pictures; each beat's badges
            move differently from the one before. What a beat adds stays while the story is on that subject (a move next door keeps it in frame,
            smaller), and is replaced when a later beat there brings its own; <span className="font-mono">clear</span> clears it,{' '}
            <span className="font-mono">keep previous</span> stacks the new badges with it.
          </span>
          <span className="mt-1.5 block">
            Military and history: <span className="font-mono">Normandy -&gt; Caen -&gt; Paris</span> (a route through stops) with{' '}
            <span className="font-mono">| advance</span> or <span className="font-mono">| retreat</span> (a broad army arrow);{' '}
            <span className="font-mono">area "OCCUPIED" 51,2.4; 49.7,-1.9; 47.2,6.1 hatched</span>,{' '}
            <span className="font-mono">box 38.6,124 to 37.4,129.6 "DMZ"</span>, <span className="font-mono">line "FRONT" 49.3,-1.2; 49.1,-0.4 dashed</span>,{' '}
            <span className="font-mono">parallel 38</span> (or <span className="font-mono">parallel 17 from 105 to 108</span>);{' '}
            <span className="font-mono">range 50 km from Seoul "ARTILLERY RANGE"</span> (a true-distance ring; miles and nm work);{' '}
            <span className="font-mono">measure Taipei -&gt; Xiamen</span> (labelled with the distance, or <span className="font-mono">no label</span>);{' '}
            <span className="font-mono">era 1938</span> / <span className="font-mono">era off</span> (that year's borders, loaded from the geojson folder; 1939 uses 1938's) and{' '}
            <span className="font-mono">historic "German Reich" hatched</span> (fills one of that era's countries).{' '}
            Invasions: <span className="font-mono">Berlin -&gt; Poznan 52.41, 16.93 -&gt; Warsaw | invade | icon tanks</span> (the colour pushes in
            along the stops with the units just behind the front; another beat invading the same country carries the front on; add{' '}
            <span className="font-mono">for 8s</span> to set how long it takes, and later beats wait until it has finished);{' '}
            <span className="font-mono">Poland | spread from Germany</span> (pours in from that side; without "from" it comes from where the story
            just was). Strikes: <span className="font-mono">Pyongyang -&gt; Tokyo | strike</span> (a missile on a high arc, then the flash,
            shockwave and scorch). Weapons and vehicles (<span className="font-mono">[ICON:tank]</span>, fighter jet, warship, missile…) stand on
            the map without a hexagon; add <span className="font-mono">hex</span> to keep one, or <span className="font-mono">bare</span> to drop it
            from any icon. Icons include tank, warship,
            aircraft carrier, submarine, fighter jet, helicopter, drone, artillery, missile, nuclear bomb, radiation, soldier, troops, paratrooper,
            bunker, radar and satellite.
          </span>
          The map shows no text
          unless you ask for it with a label or names. Regions such as
          Europe, Western Africa, Middle East, EU, Southeast Asia, Scandinavia or BRICS work too.
        </div>
      </details>
      <TextAreaField label="Beats" value={script} rows={8} onChange={setScript} />
      {script.trim() === '' ? (
        <button type="button" className="-mt-2 mb-3 text-[11px] text-[var(--studio-accent)] underline decoration-dotted" onClick={() => setScript(EXAMPLE)}>
          Fill in an example
        </button>
      ) : null}
      <NumberField
        label="Clip length in seconds (0 = fit to the beats)"
        value={story.clipSeconds ?? 0}
        min={0}
        step={0.1}
        onChange={(value) => setStory({ clipSeconds: value > 0 ? Math.round(finite(value, 0) * 10) / 10 : null })}
      />
      <div className="mb-3 grid grid-cols-[1fr_auto] gap-2">
        <button type="button" className={cn(button, 'border-[var(--studio-accent)]')} onClick={readAndBuild} disabled={script.trim() === ''}>
          <Play size={13} strokeWidth={2} />
          Build the animation
        </button>
        <button type="button" className={button} onClick={clearMap}>
          Clear the map
        </button>
      </div>
      {problems.length > 0 ? (
        <Notice tone="error">
          {problems.map((problem) => (
            <div key={problem}>{problem}</div>
          ))}
        </Notice>
      ) : null}
      {result ? (
        <Notice tone="info">
          {result.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </Notice>
      ) : null}

      <details className="mt-2">
        <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink-muted)]">Fine-tune (optional)</summary>
        <div className="mt-2">
          <SegmentedControl
            label="Earlier steps"
            value={story.previous}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'fade', label: 'Fade' },
              { value: 'keep', label: 'Build up' },
            ]}
            onChange={(previous) => setStory({ previous })}
          />
          <p className="-mt-1 mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
            Auto keeps what is still in view (zooming out, pulling back to the world, drawing routes) and fades it when the camera moves somewhere else.
          </p>
          <ToggleRow label="Clear everything else on the map when building" checked={story.replaceAll} onChange={(replaceAll) => setStory({ replaceAll })} />
          <ToggleRow label="Open on the whole world" checked={story.startWide} onChange={(startWide) => setStory({ startWide })} />
          <SegmentedControl
            label="Highlight colours"
            value={story.colorMode}
            options={[
              { value: 'single', label: 'One colour' },
              { value: 'cycle', label: 'A new colour each step' },
            ]}
            onChange={(colorMode) => setStory({ colorMode })}
          />
          <div className="grid grid-cols-2 gap-x-3">
            <NumberField label="Camera travel (s)" value={story.travelSeconds} min={0.1} max={30} step={0.1} onChange={(value) => setStory({ travelSeconds: Math.min(30, Math.max(0.1, finite(value, 1.6))) })} />
            <NumberField label="Fill-in time (s)" value={story.revealSeconds} min={0.05} max={30} step={0.1} onChange={(value) => setStory({ revealSeconds: Math.min(30, Math.max(0.05, finite(value, 0.8))) })} />
            <NumberField label="Zoom for a single city" value={story.placeZoom} min={1} max={30} step={0.5} onChange={(value) => setStory({ placeZoom: Math.max(1, finite(value, 6)) })} />
            <NumberField label="Hold at the end (s)" value={story.endHoldSeconds} min={0} max={60} step={0.5} onChange={(value) => setStory({ endHoldSeconds: Math.max(0, finite(value, 2)) })} />
          </div>
          <SliderField label="Fade other countries" value={Math.round(story.dimOthers * 100)} min={0} max={100} suffix="%" onChange={(value) => setStory({ dimOthers: value / 100 })} />
          <SliderField label="Space around each area" value={Math.round(story.padding * 100)} min={0} max={200} suffix="%" onChange={(value) => setStory({ padding: value / 100 })} />
          <SliderField
            label="Badge size"
            value={Math.round((story.badgeScale ?? 1) * 100)}
            min={40}
            max={200}
            step={5}
            suffix="%"
            hint="All badges at once; a beat can still say small, large or size 80% on one badge. Build again to apply."
            onChange={(value) => setStory({ badgeScale: value / 100 })}
          />
          <ToggleRow
            label="Name what each beat shows (countries, cities, route stops)"
            checked={story.labelBeats !== false}
            onChange={(labelBeats) => setStory({ labelBeats })}
          />
          <ToggleRow
            label="Shrink badges when a beat has three or more"
            checked={story.badgeCrowdShrink !== false}
            onChange={(badgeCrowdShrink) => setStory({ badgeCrowdShrink })}
          />
          <p className="mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">Change any of these, then build again.</p>

          {story.steps.length > 0 ? (
            <>
              <SubHeading>Steps ({story.steps.length})</SubHeading>
              {story.steps.map((step, index) => {
                const color =
                  step.colorIndex !== null
                    ? accents.cycle[step.colorIndex % accents.cycle.length]
                    : story.colorMode === 'cycle'
                      ? accents.cycle[story.steps.slice(0, index).filter((entry) => entry.kind === 'countries' && entry.highlight).length % accents.cycle.length]
                      : accents.highlight;
                return (
                  <div key={step.id} className="mb-2 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-2.5">
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="font-mono text-[11px] text-[var(--studio-ink-muted)]">{formatTime(step.at)}</span>
                      {step.kind === 'countries' && step.highlight ? <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: color }} /> : null}
                      <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-[var(--studio-ink)]" title={storyStepTarget(step)}>
                        {step.kind === 'world' ? 'Whole world' : storyStepTarget(step)}
                      </span>
                      <button
                        type="button"
                        aria-label="Remove step"
                        className="text-[var(--studio-ink-muted)] hover:text-[var(--studio-danger)]"
                        onClick={() => setStory({ steps: story.steps.filter((entry) => entry.id !== step.id) })}
                      >
                        <Trash2 size={13} strokeWidth={2} />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-x-4">
                      <ToggleRow label="Camera goes here" checked={step.camera} onChange={(camera) => setStep(step.id, { camera })} />
                      {step.kind === 'countries' ? (
                        <ToggleRow label="Spread" checked={step.reveal === 'spread'} onChange={(spread) => setStep(step.id, { reveal: spread ? 'spread' : 'fade' })} />
                      ) : null}
                    </div>
                  </div>
                );
              })}
              <button type="button" className={cn(button, 'w-full')} onClick={() => void build(story)}>
                <Play size={13} strokeWidth={2} />
                Build with these steps
              </button>
            </>
          ) : null}
          <button
            type="button"
            className="mt-2 text-[11px] text-[var(--studio-ink-muted)] underline decoration-dotted"
            onClick={() => {
              applyMapStory(withoutStoryItems(project.content), null);
              setResult(['Removed everything the story made.']);
            }}
          >
            Remove only what the story made
          </button>
        </div>
      </details>
    </div>
  );
};
