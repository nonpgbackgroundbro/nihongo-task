import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** 檢查原始碼不再出現 emoji 或裝飾符號（箭頭 → ← 用於文字標籤如「日→中」不在此列）。 */
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;

function collect(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collect(path));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(path);
  }
  return out;
}

describe('圖示：原始碼不使用 emoji', () => {
  it('src 內所有 .ts/.tsx 沒有 emoji 或裝飾符號', () => {
    const failures: string[] = [];
    for (const file of collect('src')) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, index) => {
        const match = line.match(EMOJI);
        if (match) failures.push(`${file}:${index + 1} 含「${match[0]}」`);
      });
    }
    expect(failures).toEqual([]);
  });

  it('SVG 圖示使用 currentColor（會跟隨深淺主題）', () => {
    const source = readFileSync('src/ui/icons.tsx', 'utf8');
    expect(source).toContain('stroke="currentColor"');
    expect(source).toContain('aria-hidden="true"');
  });
});
