/** v0.5.1: one look for every requirement or cost line (Paths, passives, shop, journal, tracker): met = green check + green count, missing = red-brown cross + count. */
export interface Req { ok: boolean; name: string; have: number | string; need: number | string; icon?: string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One line: mark, name on the left, "have / need" on the right (never wraps mid-number). */
export function reqRow(r: Req, tag = 'div'): string {
  return `<${tag} class="req ${r.ok ? 'ok' : 'miss'}"><span class="req-mark">${r.ok ? '✓' : '✗'}</span>`
    + `${r.icon ? `<img class="req-ico" src="${r.icon}" alt="">` : ''}<span class="req-name">${esc(r.name)}</span>`
    + `<span class="req-n">${r.have} / ${r.need}</span></${tag}>`;
}

/** A titled box of requirement lines. `cls` adds classes (e.g. the tutorial highlight). */
export function reqBox(title: string, rows: Req[], cls = ''): string {
  return `<div class="req-box ${cls}"><div class="req-title">${esc(title)}</div>${rows.map((r) => reqRow(r)).join('')}</div>`;
}

/**
 * v0.5.84: an attribute gate as compact chips ("Lv 10", "15 INT"), green when met, red when not.
 * Allocated points count, as for gear. Empty string when there is no gate.
 */
export function gateChips(g: { level: number; stat: string | null; value: number } | null, p: { level: number; stats: Record<string, number> }, cls = 'pn-req'): string {
  if (!g) return '';
  const chips: string[] = [];
  if (g.level > 1) chips.push(`<b class="${p.level >= g.level ? 'ok' : 'miss'}">Lv ${g.level}</b>`);
  if (g.stat) chips.push(`<b class="${(p.stats[g.stat] ?? 0) >= g.value ? 'ok' : 'miss'}">${g.value} ${g.stat}</b>`);
  return `<span class="${cls}">${chips.join('')}</span>`;
}
