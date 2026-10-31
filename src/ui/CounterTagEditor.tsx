import React from 'react';
import { useWorkspace } from '../core/store';
import type { CounterEntrance, CounterSeparator, TextCardProject, TextCounterSettings } from '../core/types';
import {
  CONDENSED_FONT_STACK,
  COUNTER_BACKGROUND,
  counterTarget,
  defaultTextCounter,
  formatCounter,
  parseCounterTarget,
} from '../core/text/counter';
import { SANS_FONT_STACK, SERIF_FONT_STACK } from '../core/fonts';
import {
  ColorField,
  Notice,
  NumberField,
  SegmentedControl,
  SelectField,
  SliderField,
  TextField,
  ToggleRow,
} from './primitives';

const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);
const percent = (value: number) => Math.round(value * 100);

const SubHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="mb-2 mt-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--studio-ink-muted)] first:mt-0">
    {children}
  </div>
);

const FONT_CHOICES = [
  { value: SANS_FONT_STACK, label: 'Inter (squeezed by the slider below)' },
  { value: CONDENSED_FONT_STACK, label: 'Condensed poster face (DIN Condensed, Oswald, Bebas… if installed)' },
  { value: SERIF_FONT_STACK, label: 'Source Serif' },
];

const button =
  'rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-[12px] text-[var(--studio-ink)] transition-colors hover:border-[var(--studio-accent)]';

