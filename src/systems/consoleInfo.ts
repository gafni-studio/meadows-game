/** v0.5.14: text for the `whatdrops` and `items` console commands (pure, so tests can call them). */
import { DB } from '../data/db';

const qtyText = (min: number, max: number) => (min === max ? `×${min}` : `×${min}–${max}`);

/** `whatdrops <monster>`: the full drop list of every monster whose id or name matches (partial ok). */
export function whatDrops(query: string): string {
  const qName = query.trim().toLowerCase();
  const qId = qName.replace(/\s+/g, '_');
  if (!qName) return 'Usage: whatdrops <monster name>';
  const mons = Object.values(DB.monsters).filter((m) => m.id === qId || m.id.includes(qId) || m.name.toLowerCase().includes(qName));
  if (!mons.length) return `No monster matches "${query}".`;
  const blocks = mons.slice(0, 8).map((m) => {
    const rows = DB.drops.filter((d) => d.monster_id === m.id && !d.unlock_requirement_id).sort((a, b) => b.drop_rate - a.drop_rate);
    const lines = rows.map((d) => `  ${(DB.items[d.item_id]?.name ?? d.item_id).padEnd(22)} ${String(d.drop_rate).padStart(6)}%  ${qtyText(d.min_qty, d.max_qty)}`);
    return `${m.name} (${m.id}) Lv${m.level}, ${m.hp} HP\n${lines.join('\n') || '  (no drops)'}`;
  });
  if (mons.length > 8) blocks.push(`…and ${mons.length - 8} more matches. Narrow the name.`);
  return blocks.join('\n\n');
}

/** `items` lists the categories (item_type); `items <category>` lists the item names in it. */
export function itemsInfo(query: string): string {
  const cats = new Map<string, string[]>();
  for (const it of Object.values(DB.items)) {
    const list = cats.get(it.item_type) ?? [];
    list.push(`${it.name} (${it.id})`);
    cats.set(it.item_type, list);
  }
  const q = query.trim().toLowerCase();
  if (!q) return [...cats].map(([c, l]) => `${c} (${l.length})`).join('\n') + '\nUse: items <category>';
  const hit = [...cats.keys()].find((c) => c === q) ?? [...cats.keys()].find((c) => c.startsWith(q));
  if (!hit) return `No category "${query}". Categories: ${[...cats.keys()].join(', ')}`;
  return `${hit}:\n${cats.get(hit)!.sort().join('\n')}`;
}
