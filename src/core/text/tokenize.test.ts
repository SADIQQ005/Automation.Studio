import { describe, expect, it } from 'vitest';
import {
  countWords,
  flagChars,
  groupCharTokens,
  lineSegments,
  lineWords,
  normalizePhrases,
  segmentText,
} from './tokenize';

describe('normalizePhrases', () => {
  it('trims, drops blanks and dedupes case-insensitively', () => {
    expect(normalizePhrases(['  New Deal ', '', '   ', 'new deal'])).toEqual(['New Deal']);
  });

  it('sorts longer phrases first so the widest match wins', () => {
    expect(normalizePhrases(['deal', 'new deal'])).toEqual(['new deal', 'deal']);
  });
});

describe('segmentText', () => {
  it('returns one plain segment when nothing is emphasised', () => {
    expect(segmentText('Plain copy', [])).toEqual([{ text: 'Plain copy', emphasized: false }]);
  });

  it('matches phrases case-insensitively and splits around them', () => {
    expect(segmentText('The New Deal ended', ['new deal'])).toEqual([
      { text: 'The ', emphasized: false },
      { text: 'New Deal', emphasized: true },
      { text: ' ended', emphasized: false },
    ]);
  });

  it('emphasises every occurrence of a phrase', () => {
    const segments = segmentText('war war war', ['war']);
    expect(segments).toHaveLength(5);
    expect(segments.filter((segment) => segment.emphasized)).toHaveLength(3);
  });

  it('emphasises the union of overlapping phrases', () => {
    const segments = segmentText('a new deal', ['new deal', 'deal']);
    const emphasised = segments.filter((segment) => segment.emphasized).map((s) => s.text);
    expect(emphasised.join('')).toBe('new deal');
  });
});

describe('flagChars', () => {
  it('marks only the characters covered by a phrase', () => {
    const chars = flagChars('ab cd', ['cd']);
    expect(chars.map((token) => token.emphasized)).toEqual([false, false, false, true, true]);
  });

  it('returns an empty array for empty text', () => {
    expect(flagChars('', ['x'])).toEqual([]);
  });
});

describe('groupCharTokens', () => {
  it('merges neighbouring characters that share the same emphasis', () => {
    const grouped = groupCharTokens(flagChars('ab cd', ['cd']));
    expect(grouped).toEqual([
      { char: 'ab ', emphasized: false },
      { char: 'cd', emphasized: true },
    ]);
  });

  it('keeps a phrase that sits inside plain text as one run', () => {
    const grouped = groupCharTokens(flagChars('The New Deal ended', ['new deal']));
    expect(grouped.filter((token) => token.emphasized)).toHaveLength(1);
    expect(grouped.map((token) => token.char).join('')).toBe('The New Deal ended');
  });

  it('returns an empty array for no characters', () => {
    expect(groupCharTokens([])).toEqual([]);
  });
});

describe('lineSegments', () => {
  it('splits on manual line breaks and keeps emphasis per line', () => {
    const lines = lineSegments('first New Deal\nsecond', ['new deal']);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toEqual([
      { text: 'first ', emphasized: false },
      { text: 'New Deal', emphasized: true },
    ]);
    expect(lines[1]).toEqual([{ text: 'second', emphasized: false }]);
  });
});

describe('lineWords', () => {
  it('tokenises each line into words with emphasis flags', () => {
    expect(lineWords('New Deal\nended', ['new deal'])).toEqual([
      [
        { text: 'New', emphasized: true },
        { text: 'Deal', emphasized: true },
      ],
      [{ text: 'ended', emphasized: false }],
    ]);
  });

  it('keeps offsets correct across multiple lines', () => {
    expect(lineWords('aa aa\naa', ['aa'])).toEqual([
      [
        { text: 'aa', emphasized: true },
        { text: 'aa', emphasized: true },
      ],
      [{ text: 'aa', emphasized: true }],
    ]);
  });

  it('represents blank lines as a single empty list', () => {
    expect(lineWords('one\n\ntwo', [])).toEqual([[{ text: 'one', emphasized: false }], [], [{ text: 'two', emphasized: false }]]);
  });
});

describe('countWords', () => {
  it('counts whitespace-separated words', () => {
    expect(countWords('  two   words here ')).toBe(3);
  });

  it('returns zero for blank text', () => {
    expect(countWords('   ')).toBe(0);
  });
});
