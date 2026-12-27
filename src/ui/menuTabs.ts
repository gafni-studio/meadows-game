/** v0.5.42: the shared icon-tab bar of the five player menus (Character C, Inventory I, Skills K, Journal J, Settings: no key badge, Esc closes menus). */
export type MenuPanel = 'stats' | 'inventory' | 'skills' | 'journal' | 'pause';

const svg = (d: string) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const MENU_TABS: { panel: MenuPanel; label: string; key: string; icon: string }[] = [
  { panel: 'stats', label: 'Character', key: 'C', icon: svg('<circle cx="12" cy="7" r="3.5"/><path d="M5 21v-3a5 5 0 0 1 14 0v3"/>') },
  { panel: 'inventory', label: 'Inventory', key: 'I', icon: svg('<path d="M6 8h12l1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>') },
  { panel: 'skills', label: 'Skills', key: 'K', icon: svg('<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>') },
  { panel: 'journal', label: 'Journal', key: 'J', icon: svg('<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1z"/><path d="M12 6v13"/>') },
  { panel: 'pause', label: 'Settings', key: '', icon: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>') },
];

/** The tab bar for the open menu; every tab is a button with `data-menu` (the Hud swaps the window). */
export function menuTabsHtml(active: MenuPanel): string {
  return `<div class="menutabs" role="tablist">${MENU_TABS.map((t) => `<button data-menu="${t.panel}" role="tab" class="mtab${t.panel === active ? ' on' : ''}" aria-selected="${t.panel === active}">${t.icon}<span class="mt-l">${t.label}</span>${t.key ? `<kbd>${t.key}</kbd>` : ''}</button>`).join('')}</div>`;
}

export const isMenuPanel = (p: string): p is MenuPanel => MENU_TABS.some((t) => t.panel === p);

/** Next tab for ←/→ style cycling (wraps). */
export function cycleMenu(from: MenuPanel, dir: 1 | -1): MenuPanel {
  const i = MENU_TABS.findIndex((t) => t.panel === from);
  return MENU_TABS[(i + dir + MENU_TABS.length) % MENU_TABS.length].panel;
}
