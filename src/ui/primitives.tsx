import React from 'react';
import { cn } from '../core/utils';

export const PanelSection: React.FC<{
  title: string;
  hint?: string;
  children: React.ReactNode;
}> = ({ title, hint, children }) => (
  <section className="border-b border-[var(--studio-border)] px-5 py-5">
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--studio-ink-muted)]">
        {title}
      </h2>
      {hint ? (
        <span className="text-[10px] uppercase tracking-[0.12em] text-[var(--studio-ink-muted)] opacity-70">
          {hint}
        </span>
      ) : null}
    </div>
    {children}
  </section>
);

export const ProgressBar: React.FC<{ value: number; label?: string }> = ({ value, label }) => {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--studio-border)]">
        <div
          className="h-full rounded-full bg-[var(--studio-accent)] transition-[width] duration-200"
          style={{ width: `${clamped * 100}%` }}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(clamped * 100)}
          aria-label={label ?? 'Render progress'}
        />
      </div>
    </div>
  );
};

export const Notice: React.FC<{
  tone?: 'info' | 'pending' | 'error';
  children: React.ReactNode;
}> = ({ tone = 'info', children }) => (
  <div
    className={cn(
      'rounded-sm border-l-2 py-2 pl-3 pr-2 text-[12px] leading-relaxed',
      tone === 'error'
        ? 'border-[var(--studio-danger)] bg-[var(--studio-surface)] text-[var(--studio-ink)]'
        : tone === 'pending'
          ? 'border-[var(--studio-accent)] bg-[var(--studio-surface)] text-[var(--studio-ink-muted)]'
          : 'border-[var(--studio-border)] bg-[var(--studio-surface)] text-[var(--studio-ink-muted)]',
    )}
  >
    {children}
  </div>
);

export const SegmentedControl = <T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) => (
  <FieldRow label={label}>
    <div className="flex overflow-hidden rounded-sm border border-[var(--studio-border)]">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'flex-1 border-r border-[var(--studio-border)] px-2 py-1.5 text-[12px] transition-colors last:border-r-0',
            value === option.value
              ? 'bg-[var(--studio-ink)] text-[var(--studio-surface)]'
              : 'bg-[var(--studio-surface)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  </FieldRow>
);

export const ToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <label className="flex cursor-pointer items-center justify-between gap-3 py-1.5">
    <span className="text-[12px] text-[var(--studio-ink-muted)]">{label}</span>
    <input
      type="checkbox"
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      className="h-3.5 w-3.5 accent-[var(--studio-accent)]"
    />
  </label>
);

export const TextAreaField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  hint?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLTextAreaElement>;
}> = ({ label, value, onChange, rows = 10, hint, onKeyDown }) => (
  <FieldRow label={label}>
    <textarea
      className={cn(inputClass, 'resize-y font-mono text-[12px] leading-relaxed')}
      rows={rows}
      spellCheck={false}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={onKeyDown}
    />
    {hint ? (
      <span className="mt-1 block text-[11px] leading-relaxed text-[var(--studio-ink-muted)]">
        {hint}
      </span>
    ) : null}
  </FieldRow>
);

export const FieldRow: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <label className="mb-3 block">
    <span className="mb-1.5 block text-[11px] font-medium text-[var(--studio-ink-muted)]">
      {label}
    </span>
    {children}
  </label>
);

export const inputClass =
  'w-full rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2.5 py-1.5 text-[13px] text-[var(--studio-ink)] outline-none transition-colors focus:border-[var(--studio-accent)]';

export const TextField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  monospace?: boolean;
  placeholder?: string;
}> = ({ label, value, onChange, error, monospace, placeholder }) => (
  <FieldRow label={label}>
    <input
      className={cn(inputClass, monospace && 'font-mono text-[12px]')}
      value={value}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(event) => onChange(event.target.value)}
    />
    {error ? <span className="mt-1 block text-[11px] text-[var(--studio-accent)]">{error}</span> : null}
  </FieldRow>
);

export const NumberField: React.FC<{
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
}> = ({ label, value, onChange, min, max, step, hint }) => (
  <FieldRow label={label}>
    <input
      type="number"
      className={cn(inputClass, 'font-mono')}
      value={Number.isFinite(value) ? value : ''}
      min={min}
      max={max}
      step={step ?? 1}
      onChange={(event) => onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
    />
    {hint ? (
      <span className="mt-1 block text-[11px] leading-relaxed text-[var(--studio-ink-muted)]">
        {hint}
      </span>
    ) : null}
  </FieldRow>
);

export const SliderField: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  hint?: string;
  onChange: (value: number) => void;
}> = ({ label, value, min, max, step = 1, suffix = '', hint, onChange }) => (
  <div className="mb-3">
    <div className="mb-1.5 flex items-baseline justify-between gap-3">
      <span className="text-[11px] font-medium text-[var(--studio-ink-muted)]">{label}</span>
      <span className="font-mono text-[11px] text-[var(--studio-ink)]">
        {Number.isFinite(value) ? `${value}${suffix}` : '—'}
      </span>
    </div>
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min}
      onChange={(event) => onChange(Number(event.target.value))}
      className="h-1.5 w-full cursor-ew-resize appearance-none rounded-full bg-[var(--studio-border)] accent-[var(--studio-accent)]"
    />
    {hint ? (
      <span className="mt-1 block text-[11px] leading-relaxed text-[var(--studio-ink-muted)]">
        {hint}
      </span>
    ) : null}
  </div>
);

export const SelectField: React.FC<{
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}> = ({ label, value, options, onChange }) => (
  <FieldRow label={label}>
    <select
      className={cn(inputClass, 'appearance-none')}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  </FieldRow>
);

export const ColorField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
}> = ({ label, value, onChange, error }) => (
  <FieldRow label={label}>
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label={label}
        value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000'}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 w-10 shrink-0 cursor-pointer rounded-sm border border-[var(--studio-border)] bg-[var(--studio-surface)] p-0.5"
      />
      <input
        className={cn(inputClass, 'font-mono text-[12px]')}
        value={value}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
    {error ? <span className="mt-1 block text-[11px] text-[var(--studio-danger)]">{error}</span> : null}
  </FieldRow>
);

export const KeyValue: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="flex items-baseline justify-between gap-4 border-b border-dashed border-[var(--studio-border)] py-2 last:border-b-0">
    <span className="text-[12px] text-[var(--studio-ink-muted)]">{label}</span>
    <span className="font-mono text-[12px] text-[var(--studio-ink)]">{value}</span>
  </div>
);

export const Swatch: React.FC<{ color: string; label: string }> = ({ color, label }) => (
  <div className="flex items-center gap-2">
    <span
      className="h-4 w-4 shrink-0 rounded-full border border-[var(--studio-border)]"
      style={{ backgroundColor: color }}
    />
    <span className="truncate font-mono text-[11px] text-[var(--studio-ink-muted)]">{label}</span>
  </div>
);
