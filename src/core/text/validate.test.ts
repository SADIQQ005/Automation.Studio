import { describe, expect, it } from 'vitest';
import { presetWarnings, textCardHasErrors, validateTextCard } from './validate';
import type { TextIssue } from './validate';
import { estimateBlockHeight, estimateLines } from './metrics';
import type { CanvasSettings, TextCardContent, TextCardLayout } from '../types';

const canvas: CanvasSettings = { width: 1920, height: 1080, fps: 30, durationInFrames: 150 };

const layout = (overrides: Partial<TextCardLayout> = {}): TextCardLayout => ({
  fontFamily: '"Inter Variable", system-ui, sans-serif',
  fontSize: 48,
  fontWeight: 400,
  textAlign: 'left',
  lineHeight: 1.4,
  letterSpacing: 0,
  maxWidth: 1400,
  offsetX: 160,
  offsetY: 160,
  background: '#F7F5F0',
  accentColor: '#D97736',
  showRules: true,
  cardForm: 'title-subtitle-description',
  ruleStyle: 'accent-and-line',
  highlightOpacity: 0.22,
  ...overrides,
});

const content = (overrides: Partial<TextCardContent> = {}): TextCardContent => ({
  title: 'The Long Road',
  body: 'A short documentary sentence.',
  subtitle: '',
  footnote: 'Source: archive',
  emphasizedPhrases: [],
  ...overrides,
});

const codes = (issues: TextIssue[]): string[] => issues.map((issue) => issue.code);
const has = (issues: TextIssue[], code: string): boolean => codes(issues).includes(code);

const validate = (c = content(), l = layout()) => validateTextCard({ content: c, layout: l, canvas });

describe('validateTextCard happy path', () => {
  it('reports no issues for a small well-formed card', () => {
    expect(validate()).toEqual([]);
  });
});

describe('empty card', () => {
  it('blocks when every text field is blank', () => {
    const issues = validate(
      content({ title: '  ', body: '\n', subtitle: '', footnote: '' }),
    );
    expect(codes(issues)).toEqual(['empty']);
    expect(textCardHasErrors(issues)).toBe(true);
  });

  it('does not block when only the footnote is present', () => {
    const issues = validate(content({ title: '', body: '', footnote: '© archive' }));
    expect(textCardHasErrors(issues)).toBe(false);
  });
});

describe('emphasis phrases', () => {
  it('warns when a phrase never appears in the title or body', () => {
    const issues = validate(content({ emphasizedPhrases: ['missing phrase'] }));
    expect(has(issues, 'phrase-not-found')).toBe(true);
    expect(textCardHasErrors(issues)).toBe(false);
  });

  it('accepts a phrase found in the body in any case', () => {
    const issues = validate(content({ body: 'the New Deal', emphasizedPhrases: ['new deal'] }));
    expect(has(issues, 'phrase-not-found')).toBe(false);
  });

  it('warns about blank phrase lines', () => {
    const issues = validate(content({ emphasizedPhrases: ['ok', '  '] }));
    expect(has(issues, 'phrase-empty')).toBe(true);
  });
});

describe('layout bounds', () => {
  it('warns when the block width reaches the frame width', () => {
    expect(has(validate(content(), layout({ maxWidth: 1920 })), 'max-width-wide')).toBe(true);
  });

  it('blocks when the block is pushed outside the frame', () => {
    const issues = validate(content(), layout({ offsetX: 1920 }));
    expect(has(issues, 'block-outside')).toBe(true);
    expect(textCardHasErrors(issues)).toBe(true);
  });

  it('blocks when the block is pushed off the left edge', () => {
    expect(has(validate(content(), layout({ offsetX: -1400 })), 'block-outside')).toBe(true);
  });

  it('blocks invalid background or accent colours', () => {
    const background = validate(content(), layout({ background: 'red' }));
    expect(has(background, 'color-invalid')).toBe(true);
    expect(textCardHasErrors(background)).toBe(true);
    const accent = validate(content(), layout({ accentColor: '#D97' }));
    expect(has(accent, 'color-invalid')).toBe(true);
  });
});