/** Settings for the counter tag text animation: the number, the tag, the shadow and the dashes. */
export const CounterTagPanel: React.FC<{ project: TextCardProject }> = ({ project }) => {
  const { setTextCardAnimation, updateBackground } = useWorkspace();
  const counter = project.animation.counter ?? defaultTextCounter();
  const set = (patch: Partial<TextCounterSettings>) => setTextCardAnimation({ counter: { ...counter, ...patch } });
  const titleNumber = parseCounterTarget(project.content.title);
  const target = counterTarget(project.content.title, counter);

  return (
    <div>
      <SubHeading>The number</SubHeading>
      <ToggleRow label="Count to the number in the title" checked={counter.useTitle} onChange={(useTitle) => set({ useTitle })} />
      {counter.useTitle ? (
        titleNumber ? (
          <p className="-mt-1 mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
            Lands on {formatCounter(titleNumber.value, titleNumber)}. Symbols, commas and decimals are copied from the title.
          </p>
        ) : (
          <Notice tone="error">The title has no number in it. Type the final figure as the title, e.g. $1,000,000,000,000.</Notice>
        )
      ) : (
        <>
          <NumberField label="Count to" value={counter.to} onChange={(to) => set({ to: finite(to, counter.to) })} />
          <div className="grid grid-cols-3 gap-2">
            <TextField label="Before" value={counter.prefix} onChange={(prefix) => set({ prefix: prefix.slice(0, 12) })} />
            <TextField label="After" value={counter.suffix} onChange={(suffix) => set({ suffix: suffix.slice(0, 12) })} />
            <NumberField label="Decimals" value={counter.decimals} min={0} max={6} onChange={(decimals) => set({ decimals: Math.max(0, Math.min(6, Math.round(finite(decimals, 0)))) })} />
          </div>
          <SelectField
            label="Thousands"
            value={counter.separator}
            options={[
              { value: 'comma', label: '1,000,000' },
              { value: 'dot', label: '1.000.000' },
              { value: 'space', label: '1 000 000' },
              { value: 'none', label: '1000000' },
            ]}
            onChange={(separator) => set({ separator: separator as CounterSeparator })}
          />
        </>
      )}
      <NumberField label="Count from" value={counter.from} onChange={(from) => set({ from: finite(from, 0) })} />
      <p className="-mt-1 mb-3 text-[11px] leading-snug text-[var(--studio-ink-muted)]">
        The count runs over the preset's start frame and duration above, with its easing.
      </p>
      <ToggleRow label="Spin the last digits while counting" checked={counter.scramble} onChange={(scramble) => set({ scramble })} />
      <ToggleRow label="Keep counting after it lands" checked={counter.keepCounting} onChange={(keepCounting) => set({ keepCounting })} />
      {counter.keepCounting ? (
        <NumberField
          label={`Added each second (${formatCounter(counter.perSecond, { ...target, prefix: target.prefix, suffix: '' })})`}
          value={counter.perSecond}
          onChange={(perSecond) => set({ perSecond: finite(perSecond, 0) })}
        />
      ) : null}

      <SubHeading>Arrival and position</SubHeading>
      <SelectField
        label="Entrance"
        value={counter.entrance}
        options={[
          { value: 'pop', label: 'Pop (stamped on)' },
          { value: 'slide-up', label: 'Slide up' },
          { value: 'drop', label: 'Drop in' },
          { value: 'fade', label: 'Fade' },
          { value: 'none', label: 'Cut' },
        ]}
        onChange={(entrance) => set({ entrance: entrance as CounterEntrance })}
      />
      <NumberField label="Entrance length (frames)" value={counter.entranceFrames} min={0} onChange={(value) => set({ entranceFrames: Math.max(0, Math.round(finite(value, 0))) })} />
      <SliderField label="Across" value={percent(counter.x)} min={0} max={100} suffix="%" onChange={(value) => set({ x: value / 100 })} />
      <SliderField label="Down" value={percent(counter.y)} min={0} max={100} suffix="%" onChange={(value) => set({ y: value / 100 })} />
      <SliderField label="Tilt" value={counter.tilt} min={-15} max={15} step={0.5} suffix="°" onChange={(tilt) => set({ tilt })} />

      <SubHeading>Type</SubHeading>
      <SelectField label="Typeface" value={counter.fontFamily} options={FONT_CHOICES.some((choice) => choice.value === counter.fontFamily) ? FONT_CHOICES : [...FONT_CHOICES, { value: counter.fontFamily, label: 'Custom' }]} onChange={(fontFamily) => set({ fontFamily })} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Size (px)" value={counter.fontSize} min={8} max={600} onChange={(value) => set({ fontSize: Math.max(8, Math.min(600, finite(value, 132))) })} />
        <NumberField label="Weight" value={counter.fontWeight} min={100} max={900} step={100} onChange={(value) => set({ fontWeight: Math.max(100, Math.min(900, Math.round(finite(value, 700) / 100) * 100)) })} />
      </div>
      <SliderField label="Narrowness" value={percent(counter.squeeze)} min={40} max={120} suffix="%" hint="Below 100% squeezes the digits into a condensed poster look." onChange={(value) => set({ squeeze: value / 100 })} />
      <SliderField label="Letter spacing" value={counter.letterSpacing} min={-10} max={30} step={0.5} suffix="px" onChange={(letterSpacing) => set({ letterSpacing })} />
      <ColorField label="Number colour" value={counter.textColor} onChange={(textColor) => set({ textColor })} />

      <SubHeading>Tag</SubHeading>
      <ColorField label="Tag colour" value={counter.tagColor} onChange={(tagColor) => set({ tagColor })} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Padding sides (px)" value={counter.paddingX} min={0} max={400} onChange={(value) => set({ paddingX: Math.max(0, finite(value, 44)) })} />
        <NumberField label="Padding top/bottom (px)" value={counter.paddingY} min={0} max={400} onChange={(value) => set({ paddingY: Math.max(0, finite(value, 14)) })} />
      </div>
      <ToggleRow label="Tag keeps the final width" checked={counter.fixedWidth} onChange={(fixedWidth) => set({ fixedWidth })} />
      <SliderField label="Printed roughness" value={percent(counter.roughness)} min={0} max={100} suffix="%" hint="Ink speckle and slightly uneven edges on the tag and digits." onChange={(value) => set({ roughness: value / 100 })} />

      <SubHeading>Shadow</SubHeading>
      <ColorField label="Shadow colour" value={counter.shadowColor} onChange={(shadowColor) => set({ shadowColor })} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Offset right (px)" value={counter.shadowOffsetX} min={-200} max={200} onChange={(value) => set({ shadowOffsetX: Math.max(-200, Math.min(200, finite(value, 14))) })} />
        <NumberField label="Offset down (px)" value={counter.shadowOffsetY} min={-200} max={200} onChange={(value) => set({ shadowOffsetY: Math.max(-200, Math.min(200, finite(value, 26))) })} />
      </div>
      <SliderField label="Printed dots" value={percent(counter.stipple)} min={0} max={100} suffix="%" onChange={(value) => set({ stipple: value / 100 })} />
      <ColorField label="Dot colour" value={counter.stippleColor} onChange={(stippleColor) => set({ stippleColor })} />

      <SubHeading>Scattered dashes</SubHeading>
      <ToggleRow label="Show dashes" checked={counter.confetti} onChange={(confetti) => set({ confetti })} />
      {counter.confetti ? (
        <>
          <ColorField label="Dash colour" value={counter.confettiColor} onChange={(confettiColor) => set({ confettiColor })} />
          <SliderField label="How many" value={counter.confettiCount} min={0} max={600} step={5} onChange={(confettiCount) => set({ confettiCount })} />
          <SliderField label="Length" value={counter.confettiLength} min={2} max={120} suffix="px" onChange={(confettiLength) => set({ confettiLength })} />
          <SliderField label="Thickness" value={counter.confettiThickness} min={1} max={30} step={0.5} suffix="px" onChange={(confettiThickness) => set({ confettiThickness })} />
          <SliderField label="Shiver" value={percent(counter.confettiBoil)} min={0} max={100} suffix="%" hint="Hand-drawn jitter, redrawn a few times a second." onChange={(value) => set({ confettiBoil: value / 100 })} />
          <SliderField label="Redraws per second" value={counter.confettiBoilRate} min={0} max={30} onChange={(confettiBoilRate) => set({ confettiBoilRate })} />
          <NumberField label="Pattern (seed)" value={counter.seed} onChange={(value) => set({ seed: Math.round(finite(value, 7)) })} />
        </>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => updateBackground({ color: COUNTER_BACKGROUND })}>
          Use the teal background
        </button>
        <button type="button" className={button} onClick={() => set(defaultTextCounter())}>
          Reset the counter style
        </button>
      </div>
    </div>
  );
};
