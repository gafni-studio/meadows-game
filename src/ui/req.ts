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
