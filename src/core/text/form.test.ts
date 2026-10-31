import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TEXT_CARD_FORM,
  TEXT_CARD_FORM_OPTIONS,
  activeTextForForm,
  isSectionInForm,
  sectionsForForm,
} from './form';

describe('card forms', () => {
  it('offers the three card forms', () => {
    expect(TEXT_CARD_FORM_OPTIONS.map((option) => option.value)).toEqual([
      'title',
      'title-subtitle',
      'title-subtitle-description',
    ]);
  });

  it('maps each form to its sections in reading order', () => {
    expect(sectionsForForm('title')).toEqual(['title']);
    expect(sectionsForForm('title-subtitle')).toEqual(['title', 'subtitle']);
    expect(sectionsForForm('title-subtitle-description')).toEqual([
      'title',
      'subtitle',
      'body',
      'footnote',
    ]);
  });

  it('falls back to the full form when no form is set', () => {
    expect(sectionsForForm(undefined)).toEqual(sectionsForForm(DEFAULT_TEXT_CARD_FORM));
    expect(isSectionInForm(undefined, 'footnote')).toBe(true);
    expect(isSectionInForm(undefined, 'body')).toBe(true);
  });

  it('tells which sections a form hides', () => {
    expect(isSectionInForm('title', 'subtitle')).toBe(false);
    expect(isSectionInForm('title', 'body')).toBe(false);
    expect(isSectionInForm('title-subtitle', 'body')).toBe(false);
    expect(isSectionInForm('title-subtitle', 'subtitle')).toBe(true);
    expect(isSectionInForm('title-subtitle-description', 'footnote')).toBe(true);
  });

  it('collects only the non-empty text the form displays', () => {
    const content = {
      title: 'DARK',
      subtitle: 'Swing low',
      body: 'A description.',
      footnote: '',
    };
    expect(activeTextForForm('title', content)).toEqual(['DARK']);
    expect(activeTextForForm('title-subtitle', content)).toEqual(['DARK', 'Swing low']);
    expect(activeTextForForm('title-subtitle-description', content)).toEqual([
      'DARK',
      'Swing low',
      'A description.',
    ]);
  });
});
