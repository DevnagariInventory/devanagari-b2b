/**
 * A big figure that always stays inside its box: it shrinks as the number gets longer or the box narrower,
 * and is never larger than `max` pixels.
 */
export default function FitValue({ value, max }: { value: string; max: number }) {
  // About 0.62 of the font size per character, so this many "% of the box width" fits the whole text.
  const widest = (100 / (Math.max(value.length, 1) * 0.62)).toFixed(2);
  return (
    <span className="block w-full min-w-0 [container-type:inline-size]">
      <span className="block whitespace-nowrap font-semibold leading-tight" style={{ fontSize: `min(${max}px, ${widest}cqi)` }}>
        {value}
      </span>
    </span>
  );
}
