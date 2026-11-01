import React, { useState } from 'react';
import { Play, Trash2 } from 'lucide-react';
import { useWorkspace } from '../core/store';
import type { MapProject, MapStory, MapStoryStep } from '../core/types';
import { defaultMapStory } from '../core/map/defaults';
import {
  buildMapStory,
  parseStoryScript,
  storyScriptFromSteps,
  storyStepTarget,
  withoutStoryItems,
} from '../core/map/story';
import { mapAccentsFor } from '../core/map/palettes';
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

const EXAMPLE = `0:00 world
0:04 Germany
0:09 France, Belgium | spread
0:15 Berlin -> Moscow
0:21 Moscow | zoom 5
0:26 Middle East | label: The oil states`;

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
  const [script, setScript] = useState(() => storyScriptFromSteps(story.steps));
  const [problems, setProblems] = useState<string[]>([]);
  const [result, setResult] = useState<string[] | null>(null);
  const [fitLength, setFitLength] = useState(true);
  const fps = project.canvas.fps;
  const accents = mapAccentsFor(project.content.style.paletteId, project.content.style.colors);

  const setStory = (patch: Partial<MapStory>) => updateMapContent({ story: { ...story, ...patch } });
  const setStep = (id: string, patch: Partial<MapStoryStep>) =>
    setStory({ steps: story.steps.map((step) => (step.id === id ? { ...step, ...patch } : step)) });

  const readLines = () => {
    const parsed = parseStoryScript(script);
    setProblems(parsed.problems);
    setResult(null);
    setStory({ steps: parsed.steps });
  };

  const build = (current: MapStory) => {
    const built = buildMapStory(project.content, project.canvas, current);
    applyMapStory({ ...built.content, story: current }, fitLength ? built.suggestedDuration : null);
    const made = [
      `${built.content.camera.keyframes.length} camera keyframes`,
      `${built.content.highlights.filter((item) => item.id.startsWith('story-')).length} highlights`,
      `${built.content.routes.filter((item) => item.id.startsWith('story-')).length} routes`,
      `${built.content.markers.filter((item) => item.id.startsWith('story-')).length} markers`,
    ].join(', ');
    setResult([
      `Built ${made}${fitLength ? `; the clip now runs ${(built.suggestedDuration / fps).toFixed(1)}s` : ''}.`,
      ...(fitLength ? built.warnings.filter((warning) => !warning.startsWith('The last step')) : built.warnings),
    ]);
  };

  const readAndBuild = () => {
    const parsed = parseStoryScript(script);
    setProblems(parsed.problems);
    const next = { ...story, steps: parsed.steps };
    if (parsed.steps.length > 0) build(next);
    else updateMapContent({ story: next });
  };

  return (
    <div>
      <p className="mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        One line per beat of the narration: the time it is said, then what to show. The camera flies to each
        step and its countries fill as it lands. Use <span className="font-mono">-&gt;</span> for a route, a city
        name for a marker, <span className="font-mono">world</span> to pull back. Settings go after a bar:{' '}
        <span className="font-mono">spread</span>, <span className="font-mono">zoom 4</span>,{' '}
        <span className="font-mono">keep camera</span>, <span className="font-mono">no highlight</span>,{' '}
        <span className="font-mono">no labels</span>, <span className="font-mono">label: text</span>,{' '}
        <span className="font-mono">colour 2</span>. Regions such as Europe, Western Africa, Middle East, EU,
        Southeast Asia, Scandinavia or BRICS work too.
      </p>
      <TextAreaField label="Beats" value={script} rows={8} onChange={setScript} />
      {script.trim() === '' ? (
        <button type="button" className="-mt-2 mb-3 text-[11px] text-[var(--studio-accent)] underline decoration-dotted" onClick={() => setScript(EXAMPLE)}>
          Fill in an example
        </button>
      ) : null}
      <div className="mb-3 grid grid-cols-2 gap-2">
        <button type="button" className={button} onClick={readLines}>
          Read the lines
        </button>
        <button type="button" className={cn(button, 'border-[var(--studio-accent)]')} onClick={readAndBuild} disabled={script.trim() === ''}>
          <Play size={13} strokeWidth={2} />
          Read and build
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

      {story.steps.length > 0 ? (
        <>
          <SubHeading>Steps ({story.steps.length})</SubHeading>
          {story.steps.map((step, index) => {
            const color = step.colorIndex !== null
              ? accents.cycle[step.colorIndex % accents.cycle.length]
              : story.colorMode === 'cycle'
                ? accents.cycle[story.steps.slice(0, index).filter((entry) => entry.kind === 'countries' && entry.highlight).length % accents.cycle.length]
                : accents.highlight;
            return (
              <div key={step.id} className="mb-2 rounded-sm border border-[var(--studio-border)] bg-[var(--studio-bg)] p-2.5">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[var(--studio-ink-muted)]">{formatTime(step.at)}</span>
                  {step.kind === 'countries' && step.highlight ? (
                    <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: color }} />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-[var(--studio-ink)]" title={storyStepTarget(step)}>
                    {step.kind === 'world' ? 'Whole world' : storyStepTarget(step)}
                  </span>
                  <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--studio-ink-muted)]">{step.kind === 'countries' ? (step.countryIds.length > 1 ? `${step.countryIds.length} countries` : 'country') : step.kind}</span>
                  <button
                    type="button"
                    aria-label="Remove step"
                    className="text-[var(--studio-ink-muted)] hover:text-[var(--studio-danger)]"
                    onClick={() => setStory({ steps: story.steps.filter((entry) => entry.id !== step.id) })}
                  >
                    <Trash2 size={13} strokeWidth={2} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-x-3">
                  <NumberField label="At (seconds)" value={step.at} min={0} step={0.1} onChange={(at) => setStep(step.id, { at: Math.max(0, finite(at, step.at)) })} />
                  <NumberField
                    label="Zoom (0 = auto)"
                    value={step.zoom ?? 0}
                    min={0}
                    step={0.5}
                    onChange={(zoom) => setStep(step.id, { zoom: zoom > 0 ? finite(zoom, 1) : null })}
                  />
                </div>
                <div className="flex flex-wrap gap-x-4">
                  <ToggleRow label="Camera goes here" checked={step.camera} onChange={(camera) => setStep(step.id, { camera })} />
                  {step.kind === 'countries' || step.kind === 'place' ? (
                    <ToggleRow label={step.kind === 'place' ? 'Marker' : 'Fill'} checked={step.highlight} onChange={(highlight) => setStep(step.id, { highlight })} />
                  ) : null}
                  {step.kind === 'countries' ? (
                    <ToggleRow label="Spread (invasion)" checked={step.reveal === 'spread'} onChange={(spread) => setStep(step.id, { reveal: spread ? 'spread' : 'fade' })} />
                  ) : null}
                  {step.kind !== 'world' ? (
                    <ToggleRow label="Labels" checked={step.showLabels} onChange={(showLabels) => setStep(step.id, { showLabels })} />
                  ) : null}
                </div>
              </div>
            );
          })}
        </>
      ) : null}

      <SubHeading>Pacing</SubHeading>
      <div className="grid grid-cols-2 gap-x-3">
        <NumberField label="Camera travel (s)" value={story.travelSeconds} min={0.1} max={30} step={0.1} onChange={(value) => setStory({ travelSeconds: Math.min(30, Math.max(0.1, finite(value, 1.6))) })} />
        <NumberField label="Fill-in time (s)" value={story.revealSeconds} min={0.05} max={30} step={0.1} onChange={(value) => setStory({ revealSeconds: Math.min(30, Math.max(0.05, finite(value, 0.8))) })} />
      </div>
      <SegmentedControl
        label="Earlier steps"
        value={story.previous}
        options={[
          { value: 'fade', label: 'Fade as the next starts' },
          { value: 'keep', label: 'Stay on (build up)' },
        ]}
        onChange={(previous) => setStory({ previous })}
      />
      <ToggleRow label="Open on the whole world" checked={story.startWide} onChange={(startWide) => setStory({ startWide })} />

      <SubHeading>Look</SubHeading>
      <SegmentedControl
        label="Highlight colours"
        value={story.colorMode}
        options={[
          { value: 'single', label: 'All in the highlight colour' },
          { value: 'cycle', label: 'A different colour each step' },
        ]}
        onChange={(colorMode) => setStory({ colorMode })}
      />
      <div className="mb-3 flex gap-1.5">
        {accents.cycle.map((color, index) => (
          <span key={`${color}-${index}`} title={`colour ${index + 1}`} className="h-4 w-4 rounded-sm border border-[var(--studio-border)]" style={{ background: color }} />
        ))}
      </div>
      <SliderField label="Fade other countries" value={Math.round(story.dimOthers * 100)} min={0} max={100} suffix="%" onChange={(value) => setStory({ dimOthers: value / 100 })} />
      <SliderField label="Space around each area" value={Math.round(story.padding * 100)} min={0} max={200} suffix="%" onChange={(value) => setStory({ padding: value / 100 })} />
      <NumberField label="Zoom for a single city" value={story.placeZoom} min={1} max={30} step={0.5} onChange={(value) => setStory({ placeZoom: Math.max(1, finite(value, 6)) })} />

      <SubHeading>Build</SubHeading>
      <ToggleRow label="Set the clip length from the story" checked={fitLength} onChange={setFitLength} />
      {fitLength ? (
        <NumberField label="Hold after the last step (s)" value={story.endHoldSeconds} min={0} max={60} step={0.5} onChange={(value) => setStory({ endHoldSeconds: Math.max(0, finite(value, 2)) })} />
      ) : null}
      <p className="mb-2 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        Building replaces the camera keyframes and anything an earlier build made. Highlights, routes and markers you
        added yourself are kept. Everything it makes appears in the sections below and can be fine-tuned there.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={cn(button, 'border-[var(--studio-accent)]')} disabled={story.steps.length === 0} onClick={() => build(story)}>
          <Play size={13} strokeWidth={2} />
          Build the animation
        </button>
        <button
          type="button"
          className={button}
          onClick={() => {
            applyMapStory(withoutStoryItems(project.content), null);
            setResult(['Removed everything the story made.']);
          }}
        >
          Remove story items
        </button>
      </div>
    </div>
  );
};