describe('overflow estimates', () => {
  it('blocks when copy clearly cannot fit the frame', () => {
    const long = content({ title: '', body: 'word '.repeat(700) });
    const issues = validate(long, layout({ showRules: false }));
    expect(has(issues, 'overflow')).toBe(true);
    expect(textCardHasErrors(issues)).toBe(true);
  });

  it('warns when copy is likely to graze the bottom edge', () => {
    const grazing = content({ title: '', body: 'x'.repeat(950) });
    const issues = validate(grazing, layout({ showRules: false }));
    expect(has(issues, 'overflow-likely')).toBe(true);
    expect(has(issues, 'overflow')).toBe(false);
    expect(textCardHasErrors(issues)).toBe(false);
  });

  it('counts wrapped and manual lines', () => {
    expect(estimateLines('x'.repeat(120), 48, 1400)).toBe(3);
    expect(estimateLines('short\nshort', 48, 1400)).toBe(2);
    expect(estimateLines('', 48, 1400)).toBe(1);
  });

  it('grows with font size and shrinks with width', () => {
    const small = estimateBlockHeight(content(), layout());
    const big = estimateBlockHeight(content(), layout({ fontSize: 96 }));
    const narrow = estimateBlockHeight(content(), layout({ maxWidth: 700 }));
    const wide = estimateBlockHeight(content(), layout({ maxWidth: 2400 }));
    expect(big).toBeGreaterThan(small);
    expect(wide).toBeLessThan(narrow);
  });
});

describe('card forms', () => {
  it('blocks when the selected form shows none of the written text', () => {
    const issues = validate(
      content({ title: '', subtitle: '', body: '', footnote: '© archive' }),
      layout({ cardForm: 'title' }),
    );
    expect(has(issues, 'form-empty')).toBe(true);
    expect(textCardHasErrors(issues)).toBe(true);
  });

  it('does not count text the form hides toward overflow', () => {
    const hidden = content({ body: 'word '.repeat(700) });
    const full = validate(hidden, layout({ showRules: false }));
    const titleOnly = validate(hidden, layout({ showRules: false, cardForm: 'title' }));
    expect(has(full, 'overflow')).toBe(true);
    expect(has(titleOnly, 'overflow')).toBe(false);
  });

  it('checks emphasised phrases against the text the form shows', () => {
    const issues = validate(
      content({ body: 'an amber lantern', emphasizedPhrases: ['amber lantern'] }),
      layout({ cardForm: 'title' }),
    );
    expect(has(issues, 'phrase-not-found')).toBe(true);
  });
});

describe('bundled font warning', () => {
  it('stays silent for the bundled Inter and Source Serif stacks', () => {
    expect(validate(content(), layout({ fontFamily: '"Inter Variable", system-ui, sans-serif' }))).toEqual([]);
    expect(validate(content(), layout({ fontFamily: '"Inter Variable", "Inter", system-ui, sans-serif' }))).toEqual([]);
    expect(
      validate(content(), layout({ fontFamily: '"Source Serif 4 Variable", Georgia, serif' })),
    ).toEqual([]);
  });

  it('warns when the stack quotes no bundled family', () => {
    const issues = validate(content(), layout({ fontFamily: '"Helvetica Neue", Arial, sans-serif' }));
    expect(has(issues, 'font-not-bundled')).toBe(true);
    expect(textCardHasErrors(issues)).toBe(false);
  });

  it('warns for a bare unquoted family name', () => {
    expect(has(validate(content(), layout({ fontFamily: 'Garamond' })), 'font-not-bundled')).toBe(true);
  });

  it('accepts a bundled family used as a later fallback', () => {
    expect(
      validate(content(), layout({ fontFamily: '"Helvetica Neue", "Inter", sans-serif' })),
    ).toEqual([]);
  });
});

describe('presetWarnings', () => {
  it('warns when word-by-word gets a long card', () => {
    const wordy = content({ body: 'word '.repeat(70) });
    expect(has(presetWarnings(wordy, 'word-by-word'), 'word-by-word-long')).toBe(true);
    expect(presetWarnings(wordy, 'fade-in')).toEqual([]);
  });

  it('warns when typewriter gets more characters than it can finish', () => {
    const long = content({ body: 'x'.repeat(500) });
    expect(has(presetWarnings(long, 'typewriter'), 'typewriter-long')).toBe(true);
    expect(has(presetWarnings(content({ body: 'x'.repeat(500) }), 'line-by-line'), 'typewriter-long')).toBe(false);
  });
});
