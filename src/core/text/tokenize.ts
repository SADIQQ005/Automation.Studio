export interface TextSegment {
  text: string;
  emphasized: boolean;
}

export interface WordToken {
  text: string;
  emphasized: boolean;
}

export interface CharToken {
  char: string;
  emphasized: boolean;
}

export function normalizePhrases(phrases: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of phrases) {
    const phrase = raw.trim();
    if (phrase.length === 0) continue;
    const key = phrase.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(phrase);
  }
  return out.sort((a, b) => b.length - a.length);
}

function emphasisFlags(text: string, phrases: string[]): boolean[] {
  const flags = new Array<boolean>(text.length).fill(false);
  const haystack = text.toLowerCase();
  for (const phrase of normalizePhrases(phrases)) {
    const needle = phrase.toLowerCase();
    let from = 0;
    for (;;) {
      const at = haystack.indexOf(needle, from);
      if (at === -1) break;
      for (let index = at; index < at + needle.length; index += 1) flags[index] = true;
      from = at + needle.length;
    }
  }
  return flags;
}

export function flagChars(text: string, phrases: string[]): CharToken[] {
  const flags = emphasisFlags(text, phrases);
  return Array.from(text, (char, index) => ({ char, emphasized: flags[index] ?? false }));
}

export function segmentText(text: string, phrases: string[]): TextSegment[] {
  const chars = flagChars(text, phrases);
  const segments: TextSegment[] = [];
  for (const token of chars) {
    const last = segments[segments.length - 1];
    if (last && last.emphasized === token.emphasized) {
      last.text += token.char;
    } else {
      segments.push({ text: token.char, emphasized: token.emphasized });
    }
  }
  return segments;
}

/**
 * Merge neighbouring characters that share the same emphasis flag.
 *
 * The typewriter preset draws every character on its own, which would break
 * a highlighted phrase into a wash per letter. Grouping them keeps the
 * highlight as one continuous run behind the words.
 */
export function groupCharTokens(chars: CharToken[]): CharToken[] {
  const grouped: CharToken[] = [];
  for (const token of chars) {
    const last = grouped[grouped.length - 1];
    if (last && last.emphasized === token.emphasized) {
      last.char += token.char;
    } else {
      grouped.push({ char: token.char, emphasized: token.emphasized });
    }
  }
  return grouped;
}

export function lineSegments(text: string, phrases: string[]): TextSegment[][] {
  return text.split('\n').map((line) => segmentText(line, phrases));
}

export function lineWords(text: string, phrases: string[]): WordToken[][] {
  const flags = emphasisFlags(text, phrases);
  const words: WordToken[][] = [];
  let offset = 0;
  for (const line of text.split('\n')) {
    const tokens: WordToken[] = [];
    let start = 0;
    const flush = (end: number) => {
      if (end <= start) return;
      let emphasized = false;
      for (let index = start; index < end; index += 1) {
        if (flags[offset + index]) emphasized = true;
      }
      tokens.push({ text: line.slice(start, end), emphasized });
    };
    for (let index = 0; index <= line.length; index += 1) {
      const isBoundary = index === line.length || /\s/.test(line[index]);
      if (isBoundary) {
        flush(index);
        start = index + 1;
      }
    }
    words.push(tokens);
    offset += line.length + 1;
  }
  return words;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (trimmed.length === 0) return 0;
  return trimmed.split(/\s+/).length;
}
