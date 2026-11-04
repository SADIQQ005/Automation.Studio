import React from 'react';
import { Eraser, Film, Scissors, Globe, Image, LineChart, Newspaper, Sparkles, Timer, Type } from 'lucide-react';
import { COMPOSITION_LABEL, MODULE_PHASE } from '../core/types';
import type { CompositionType } from '../core/types';

const MODULE_ICON: Record<CompositionType, React.ElementType> = {
  chart: LineChart,
  'text-card': Type,
  article: Newspaper,
  picture: Image,
  timeline: Timer,
  map: Globe,
  vintage: Film,
  motion: Sparkles,
  screenshot: Eraser,
  matchcut: Scissors,
};

const MODULE_COPY: Record<CompositionType, string> = {
  chart: 'The chart module renders a real composition. If you are seeing this, the project model lost its chart content.',
  'text-card':
    'The text card module renders a real composition. If you are seeing this, the project model lost its text card content.',
  article:
    'Article & Newspaper Studio will import scans and page images, add camera moves, and animate vector annotations over the source document.',
  picture:
    'The picture module renders a real composition. If you are seeing this, the project model lost its still content.',
  timeline:
    'The timeline module renders a real composition. If you are seeing this, the project model lost its timeline content.',
  map: 'The map module renders a real composition. If you are seeing this, the project model lost its map content.',
  vintage: 'The vintage module renders a real composition. If you are seeing this, the project model lost its content.',
  motion: 'The motion graphics module renders a real composition. If you are seeing this, the project model lost its content.',
  screenshot: 'The screenshot module renders a real composition. If you are seeing this, the project model lost its content.',
  matchcut: 'The match cut module renders a real composition. If you are seeing this, the project model lost its content.',
};

const MODULE_PLANNED: Record<CompositionType, boolean> = {
  chart: false,
  'text-card': false,
  article: true,
  picture: false,
  timeline: false,
  map: false,
  vintage: false,
  motion: false,
  screenshot: false,
  matchcut: false,
};

export const ModulePlaceholder: React.FC<{ module: CompositionType }> = ({ module }) => {
  const Icon = MODULE_ICON[module];
  const planned = MODULE_PLANNED[module];
  return (
    <div className="flex h-full flex-col items-center justify-center px-12 text-center">
      <div
        className="mb-5 flex h-12 w-12 items-center justify-center rounded-full border"
        style={{ borderColor: 'var(--studio-border)', color: 'var(--studio-accent)' }}
      >
        <Icon size={20} strokeWidth={1.75} />
      </div>
      <h2 className="text-[22px] font-semibold tracking-tight text-[var(--studio-ink)]">
        {COMPOSITION_LABEL[module]}
      </h2>
      <p className="mt-2 text-[13px] font-medium text-[var(--studio-accent)]">
        {planned
          ? `Not implemented yet — planned for Phase ${MODULE_PHASE[module]}.`
          : 'The project content is missing, so there is nothing to render.'}
      </p>
      <p className="mt-4 max-w-[520px] text-[13px] leading-relaxed text-[var(--studio-ink-muted)]">
        {MODULE_COPY[module]}
      </p>
      {planned ? (
        <p className="mt-5 max-w-[520px] border-t border-dashed border-[var(--studio-border)] pt-4 text-[12px] text-[var(--studio-ink-muted)]">
          No preview is shown for this module because no composition exists yet. Nothing here is
          simulated.
        </p>
      ) : null}
    </div>
  );
};
