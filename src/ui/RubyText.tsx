import { buildRuby } from './ruby';

const cache = new Map<string, ReturnType<typeof buildRuby>>();

function segmentsFor(jp: string, reading: string) {
  const key = `${jp}\u0000${reading}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const value = buildRuby(jp, reading);
  if (cache.size < 4000) cache.set(key, value);
  return value;
}

/** 只在詞形上顯示讀音（ふりがな）；例句沒有逐字讀音所以不加。 */
export function RubyText({
  jp,
  reading,
  show,
  className,
}: {
  jp: string;
  reading: string;
  show: boolean;
  className?: string;
}) {
  if (!show) return <span className={`jp ${className ?? ''}`}>{jp}</span>;
  const segments = segmentsFor(jp, reading);
  return (
    <span className={`jp ${className ?? ''}`}>
      {segments.map((segment, index) =>
        segment.ruby ? (
          <ruby key={index}>
            {segment.text}
            <rt className="text-ink-soft" style={{ fontSize: '0.42em' }}>
              {segment.ruby}
            </rt>
          </ruby>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </span>
  );
}
