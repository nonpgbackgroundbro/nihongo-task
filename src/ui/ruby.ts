/** 將詞形與讀音對齊成 ruby 片段（只用於詞形，例句沒有逐字讀音）。 */

export interface RubySegment {
  text: string;
  ruby: string | null;
}

export function buildRuby(jp: string, reading: string): RubySegment[] {
  if (!reading || jp === reading) return [{ text: jp, ruby: null }];
  const jpChars = [...jp];
  const readingChars = [...reading];

  let prefix = 0;
  while (
    prefix < jpChars.length &&
    prefix < readingChars.length &&
    jpChars[prefix] === readingChars[prefix]
  ) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < jpChars.length - prefix &&
    suffix < readingChars.length - prefix &&
    jpChars[jpChars.length - 1 - suffix] === readingChars[readingChars.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const head = jpChars.slice(0, prefix).join('');
  const core = jpChars.slice(prefix, jpChars.length - suffix).join('');
  const tail = jpChars.slice(jpChars.length - suffix).join('');
  const coreReading = readingChars.slice(prefix, readingChars.length - suffix).join('');

  const segments: RubySegment[] = [];
  if (head) segments.push({ text: head, ruby: null });
  if (core) segments.push({ text: core, ruby: coreReading || null });
  if (tail) segments.push({ text: tail, ruby: null });
  return segments;
}
