import type { CanvasSettings, TextCardContent, TextCardLayout } from '../types';
import { estimateBlockHeight } from './metrics';
import { activeTextForForm } from './form';
import { countWords, normalizePhrases } from './tokenize';

export interface TextIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  hint?: string;
}

export interface TextValidationInput {
  content: TextCardContent;
  layout: TextCardLayout;
  canvas: CanvasSettings;
}

const asError = (code: string, message: string, hint?: string): TextIssue => ({
  severity: 'error',
  code,
  message,
  hint,
});

const asWarning = (code: string, message: string, hint?: string): TextIssue => ({
  severity: 'warning',
  code,
  message,
  hint,
});

const containsPhrase = (text: string, phrase: string): boolean =>
  text.toLowerCase().includes(phrase.toLowerCase());

const BUNDLED_FAMILIES = new Set(['Inter Variable', 'Inter', 'Source Serif 4 Variable', 'Source Serif 4']);

const isBundledFontStack = (fontFamily: string): boolean => {
  const quoted = [...fontFamily.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  return quoted.some((family) => BUNDLED_FAMILIES.has(family));
};

export function validateTextCard(input: TextValidationInput): TextIssue[] {
  const issues: TextIssue[] = [];
  const { content, layout, canvas } = input;

  const allText = [content.title, content.subtitle, content.body, content.footnote];
  const hasText = allText.some((part) => part.trim().length > 0);
  if (!hasText) {
    issues.push(
      asError(
        'empty',
        'There is no text on the card yet.',
        'Write a title or body copy before previewing or exporting.',
      ),
    );
    return issues;
  }

  const visibleText = activeTextForForm(layout.cardForm, content);
  if (visibleText.length === 0) {
    issues.push(
      asError(
        'form-empty',
        `The "${layout.cardForm}" card form does not show any of the text written on this card.`,
        'Switch the card form in the left panel, or write text in a section the form displays.',
      ),
    );
  }

  const haystack = visibleText.join('\n');
  normalizePhrases(content.emphasizedPhrases).forEach((phrase) => {
    if (!containsPhrase(haystack, phrase)) {
      issues.push(
        asWarning(
          'phrase-not-found',
          `The emphasised phrase "${phrase}" does not appear in the card text.`,
          'It will not be highlighted anywhere. Fix the wording or remove the phrase.',
        ),
      );
    }
  });
  content.emphasizedPhrases.forEach((phrase) => {
    if (phrase.trim().length === 0) {
      issues.push(
        asWarning('phrase-empty', 'An emphasised phrase is empty.', 'Remove the blank line.'),
      );
    }
  });

  const hex = /^#[0-9a-fA-F]{6}$/;
  if (!hex.test(layout.background)) {
    issues.push(
      asError(
        'color-invalid',
        `The background colour "${layout.background}" is not a #rrggbb value.`,
        'Pick the colour again with the colour swatch, or type a six-digit hex value.',
      ),
    );
  }
  if (!hex.test(layout.accentColor)) {
    issues.push(
      asError(
        'color-invalid',
        `The accent colour "${layout.accentColor}" is not a #rrggbb value.`,
        'Pick the colour again with the colour swatch, or type a six-digit hex value.',
      ),
    );
  }

  if (!isBundledFontStack(layout.fontFamily)) {
    issues.push(
      asWarning(
        'font-not-bundled',
        `The font family "${layout.fontFamily}" is not one of the fonts bundled with the editor.`,
        'Only Inter and Source Serif ship with the app, so an unbundled family may fall back to a different system font in the preview or on another machine. Pick a bundled font for a predictable result.',
      ),
    );
  }

  if (layout.maxWidth >= canvas.width) {
    issues.push(
      asWarning(
        'max-width-wide',
        `The text block is ${Math.round(layout.maxWidth)}px wide inside a ${canvas.width}px frame.`,
        'Set a smaller maximum width so the text keeps a margin on both sides.',
      ),
    );
  }

  const outside =
    layout.offsetX >= canvas.width ||
    layout.offsetX + layout.maxWidth <= 0 ||
    layout.offsetY >= canvas.height;
  if (outside) {
    issues.push(
      asError(
        'block-outside',
        'The text block sits outside the frame.',
        'Reduce the block position offsets so the text starts inside the canvas.',
      ),
    );
  }

  const estimated = estimateBlockHeight(content, layout);
  if (estimated > canvas.height * 1.5) {
    issues.push(
      asError(
        'overflow',
        `The card needs about ${Math.round(estimated)}px of height but the frame is ${canvas.height}px tall, so text would be cut off.`,
        'Reduce the font size or copy, or increase the maximum width to wrap into fewer lines.',
      ),
    );
  } else if (estimated > canvas.height) {
    issues.push(
      asWarning(
        'overflow-likely',
        `The card needs about ${Math.round(estimated)}px of height in a ${canvas.height}px frame and may be cut off.`,
        'Check the preview at export size and shorten the copy if the last line is clipped.',
      ),
    );
  }

  return issues;
}

export function presetWarnings(
  content: TextCardContent,
  preset: string,
): TextIssue[] {
  const issues: TextIssue[] = [];
  const words = countWords(`${content.title} ${content.body}`);
  if (preset === 'word-by-word' && words > 60) {
    issues.push(
      asWarning(
        'word-by-word-long',
        `${words} words will animate one by one under this preset.`,
        'Use a shorter card, or switch to line by line or fade in.',
      ),
    );
  }
  const chars = content.title.length + content.body.length;
  if (preset === 'typewriter' && chars > 420) {
    issues.push(
      asWarning(
        'typewriter-long',
        `${chars} characters will type out one at a time and may not finish in the composition.`,
        'Shorten the title and body, or extend the animation duration.',
      ),
    );
  }
  return issues;
}

export function textCardHasErrors(issues: TextIssue[]): boolean {
  return issues.some((issue) => issue.severity === 'error');
}
