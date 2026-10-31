import type { TextCardForm, TextPartKind } from '../types';

export const TEXT_CARD_FORM_OPTIONS: Array<{ value: TextCardForm; label: string }> = [
  { value: 'title', label: 'Title only' },
  { value: 'title-subtitle', label: 'Title + subtitle' },
  { value: 'title-subtitle-description', label: 'Title + subtitle + description' },
];

export const DEFAULT_TEXT_CARD_FORM: TextCardForm = 'title-subtitle-description';

const FORM_SECTIONS: Record<TextCardForm, readonly TextPartKind[]> = {
  title: ['title'],
  'title-subtitle': ['title', 'subtitle'],
  'title-subtitle-description': ['title', 'subtitle', 'body', 'footnote'],
};

const TEXT_FIELDS: Record<TextPartKind, (content: {
  title: string;
  subtitle: string;
  body: string;
  footnote: string;
}) => string> = {
  title: (content) => content.title,
  subtitle: (content) => content.subtitle,
  body: (content) => content.body,
  footnote: (content) => content.footnote,
};

export function sectionsForForm(form: TextCardForm | undefined): TextPartKind[] {
  return [...FORM_SECTIONS[form ?? DEFAULT_TEXT_CARD_FORM]];
}

export function isSectionInForm(
  form: TextCardForm | undefined,
  kind: TextPartKind,
): boolean {
  return FORM_SECTIONS[form ?? DEFAULT_TEXT_CARD_FORM].includes(kind);
}

export function activeTextForForm(
  form: TextCardForm | undefined,
  content: { title: string; subtitle: string; body: string; footnote: string },
): string[] {
  return sectionsForForm(form)
    .map((kind) => TEXT_FIELDS[kind](content))
    .filter((text) => text.trim().length > 0);
}
