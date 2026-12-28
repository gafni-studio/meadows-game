// v0.5.54: the 174 chibi item icons ship inside the JS bundle as data URIs instead of 174 loose files:
// itch.io rejects HTML5 zips with more than 1,000 entries (files + folders). Source PNGs live in ./icons-chibi/.
const ICONS = import.meta.glob('./icons-chibi/*.png', { query: '?inline', import: 'default', eager: true }) as Record<string, string>;

/** Data URI of an item icon (name without extension), or '' if missing. */
export function iconData(name: string): string {
  return ICONS[`./icons-chibi/${name}.png`] ?? '';
}
