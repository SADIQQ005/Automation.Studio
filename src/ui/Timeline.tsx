import React, { useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type { PlayerRef } from '@remotion/player';
import type { Project } from '../core/types';
import { TEXT_PRESET_OPTIONS } from '../core/text/presets';
import { ANNOTATION_KIND_LABEL, annotationEndFrame } from '../core/article/annotations';
import { cameraKeyframes, picturePresetLabel } from '../core/picture/camera';
import { timelineScrollEnd, timelineScrollFrames } from '../core/timeline/timeline';
import { sortedCameraKeyframes } from '../core/map/geometry';
import { itemEndFrame } from '../core/map/timing';
import { durationInSeconds, formatSeconds, startEndLabel } from '../core/utils';
import { cutWindow } from '../core/matchcut/transition';
import { cardStarts } from '../core/matchcut/words';

interface TimelineProps {
  playerRef: React.RefObject<PlayerRef | null>;
  frame: number;
  playing: boolean;
  project: Project;
}

const PHASE_COLORS: Record<string, string> = {
  entrance: 'var(--studio-accent)',
  reveal: 'var(--studio-ink)',
  emphasis: 'var(--studio-ink-muted)',
};

interface TimelineBar {
  key: string;
  left: number;
  width: number;
  color: string;
  opacity: number;
}

const phaseBars = (project: Project): TimelineBar[] => {
  if (project.compositionType === 'text-card') {
    const { animation } = project;
    const end = animation.startFrame + Math.max(0, animation.durationInFrames);
    return [
      {
        key: 'preset',
        left: animation.startFrame,
        width: Math.max(1, animation.durationInFrames),
        color: 'var(--studio-accent)',
        opacity: 0.8,
      },
      {
        key: 'hold',
        left: end,
        width: Math.max(0, animation.holdFrames),
        color: 'var(--studio-ink)',
        opacity: 0.3,
      },
    ];
  }

  if (project.compositionType === 'picture' || project.compositionType === 'article') {
    const { animation } = project;
    const end = animation.startFrame + Math.max(0, animation.durationInFrames);
    return [
      {
        key: 'move',
        left: animation.startFrame,
        width: Math.max(1, animation.durationInFrames),
        color: 'var(--studio-accent)',
        opacity: 0.8,
      },
      {
        key: 'hold',
        left: end,
        width: Math.max(0, animation.holdFrames),
        color: 'var(--studio-ink)',
        opacity: 0.3,
      },
    ];
  }

  if (project.compositionType === 'timeline') {
    const { animation } = project;
    const scrollFrames = timelineScrollFrames(animation);
    const end = animation.startFrame + scrollFrames;
    return [
      {
        key: 'scroll',
        left: animation.startFrame,
        width: Math.max(1, scrollFrames),
        color: 'var(--studio-accent)',
        opacity: 0.8,
      },
      {
        key: 'hold',
        left: end,
        width: Math.max(0, animation.holdFrames),
        color: 'var(--studio-ink)',
        opacity: 0.3,
      },
    ];
  }

  if (project.compositionType === 'vintage') {
    const { animation } = project;
    const total = project.canvas.durationInFrames;
    return [
      { key: 'fade-in', left: 0, width: Math.max(0, animation.fadeInFrames), color: 'var(--studio-ink)', opacity: 0.35 },
      {
        key: 'picture',
        left: animation.fadeInFrames,
        width: Math.max(1, total - animation.fadeInFrames - animation.fadeOutFrames),
        color: 'var(--studio-accent)',
        opacity: 0.6,
      },
      {
        key: 'fade-out',
        left: Math.max(0, total - animation.fadeOutFrames),
        width: Math.max(0, animation.fadeOutFrames),
        color: 'var(--studio-ink)',
        opacity: 0.35,
      },
    ];
  }

  if (project.compositionType === 'map') {
    const { animation, content } = project;
    const keyframes = sortedCameraKeyframes(content.camera);
    const bars: TimelineBar[] = [];
    if (animation.intro.durationInFrames > 0) {
      bars.push({
        key: 'intro',
        left: animation.intro.startFrame,
        width: animation.intro.durationInFrames,
        color: 'var(--studio-ink)',
        opacity: 0.3,
      });
    }
    if (content.camera.enabled && keyframes.length > 1) {
      const first = keyframes[0].frame;
      const last = keyframes[keyframes.length - 1].frame;
      bars.push({
        key: 'camera',
        left: first,
        width: Math.max(1, last - first),
        color: 'var(--studio-accent)',
        opacity: 0.45,
      });
    }
    const itemBar = (key: string, start: number, end: number) =>
      bars.push({
        key,
        left: start,
        width: Math.max(1, end - start),
        color: 'var(--studio-accent)',
        opacity: 0.85,
      });
    content.highlights.forEach((item) => {
      if (!item.enabled) return;
      itemBar(
        `hl-${item.id}`,
        item.timing.startFrame,
        itemEndFrame(item.timing, item.countryIds.length, item.staggerFrames, null, 0),
      );
    });
    content.routes.forEach((item) => {
      if (!item.enabled) return;
      itemBar(`rt-${item.id}`, item.timing.startFrame, item.timing.startFrame + item.timing.durationInFrames);
    });
    content.markers.forEach((item) => {
      if (!item.enabled) return;
      itemBar(`mk-${item.id}`, item.timing.startFrame, item.timing.startFrame + item.timing.durationInFrames);
    });
    if (content.choropleth.enabled) {
      itemBar(
        'choropleth',
        content.choropleth.timing.startFrame,
        content.choropleth.timing.startFrame + content.choropleth.timing.durationInFrames,
      );
    }
    return bars;
  }

  if (project.compositionType === 'motion') {
    const fps = project.canvas.fps;
    return project.content.elements
      .filter((element) => element.enabled)
      .map((element) => ({
        key: element.id,
        left: Math.round(element.enterAt * fps),
        width: Math.max(1, Math.round(((element.exitAt ?? project.canvas.durationInFrames / fps) - element.enterAt) * fps)),
        color: 'var(--studio-accent)',
        opacity: 0.35,
      }));
  }

  if (project.compositionType === 'matchcut' && project.content.mode === 'words') {
    const fps = project.canvas.fps;
    const total = project.canvas.durationInFrames;
    const starts = cardStarts(project.content.words, project.content.transition.ramp, project.content.transition.rampStrength).map((start) =>
      Math.round(start * fps),
    );
    return starts.map((start, index) => {
      const end = index + 1 < starts.length ? starts[index + 1] : total;
      return {
        key: `card-${index}`,
        left: Math.min(start, total),
        width: Math.max(1, Math.min(end, total) - start),
        color: index % 2 === 0 ? 'var(--studio-accent)' : 'var(--studio-ink)',
        opacity: index % 2 === 0 ? 0.6 : 0.35,
      };
    });
  }

  if (project.compositionType === 'matchcut') {
    const fps = project.canvas.fps;
    const total = project.canvas.durationInFrames;
    const win = cutWindow(project.content);
    const start = Math.max(0, Math.round(win.start * fps));
    const end = Math.min(total, Math.round(win.end * fps));
    const cut = Math.round(win.cut * fps);
    return [
      { key: 'shot-a', left: 0, width: Math.max(0, start), color: 'var(--studio-ink)', opacity: 0.3 },
      { key: 'move-in', left: start, width: Math.max(1, cut - start), color: 'var(--studio-accent)', opacity: 0.55 },
      { key: 'move-out', left: cut, width: Math.max(1, end - cut), color: 'var(--studio-accent)', opacity: 0.85 },
      { key: 'shot-b', left: end, width: Math.max(0, total - end), color: 'var(--studio-ink)', opacity: 0.45 },
    ];
  }

  if (project.compositionType === 'screenshot') {
    return [{ key: 'page', left: 0, width: project.canvas.durationInFrames, color: 'var(--studio-accent)', opacity: 0.5 }];
  }

  if (!('entrance' in project.animation)) return [];
  const animation = project.animation;
  return [
    ...(['entrance', 'reveal', 'emphasis'] as const).map((part) => ({
      key: part,
      left: animation[part].startFrame,
      width: Math.max(1, animation[part].durationInFrames),
      color: PHASE_COLORS[part],
      opacity: 0.8,
    })),
    {
      key: 'hold',
      left: animation.emphasis.startFrame + Math.max(0, animation.emphasis.durationInFrames),
      width: Math.max(0, animation.holdFrames),
      color: 'var(--studio-accent)',
      opacity: 0.3,
    },
  ];
};

interface TimelineMark {
  key: string;
  frame: number;
  label: string;
}

const phaseMarks = (project: Project): TimelineMark[] => {
  if (project.compositionType === 'map') {
    return sortedCameraKeyframes(project.content.camera).map((keyframe, index) => ({
      key: `cam-${keyframe.id}`,
      frame: keyframe.frame,
      label: `Camera ${index + 1} · frame ${Math.round(keyframe.frame)} · ${keyframe.zoom.toFixed(1)}× · ${keyframe.lat.toFixed(1)}, ${keyframe.lon.toFixed(1)}`,
    }));
  }
  if (project.compositionType !== 'picture' && project.compositionType !== 'article') return [];
  const keyframes = cameraKeyframes(project.content.camera);
  const marks: TimelineMark[] = keyframes.map((keyframe, index) => {
    const name =
      index === 0
        ? 'Start'
        : index === keyframes.length - 1
          ? 'End'
          : `Keyframe ${index + 1}`;
    return {
      key: `keyframe-${index}`,
      frame: keyframe.frame,
      label: `${name} · frame ${Math.round(keyframe.frame)} · ${keyframe.zoom.toFixed(
        2,
      )}× · focus ${keyframe.focusX.toFixed(2)}, ${keyframe.focusY.toFixed(2)}`,
    };
  });
  if (project.compositionType === 'article') {
    project.content.annotations.forEach((annotation, index) => {
      marks.push({
        key: `annotation-${index}`,
        frame: annotation.timing.startFrame,
        label: `${ANNOTATION_KIND_LABEL[annotation.kind]} ${index + 1} · draws ${
          annotation.timing.startFrame
        }–${annotationEndFrame(annotation)}`,
      });
    });
  }
  return marks;
};

const phaseLabel = (project: Project): string => {
  if (project.compositionType === 'text-card') {
    const { animation } = project;
    const preset = TEXT_PRESET_OPTIONS.find((option) => option.value === animation.preset);
    const from = Math.round(animation.startFrame);
    const to = Math.round(animation.startFrame + Math.max(0, animation.durationInFrames));
    return `${preset?.label ?? animation.preset} ${from}–${to} · Hold ${animation.holdFrames}`;
  }
  if (project.compositionType === 'picture' || project.compositionType === 'article') {
    const { animation } = project;
    const from = Math.round(animation.startFrame);
    const to = Math.round(animation.startFrame + Math.max(0, animation.durationInFrames));
    const keyframes = cameraKeyframes(project.content.camera).length;
    const base = `${picturePresetLabel(animation.preset)} ${from}–${to} · Hold ${
      animation.holdFrames
    } · ${keyframes} keyframes`;
    if (project.compositionType === 'article') {
      return `${base} · ${project.content.annotations.length} annotations`;
    }
    return base;
  }
  if (project.compositionType === 'timeline') {
    const { animation, content } = project;
    const from = Math.round(animation.startFrame);
    const to = Math.round(timelineScrollEnd(animation));
    const startLabel = content.entries.find((entry) => entry.id === content.startEntryId)?.label;
    const stopLabel = content.entries.find((entry) => entry.id === content.stopEntryId)?.label;
    const years =
      startLabel && stopLabel ? `${startLabel}→${stopLabel}` : `${content.entries.length} years`;
    return `Scroll ${years} · ${from}–${to} · Hold ${animation.holdFrames} · ${
      content.entries.length
    } years`;
  }
  if (project.compositionType === 'vintage') {
    const { content, animation } = project;
    const rate = content.look.filmRate > 0 ? `${content.look.filmRate} fps film` : 'smooth';
    return `${content.sourceKind === 'video' ? 'Video' : 'Still'} · ${content.look.presetId} · ${rate} · fade ${animation.fadeInFrames}/${animation.fadeOutFrames}`;
  }
  if (project.compositionType === 'map') {
    const { content } = project;
    const parts = [
      `${content.camera.keyframes.length} camera keyframes`,
      `${content.highlights.length} highlights`,
      `${content.routes.length} routes`,
      `${content.markers.length} markers`,
    ];
    if (content.choropleth.enabled) parts.push('data map on');
    return parts.join(' · ');
  }
  if (project.compositionType === 'motion') {
    const { content } = project;
    const kinds = new Map<string, number>();
    for (const element of content.elements) kinds.set(element.kind, (kinds.get(element.kind) ?? 0) + 1);
    return [`${content.elements.length} elements`, ...[...kinds.entries()].map(([kind, count]) => `${count} ${kind}`), `${content.camera.length} camera moves`].join(' · ');
  }
  if (project.compositionType === 'matchcut' && project.content.mode === 'words') {
    const { words } = project.content;
    return `Word match cut · “${words.word.trim()}” · ${words.cards} cards over ${words.sequenceSeconds.toFixed(2)}s · ${words.highlightStyle} ${words.highlightColor}`;
  }
  if (project.compositionType === 'matchcut') {
    const { transition, finish } = project.content;
    const ramp = { 'slow-fast': 'slow → fast', 'fast-slow': 'fast → slow', 'slow-fast-slow': 'slow → fast → slow', even: 'even' }[transition.ramp];
    return `${transition.style} · cut at ${transition.cutAt.toFixed(2)}s · ${transition.duration.toFixed(2)}s move · ${ramp} · ${finish.presetId}`;
  }
  if (project.compositionType === 'screenshot') {
    return project.content.cleanedAssetId ? 'Cleaned to white' : project.content.sourceAssetId ? 'Not cleaned yet' : 'No screenshot';
  }
  if (!('entrance' in project.animation)) return '';
  const animation = project.animation;
  return `${startEndLabel('Entrance', animation.entrance)} · ${startEndLabel(
    'Reveal',
    animation.reveal,
  )} · ${startEndLabel('Emphasis', animation.emphasis)} · Hold ${animation.holdFrames}`;
};

export const Timeline: React.FC<TimelineProps> = ({ playerRef, frame, playing, project }) => {
  const canvas = project.canvas;
  const total = canvas.durationInFrames;
  const safeTotal = Math.max(1, total);
  const percent = (value: number) => `${(value / safeTotal) * 100}%`;
  const bars = phaseBars(project);
  const marks = phaseMarks(project);
  const [hoverFrame, setHoverFrame] = useState<number | null>(null);

  const toggle = () => playerRef.current?.toggle();
  const restart = () => playerRef.current?.seekTo(0);
  const seek = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = Number(event.target.value);
    playerRef.current?.seekTo(value);
    setHoverFrame(value);
  };

  const frameAt = (clientX: number, rect: DOMRect): number => {
    const ratio = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
    const value = Math.round(ratio * safeTotal);
    return Math.max(0, Math.min(Math.max(0, total - 1), value));
  };

  const trackHover = (
    event: React.PointerEvent<HTMLDivElement> | React.WheelEvent<HTMLDivElement>,
  ) => {
    setHoverFrame(frameAt(event.clientX, event.currentTarget.getBoundingClientRect()));
  };

  const transportClass =
    'flex h-7 w-7 items-center justify-center rounded-sm border border-[var(--studio-border)] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]';

  return (
    <div className="h-[116px] shrink-0 border-t border-[var(--studio-border)] bg-[var(--studio-surface)] px-5 py-3">
      <div className="mb-2.5 flex items-center gap-3">
        <button type="button" aria-label="Restart" onClick={restart} className={transportClass}>
          <RotateCcw size={13} strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={toggle}
          className={transportClass}
        >
          {playing ? <Pause size={13} strokeWidth={2} /> : <Play size={13} strokeWidth={2} />}
        </button>

        <span className="font-mono text-[11px] text-[var(--studio-ink)]">
          frame {String(frame).padStart(3, '0')} / {total - 1}
        </span>
        <span className="font-mono text-[11px] text-[var(--studio-ink-muted)]">
          {formatSeconds(frame / project.canvas.fps)} / {formatSeconds(durationInSeconds(project.canvas))}
        </span>

        <span className="ml-auto truncate font-mono text-[10px] text-[var(--studio-ink-muted)]">
          {phaseLabel(project)}
        </span>
      </div>

      <div
        className="group relative h-10"
        onPointerMove={trackHover}
        onPointerLeave={() => setHoverFrame(null)}
        onWheel={trackHover}
      >
        <div className="absolute inset-x-0 top-[18px] h-[14px] overflow-hidden rounded-[2px] border border-transparent bg-[var(--studio-bg)] transition-colors group-hover:border-[var(--studio-border)]">
          {bars.map((bar) => (
            <div
              key={bar.key}
              className="absolute top-0 h-full"
              style={{
                left: percent(bar.left),
                width: percent(bar.width),
                backgroundColor: bar.color,
                opacity: bar.opacity,
              }}
            />
          ))}
        </div>

        <div className="absolute inset-x-0 top-0">
          {Array.from({ length: Math.max(0, safeTotal) }, (_, i) => {
            if (i % 10 !== 0) return null;
            if (i > safeTotal - 1) return null;
            return (
              <div
                key={`tick-${i}`}
                className="absolute top-0 h-3 w-[1px] bg-[var(--studio-border)]"
                style={{ left: percent(i) }}
              />
            );
          })}
        </div>

        {marks.map((mark) => (
          <div
            key={mark.key}
            title={mark.label}
            className="pointer-events-none absolute top-[11px] h-[10px] w-[2px] bg-[var(--studio-ink)]"
            style={{ left: percent(mark.frame) }}
          />
        ))}

        <div
          className="pointer-events-none absolute top-[-3px] h-[20px] w-[2px] bg-[var(--studio-accent)]"
          style={{ left: percent(frame) }}
        />

        <input
          type="range"
          min={0}
          max={Math.max(0, total - 1)}
          step={1}
          value={Math.min(frame, Math.max(0, total - 1))}
          onChange={seek}
          onBlur={() => setHoverFrame(null)}
          aria-label="Scrub timeline"
          className="absolute inset-x-0 top-[-4px] h-[22px] w-full cursor-ew-resize appearance-none bg-transparent opacity-0"
        />

        <div className="absolute inset-x-0 bottom-0 flex justify-between font-mono text-[10px] text-[var(--studio-ink-muted)]">
          <span>0</span>
          <span>{total - 1}</span>
        </div>

        {hoverFrame !== null ? (
          <div
            className="pointer-events-none absolute top-full z-10 mt-1 -translate-x-1/2 whitespace-nowrap rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--studio-ink)] shadow-sm"
            style={{ left: `clamp(44px, ${percent(hoverFrame)}, calc(100% - 44px))` }}
          >
            {hoverFrame} · {formatSeconds(hoverFrame / project.canvas.fps)}
          </div>
        ) : null}
      </div>
    </div>
  );
};
